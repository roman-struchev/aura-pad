import { untitledNumber } from '../../../shared/scratchName'
import { isImagePath } from './fileType'

const fileName = (filePath: string): string => filePath.split(/[\\/]/).pop() ?? filePath

// Whether a tab is one of the scratch files Cmd+T / Cmd+N create: a file
// directly inside the scratch folder main reports in WindowInit (see
// src/main/scratches.ts). Paths arrive with the platform's own separator.
export function isScratchPath(filePath: string | null, scratchDir: string | null): boolean {
  if (!filePath || !scratchDir) return false
  const sep = scratchDir.includes('\\') ? '\\' : '/'
  const prefix = scratchDir.endsWith(sep) ? scratchDir : scratchDir + sep
  return filePath.startsWith(prefix) && !filePath.slice(prefix.length).includes(sep)
}

// A scratch still under the name it was created with, whatever its type.
export function isUntitledScratch(filePath: string | null, scratchDir: string | null): boolean {
  return isScratchPath(filePath, scratchDir) && untitledNumber(fileName(filePath!)) !== null
}

// The types offered with one click: few enough to fit one row beside the name
// field. Anything else is typed as an extension.
export const SCRATCH_TYPES: { ext: string; label: string }[] = [
  { ext: 'txt', label: 'Text' },
  { ext: 'md', label: 'Markdown' },
  { ext: 'json', label: 'JSON' },
  { ext: 'yaml', label: 'YAML' },
  { ext: 'html', label: 'HTML' },
  { ext: 'sql', label: 'SQL' },
  { ext: 'py', label: 'Python' },
  { ext: 'http', label: 'HTTP' }
]

// Names that are complete without an extension.
const BARE_NAME =
  /^(dockerfile|makefile|jenkinsfile|procfile|gemfile|rakefile|vagrantfile|license|readme)$/i

// An extension has a letter in it: "release 1.2" is a name with a dot, not a
// file of type "2".
export function splitExtension(name: string): { stem: string; ext: string } {
  const match = /^(.+)\.((?=[^.]*[a-z])[\w-]+)$/i.exec(name)
  return match ? { stem: match[1], ext: match[2].toLowerCase() } : { stem: name, ext: '' }
}

// What a typed name means: its own extension if it has one, otherwise the one
// the file already has. Nothing typed leaves the name alone.
export function resolveScratchName(typed: string, current: string): string {
  const name = typed.trim().replace(/\.+$/, '')
  if (!name) return current
  if (name.startsWith('.') || BARE_NAME.test(name) || splitExtension(name).ext) return name
  return `${name}.${splitExtension(current).ext || 'txt'}`
}

// The name after picking a type: a name typed but not confirmed yet counts.
export function scratchNameWithType(typed: string, current: string, ext: string): string {
  const base = typed.trim().replace(/\.+$/, '') || current
  return `${splitExtension(base).stem}.${ext}`
}

// Why a scratch can't take this name, or null. The rest (a taken name, a
// slash) is main's to refuse.
export function scratchNameProblem(name: string): string | null {
  return isImagePath(name) ? 'A text file cannot be turned into an image.' : null
}
