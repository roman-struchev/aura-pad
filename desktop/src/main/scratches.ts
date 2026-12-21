import { app } from 'electron'
import fs from 'fs'
import path from 'path'

// Scratch files: what Cmd+T (a new tab) and Cmd+N (a new window) open.
//
// Every tab in AuraPad is a file on disk with autosave behind it, so a "new
// empty tab" is a real file too - Untitled-N.txt in the app's own folder -
// rather than an in-memory buffer that would need its own unsaved-changes,
// session-restore and local-history story. It is saved like any other file,
// survives a restart, and Save As… (the tab's context menu) moves it out to
// where it belongs. One that is closed empty is deleted: nobody wants a
// folder of blank Untitled files.
//
// userData is already a path the renderer may act on (see pathAccess), so
// nothing here needs a grant.

export function scratchDir(): string {
  return path.join(app.getPath('userData'), 'scratches')
}

const SCRATCH_NAME = /^Untitled-(\d+)\.txt$/

export function isScratchPath(filePath: string): boolean {
  return typeof filePath === 'string' && path.dirname(path.resolve(filePath)) === scratchDir()
}

// The lowest free number, so closing Untitled-1 empty and pressing Cmd+T
// again gives Untitled-1 back rather than counting up forever.
export function createScratchFile(): string {
  const dir = scratchDir()
  fs.mkdirSync(dir, { recursive: true })
  const taken = new Set(
    fs
      .readdirSync(dir)
      .map((name) => SCRATCH_NAME.exec(name)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number)
  )
  let n = 1
  while (taken.has(n)) n++
  const filePath = path.join(dir, `Untitled-${n}.txt`)
  // 'wx': never truncate a file that appeared since the listing.
  fs.writeFileSync(filePath, '', { flag: 'wx' })
  return filePath
}

// Only an empty file directly in the scratch folder - whatever the renderer
// asks, this can't delete anything else.
export function discardScratchIfEmpty(filePath: string): void {
  if (!isScratchPath(filePath)) return
  try {
    if (fs.statSync(filePath).size === 0) fs.unlinkSync(filePath)
  } catch {
    // Already gone.
  }
}

// At startup: a torn-off window closed with its window button never closes
// its tabs one by one, so an empty scratch in it is never discarded. Sweep
// those up - except the ones the restored session is about to reopen.
export function pruneEmptyScratches(keep: string[]): void {
  const keepSet = new Set(keep.map((p) => path.resolve(p)))
  let names: string[]
  try {
    names = fs.readdirSync(scratchDir())
  } catch {
    return
  }
  for (const name of names) {
    const filePath = path.join(scratchDir(), name)
    if (!keepSet.has(filePath)) discardScratchIfEmpty(filePath)
  }
}

// Save As… for a scratch: the file moves (it is not copied) so no Untitled
// stays behind. Across volumes rename fails with EXDEV - copy, then remove.
export function moveScratchTo(filePath: string, target: string): void {
  try {
    fs.renameSync(filePath, target)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e
    fs.copyFileSync(filePath, target)
    fs.unlinkSync(filePath)
  }
}
