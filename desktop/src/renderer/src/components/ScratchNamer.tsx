import React, { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { FolderInput, X } from 'lucide-react'
import {
  SCRATCH_TYPES,
  resolveScratchName,
  scratchNameWithType,
  splitExtension
} from '../lib/scratch'

interface Props {
  // The scratch's current name. Mount with key={path}: a rename starts over.
  fileName: string
  // 'strip' is the bar over the text of an Untitled tab, there to be ignored;
  // 'dialog' is the body of the tab menu's Rename….
  variant: 'strip' | 'dialog'
  inputRef?: React.RefObject<HTMLInputElement | null>
  // Resolves to why it failed, or null. `focusEditor` is false when the user
  // left the field by clicking somewhere else - focus is theirs then.
  onRename: (name: string, focusEditor: boolean) => Promise<string | null>
  // Escape in the strip: back to the text.
  onCancel?: () => void
  // Strip only. Show the key that leads to the name field (it does so only
  // while the file is empty).
  keyHint?: boolean
  // Strip only. Absent with no project open.
  onMoveToProject?: () => void
  // Strip only: put it away for this tab.
  onClose?: () => void
}

// Name and type for a scratch file: a name field and one-click types.
export const ScratchNamer: React.FC<Props> = ({
  fileName,
  variant,
  inputRef,
  onRename,
  onCancel,
  keyHint = false,
  onMoveToProject,
  onClose
}) => {
  const isDialog = variant === 'dialog'
  // The strip's field starts empty: typing a name should not begin with
  // clearing "Untitled", which nobody chose.
  const initial = isDialog ? fileName : ''
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  // A rename is under way, or the field was abandoned with Escape: either way
  // the blur that follows must not submit again.
  const settledRef = useRef(false)
  const ownInputRef = useRef<HTMLInputElement>(null)
  const nameRef = inputRef ?? ownInputRef
  const rootRef = useRef<HTMLDivElement>(null)
  const typesRef = useRef<HTMLDivElement>(null)
  const currentExt = splitExtension(fileName).ext

  // In a narrow strip the current type may be past the edge of the row.
  useEffect(() => {
    typesRef.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])

  const submit = async (name: string, focusEditor: boolean): Promise<void> => {
    if (settledRef.current) return
    settledRef.current = true
    setError(null)
    const problem = await onRename(name, focusEditor)
    settledRef.current = false
    if (problem) setError(problem)
  }

  const handleNameKey = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      void submit(resolveScratchName(value, fileName), true)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      typesRef.current?.querySelector<HTMLElement>('button[tabindex="0"]')?.focus()
    }
  }

  // Left/Right walk the types, Up goes back to the name. They only move focus:
  // Enter or Space picks, so passing over a type does not rename the file.
  const handleTypeKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      nameRef.current?.focus()
      return
    }
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const buttons = [...e.currentTarget.querySelectorAll('button')]
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons[(from + step + buttons.length) % buttons.length]?.focus()
  }

  // A type that isn't listed: put the cursor where its extension goes.
  const typeOther = (): void => {
    const input = nameRef.current
    if (!input) return
    const base = value.trim() || fileName
    const next = `${splitExtension(base).stem}.`
    setValue(next)
    input.focus()
    requestAnimationFrame(() => input.setSelectionRange(next.length, next.length))
  }

  // The key that leads here, shown where it leads.
  const newTabKey = window.api.platform === 'darwin' ? '⌘T' : 'Ctrl+T'
  const knownType = SCRATCH_TYPES.some((t) => t.ext === currentExt)
  const typeClass = (active: boolean): string =>
    clsx(
      'shrink-0 px-1.5 py-0.5 rounded text-xs transition-colors outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-blue-500',
      active
        ? 'bg-fleet-active text-fleet-textHover'
        : 'text-fleet-text hover:text-fleet-textHover hover:bg-fleet-active'
    )

  return (
    <div
      ref={rootRef}
      data-testid={isDialog ? 'scratch-rename' : 'scratch-strip'}
      className={
        isDialog
          ? undefined
          : 'scratch-strip shrink-0 px-2 py-1 border-b border-fleet-border bg-fleet-bg select-none'
      }
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || isDialog) return
        e.stopPropagation()
        settledRef.current = true
        setValue(initial)
        setError(null)
        onCancel?.()
        settledRef.current = false
      }}
    >
      {/* The strip is one line at any width: the types scroll and the button
          loses its label. The dialog has the room to wrap. */}
      <div className={clsx('flex items-center gap-x-2 gap-y-1.5', isDialog && 'flex-wrap')}>
        <input
          ref={nameRef}
          data-autofocus={isDialog || undefined}
          aria-label="File name"
          spellCheck={false}
          className={clsx(
            'max-w-full border border-fleet-border rounded px-2 text-fleet-text outline-none focus:border-blue-500',
            isDialog
              ? 'w-full py-1.5 text-sm bg-fleet-bg'
              : 'w-36 min-w-[84px] py-0.5 text-xs bg-transparent'
          )}
          value={value}
          placeholder={keyHint ? `File name  ${newTabKey}` : 'File name'}
          onChange={(e) => {
            setValue(e.target.value)
            setError(null)
          }}
          // The name without its extension, like a rename in Finder.
          onFocus={(e) => e.target.setSelectionRange(0, splitExtension(e.target.value).stem.length)}
          onKeyDown={handleNameKey}
          onBlur={(e) => {
            // A name typed and left by clicking into the text is still meant.
            // Not when focus only moved to a type, or the whole window lost it.
            if (isDialog || settledRef.current || value === initial) return
            if (rootRef.current?.contains(e.relatedTarget) || !document.hasFocus()) return
            void submit(resolveScratchName(value, fileName), false)
          }}
        />
        <div
          ref={typesRef}
          role="group"
          aria-label="File type"
          className={clsx(
            'flex items-center gap-0.5',
            isDialog ? 'flex-wrap' : 'flex-1 min-w-0 overflow-x-auto no-scrollbar'
          )}
          onKeyDown={handleTypeKey}
        >
          {SCRATCH_TYPES.map(({ ext, label }, i) => (
            <button
              key={ext}
              type="button"
              data-scratch-type={ext}
              title={`.${ext}`}
              aria-pressed={ext === currentExt}
              tabIndex={ext === currentExt || (!knownType && i === 0) ? 0 : -1}
              className={typeClass(ext === currentExt)}
              onClick={() => void submit(scratchNameWithType(value, fileName, ext), true)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            data-scratch-type="other"
            title="Another extension"
            aria-label="Another extension"
            tabIndex={-1}
            className={typeClass(!knownType && currentExt !== '')}
            onClick={typeOther}
          >
            {!knownType && currentExt ? `.${currentExt}` : '…'}
          </button>
        </div>
        {!isDialog && (
          <div className="flex items-center gap-1 shrink-0">
            {onMoveToProject && (
              <button
                type="button"
                className={clsx(typeClass(false), 'flex items-center gap-1.5')}
                title="Move to Project…"
                aria-label="Move to Project…"
                onClick={onMoveToProject}
              >
                <FolderInput size={13} />
                <span className="scratch-strip-label">Move to Project…</span>
              </button>
            )}
            <button
              type="button"
              title="Hide (Rename… is in the tab's menu)"
              aria-label="Hide"
              className={typeClass(false)}
              onClick={onClose}
            >
              <X size={13} />
            </button>
          </div>
        )}
        {isDialog && (
          <button
            type="button"
            className="ml-auto px-3 py-1 text-xs rounded bg-blue-600 hover:bg-blue-500 text-white"
            onClick={() => void submit(resolveScratchName(value, fileName), true)}
          >
            Rename
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="text-xs text-accent-error px-1 pt-1.5">
          {error}
        </div>
      )}
    </div>
  )
}
