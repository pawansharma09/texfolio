import { openDB } from 'idb';
import { createId, getFileCategory, sanitizeFilePath } from './utils';
import { RESUME_TEMPLATES, getTemplateById } from '../templates';

const DB_NAME = 'texfolio-resume-studio';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';
const STORE_SNAPSHOTS = 'snapshots';

let dbPromise = null;
let seedPromise = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt');
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          const snapStore = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
          snapStore.createIndex('projectId', 'projectId');
          snapStore.createIndex('createdAt', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export function buildProjectFromTemplate(templateId, customName) {
  const tpl = getTemplateById(templateId);
  const now = Date.now();
  return {
    id: createId('proj'),
    name: customName?.trim() || tpl.name,
    templateId: tpl.id,
    paperSize: tpl.paperSize || 'letter',
    mainFile: tpl.mainFile || 'main.tex',
    createdAt: now,
    updatedAt: now,
    files: tpl.files.map((f) => ({
      id: createId('file'),
      path: sanitizeFilePath(f.path),
      kind: f.kind || (getFileCategory(f.path) === 'image' ? 'image' : 'text'),
      content: f.content,
      mimeType: f.mimeType || 'text/plain',
      updatedAt: now,
    })),
  };
}

export async function listProjects() {
  const db = await getDb();
  const projects = await db.getAll(STORE_PROJECTS);
  return projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function getProject(projectId) {
  const db = await getDb();
  return db.get(STORE_PROJECTS, projectId);
}

export async function saveProject(project) {
  const db = await getDb();
  const record = {
    ...project,
    updatedAt: Date.now(),
  };
  await db.put(STORE_PROJECTS, record);
  return record;
}

export async function createProjectFromTemplate(templateId, customName) {
  const project = buildProjectFromTemplate(templateId, customName);
  return saveProject(project);
}

export async function duplicateProject(projectId) {
  const existing = await getProject(projectId);
  if (!existing) throw new Error('Project not found');
  const now = Date.now();
  const copy = {
    ...existing,
    id: createId('proj'),
    name: `${existing.name} (Copy)`,
    createdAt: now,
    updatedAt: now,
    files: existing.files.map((f) => ({
      ...f,
      id: createId('file'),
      updatedAt: now,
    })),
  };
  return saveProject(copy);
}

export async function renameProject(projectId, newName) {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('Project name cannot be empty');
  const existing = await getProject(projectId);
  if (!existing) throw new Error('Project not found');
  return saveProject({ ...existing, name: trimmed });
}

export async function deleteProject(projectId) {
  const db = await getDb();
  await db.delete(STORE_PROJECTS, projectId);
  // Clean up snapshots belonging to the deleted project
  const snaps = await listSnapshots(projectId);
  for (const s of snaps) {
    await db.delete(STORE_SNAPSHOTS, s.id);
  }
}

export async function importProjectRecord(record) {
  const now = Date.now();
  const cleanFiles = (record.files || []).map((f) => ({
    id: createId('file'),
    path: sanitizeFilePath(f.path),
    kind: f.kind || (getFileCategory(f.path) === 'image' ? 'image' : 'text'),
    content: f.content || '',
    mimeType: f.mimeType || 'text/plain',
    updatedAt: now,
  }));
  const texFiles = cleanFiles.filter((f) => f.path.toLowerCase().endsWith('.tex'));
  const mainFile =
    (record.mainFile && cleanFiles.some((f) => f.path === record.mainFile)
      ? record.mainFile
      : null) ||
    texFiles.find((f) => f.path.toLowerCase().endsWith('main.tex'))?.path ||
    texFiles[0]?.path ||
    cleanFiles[0]?.path ||
    'main.tex';

  const project = {
    id: createId('proj'),
    name: (record.name || 'Imported Resume').trim(),
    templateId: record.templateId || 'custom',
    paperSize: record.paperSize === 'a4' ? 'a4' : 'letter',
    mainFile,
    createdAt: now,
    updatedAt: now,
    files: cleanFiles,
  };
  return saveProject(project);
}

export async function getMeta(key, fallback = null) {
  const db = await getDb();
  const value = await db.get(STORE_META, key);
  return value === undefined ? fallback : value;
}

export async function setMeta(key, value) {
  const db = await getDb();
  await db.put(STORE_META, value, key);
}

export async function ensureSeededProjects() {
  if (!seedPromise) {
    seedPromise = (async () => {
      const existing = await listProjects();
      if (existing.length > 0) return existing;

      // Seed all 3 starter templates once on first launch (guarded against React StrictMode double-invoke)
      const seeded = [];
      for (const tpl of RESUME_TEMPLATES) {
        const project = buildProjectFromTemplate(tpl.id, tpl.name);
        await saveProject(project);
        seeded.push(project);
      }
      await setMeta('activeProjectId', seeded[0].id);
      return seeded;
    })().finally(() => {
      seedPromise = null;
    });
  }
  return seedPromise;
}

// ============================================================
// Version History Snapshots (IndexedDB `snapshots` store)
// ============================================================

export async function listSnapshots(projectId) {
  const db = await getDb();
  const all = await db.getAllFromIndex(STORE_SNAPSHOTS, 'projectId', projectId);
  return all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveSnapshot(project, { label = '', isAuto = false } = {}) {
  if (!project) return null;
  const db = await getDb();
  const snapshot = {
    id: createId('snap'),
    projectId: project.id,
    label: label.trim() || (isAuto ? 'Auto-save' : 'Labeled version'),
    isAuto: Boolean(isAuto),
    createdAt: Date.now(),
    mainFile: project.mainFile,
    paperSize: project.paperSize,
    files: (project.files || []).map((f) => ({
      id: f.id,
      path: f.path,
      kind: f.kind,
      mimeType: f.mimeType,
      content: f.content,
    })),
  };
  await db.put(STORE_SNAPSHOTS, snapshot);

  // Prune auto-snapshots beyond the latest 30 while preserving all manual labeled versions
  if (isAuto) {
    const snaps = await listSnapshots(project.id);
    const autos = snaps.filter((s) => s.isAuto);
    if (autos.length > 30) {
      for (const old of autos.slice(30)) {
        await db.delete(STORE_SNAPSHOTS, old.id);
      }
    }
  }

  return snapshot;
}

export async function deleteSnapshot(snapshotId) {
  const db = await getDb();
  await db.delete(STORE_SNAPSHOTS, snapshotId);
}
