// Whether a tab is one of the Untitled scratch files Cmd+T / Cmd+N create:
// a file directly inside the scratch folder main reports in WindowInit (see
// src/main/scratches.ts). Paths arrive with the platform's own separator.
export function isScratchPath(filePath: string | null, scratchDir: string | null): boolean {
  if (!filePath || !scratchDir) return false
  const sep = scratchDir.includes('\\') ? '\\' : '/'
  const prefix = scratchDir.endsWith(sep) ? scratchDir : scratchDir + sep
  return filePath.startsWith(prefix) && !filePath.slice(prefix.length).includes(sep)
}
