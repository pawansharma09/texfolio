import { getFileCategory, guessMimeType, sanitizeFilePath } from './utils';

const API_BASE = 'https://api.github.com';

export function parseRepoSlug(raw = '') {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length !== 2) return null;
  return { owner: parts[0], repo: parts[1], full: `${parts[0]}/${parts[1]}` };
}

function buildHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token?.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

async function ghFetch(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    let msg = `GitHub API error (${res.status})`;
    try {
      const json = await res.json();
      if (json?.message) msg = `${msg}: ${json.message}`;
    } catch {
      // ignore
    }
    if (res.status === 401) {
      msg = 'Authentication failed (401). Check your fine-grained Personal Access Token.';
    } else if (res.status === 403) {
      msg = 'Access denied or rate limit hit (403). Ensure the token grants Contents: Read & Write.';
    } else if (res.status === 404) {
      msg = 'Repository, branch, or path not found (404). Check owner/repo and branch name.';
    }
    throw new Error(msg);
  }
  return res.json();
}

function utf8ToBase64(str = '') {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64 = '') {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Pull all supported files (.tex, .bib, .sty, .cls, images) from a GitHub repo branch & subpath.
 */
export async function pullFromGitHub({ repoSlug, branch = 'main', basePath = '', token = '' }) {
  const parsed = parseRepoSlug(repoSlug);
  if (!parsed) throw new Error('Enter repository as owner/repo (e.g. janedoe/my-resume).');

  const headers = buildHeaders(token);
  const prefix = sanitizeFilePath(basePath).replace(/\/+$/, '');

  const refData = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    { headers }
  );
  const commitSha = refData.object.sha;

  const treeData = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/trees/${commitSha}?recursive=1`,
    { headers }
  );

  const blobs = (treeData.tree || []).filter((item) => {
    if (item.type !== 'blob') return false;
    if (prefix && !item.path.startsWith(`${prefix}/`)) return false;
    const rel = prefix ? item.path.slice(prefix.length + 1) : item.path;
    return /\.(tex|bib|sty|cls|txt|md|png|jpg|jpeg|webp|gif|svg)$/i.test(rel);
  });

  if (blobs.length === 0) {
    throw new Error(
      prefix
        ? `No LaTeX or image files found under "${prefix}/" on branch "${branch}".`
        : `No LaTeX or image files found on branch "${branch}".`
    );
  }

  const files = [];
  for (const item of blobs.slice(0, 40)) {
    const relPath = sanitizeFilePath(prefix ? item.path.slice(prefix.length + 1) : item.path);
    const blobData = await ghFetch(
      `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/blobs/${item.sha}`,
      { headers }
    );
    const category = getFileCategory(relPath);
    if (category === 'image') {
      const mimeType = guessMimeType(relPath);
      const cleanB64 = (blobData.content || '').replace(/\s+/g, '');
      files.push({
        path: relPath,
        kind: 'image',
        mimeType,
        content: `data:${mimeType};base64,${cleanB64}`,
      });
    } else {
      files.push({
        path: relPath,
        kind: 'text',
        mimeType: guessMimeType(relPath),
        content: base64ToUtf8(blobData.content || ''),
      });
    }
  }

  return {
    files,
    commitSha,
    url: `https://github.com/${parsed.full}/tree/${branch}${prefix ? `/${prefix}` : ''}`,
  };
}

/**
 * Push all project files atomically as a single commit using the GitHub Git Data API.
 */
export async function pushToGitHub({
  project,
  repoSlug,
  branch = 'main',
  basePath = '',
  token = '',
  commitMessage = 'Update resume via TeXFolio Studio',
}) {
  const parsed = parseRepoSlug(repoSlug);
  if (!parsed) throw new Error('Enter repository as owner/repo (e.g. janedoe/my-resume).');
  if (!token?.trim()) {
    throw new Error('A GitHub Personal Access Token (Contents: Read & Write) is required to push.');
  }

  const headers = {
    ...buildHeaders(token),
    'Content-Type': 'application/json',
  };
  const prefix = sanitizeFilePath(basePath).replace(/\/+$/, '');

  // 1. Read branch head commit & base tree
  const refData = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    { headers }
  );
  const parentSha = refData.object.sha;

  const commitData = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/commits/${parentSha}`,
    { headers }
  );
  const baseTreeSha = commitData.tree.sha;

  // 2. Upload each file as a Git blob
  const treeEntries = [];
  for (const file of project?.files || []) {
    const rel = sanitizeFilePath(file.path);
    if (!rel) continue;
    const repoPath = prefix ? `${prefix}/${rel}` : rel;
    const base64Content =
      file.kind === 'image' && typeof file.content === 'string' && file.content.startsWith('data:')
        ? file.content.split(',')[1] || ''
        : utf8ToBase64(file.content || '');

    const blobRes = await ghFetch(
      `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/blobs`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: base64Content,
          encoding: 'base64',
        }),
      }
    );

    treeEntries.push({
      path: repoPath,
      mode: '100644',
      type: 'blob',
      sha: blobRes.sha,
    });
  }

  if (treeEntries.length === 0) {
    throw new Error('Project contains no files to push.');
  }

  // 3. Create tree, create commit, update branch ref
  const newTree = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/trees`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeEntries,
      }),
    }
  );

  const newCommit = await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/commits`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: commitMessage.trim() || 'Update resume via TeXFolio Studio',
        tree: newTree.sha,
        parents: [parentSha],
      }),
    }
  );

  await ghFetch(
    `${API_BASE}/repos/${parsed.owner}/${parsed.repo}/git/refs/heads/${encodeURIComponent(branch)}`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({
        sha: newCommit.sha,
        force: false,
      }),
    }
  );

  return {
    commitSha: newCommit.sha,
    fileCount: treeEntries.length,
    url: `https://github.com/${parsed.full}/commit/${newCommit.sha}`,
  };
}
