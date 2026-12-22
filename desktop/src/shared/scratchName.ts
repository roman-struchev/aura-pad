// The names main gives scratch files: Untitled-3.txt, or Untitled-3.json once
// a type was picked for it. Such a file is disposable - closed empty, it is
// deleted, and it never shows in Recently Opened. One the user named is
// theirs, and neither happens to it. Main and the renderer must agree on which
// is which, hence shared.
const UNTITLED_NAME = /^Untitled-(\d+)(?:\.[^.]+)?$/

// The N in Untitled-N, or null for any other name.
export function untitledNumber(name: string): number | null {
  const match = UNTITLED_NAME.exec(name)
  return match ? Number(match[1]) : null
}
