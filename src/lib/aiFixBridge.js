/**
 * Lightweight bridge connecting "Fix with AI" buttons in compile logs
 * to the AI Assistant panel (and ready for Prompt 4's dedicated AI service).
 */

let externalFixHandler = null;

export function registerAiFixHandler(fn) {
  externalFixHandler = typeof fn === 'function' ? fn : null;
}

export function getExternalAiFixHandler() {
  return externalFixHandler;
}

export function formatErrorFixPrompt(entry) {
  if (!entry) return '';
  const parts = [
    'Fix this LaTeX compile error/warning and return the corrected LaTeX line(s) only:',
    `Severity: ${entry.severity}`,
  ];
  if (entry.line) parts.push(`Line: ${entry.line}`);
  parts.push(`Message: ${entry.message || entry.title}`);
  if (entry.snippet) parts.push(`Code on line ${entry.line || '?'}: \`${entry.snippet}\``);
  return parts.join('\n');
}
