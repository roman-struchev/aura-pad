import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Folder } from 'lucide-react'
import type { FileNode } from '../../../shared/fileNode'
import { Modal } from './Modal'
import { Highlighted } from './CommandPalette'
import { fuzzyRank } from '../lib/fuzzy'
import { resolveScratchName, scratchNameProblem } from '../lib/scratch'

interface Props {
  fileName: string
  rootNodes: FileNode[]
  onMove: (dirPath: string, name: string) => void
  onClose: () => void
}

interface FolderEntry {
  // project/sub/folder - what is shown and searched.
  label: string
  node: FileNode
}

// More than anyone scrolls through; typing narrows it down.
const MAX_ROWS = 50

function listFolders(nodes: FileNode[], prefix = ''): FolderEntry[] {
  return nodes
    .filter((n) => n.type === 'directory')
    .flatMap((node) => {
      const label = prefix + node.name
      return [{ label, node }, ...listFolders(node.children ?? [], `${label}/`)]
    })
}

// Where in the open projects a scratch file goes: find the folder by typing
// part of its path, fix the name if it is still Untitled, Enter.
export const MoveToProjectModal: React.FC<Props> = ({ fileName, rootNodes, onMove, onClose }) => {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const [name, setName] = useState(fileName)
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const folders = useMemo(() => listFolders(rootNodes), [rootNodes])
  const results = useMemo(
    () => fuzzyRank(folders, query, (f) => f.label).slice(0, MAX_ROWS),
    [folders, query]
  )

  useEffect(() => {
    listRef.current?.children[selected]?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  const move = (folder: FolderEntry | undefined): void => {
    if (!folder) return
    const finalName = resolveScratchName(name, fileName)
    // Checked here so a taken name is said while it can still be changed; main
    // checks again on disk.
    const taken = folder.node.children?.some(
      (c) => c.name.toLowerCase() === finalName.toLowerCase()
    )
    const problem = taken
      ? `${folder.label} already has ${finalName}`
      : scratchNameProblem(finalName)
    if (problem) setError(problem)
    else onMove(folder.node.path, finalName)
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      move(results[selected]?.item)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = selected + (e.key === 'ArrowDown' ? 1 : -1)
      setSelected(Math.max(0, Math.min(next, results.length - 1)))
      setError(null)
    }
  }

  const fieldClass =
    'w-full min-w-0 bg-fleet-bg border border-fleet-border rounded px-2 py-1.5 text-sm text-fleet-text outline-none focus:border-blue-500'

  return (
    <Modal
      title={`Move "${fileName}" to Project`}
      width="w-[480px]"
      onClose={onClose}
      bodyClassName="flex flex-col min-h-0"
    >
      <div
        data-testid="move-to-project"
        className="flex flex-col min-h-0"
        onKeyDown={handleKeyDown}
      >
        <div className="p-3 border-b border-fleet-border">
          <input
            data-autofocus
            aria-label="Folder"
            placeholder="Find a folder…"
            spellCheck={false}
            className={fieldClass}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelected(0)
              setError(null)
            }}
          />
        </div>
        <div ref={listRef} className="h-[240px] overflow-y-auto py-1">
          {results.map(({ item, indices }, i) => (
            <div
              key={item.node.path}
              data-folder={item.node.path}
              className={`px-4 py-1.5 flex items-center gap-2 cursor-pointer text-sm text-fleet-text ${
                i === selected ? 'bg-fleet-active' : 'hover:bg-fleet-active/50'
              }`}
              // One click chooses, so the name can still be changed; a second
              // one (or Enter, or the button) moves.
              onClick={() => {
                setSelected(i)
                setError(null)
              }}
              onDoubleClick={() => move(item)}
            >
              <Folder size={14} className="shrink-0 opacity-60" />
              <span className="truncate">
                <Highlighted text={item.label} indices={indices} />
              </span>
            </div>
          ))}
          {results.length === 0 && (
            <div className="p-6 text-center text-sm text-fleet-text opacity-70">
              No folder matching “{query}”
            </div>
          )}
        </div>
        <div className="p-3 border-t border-fleet-border flex items-center gap-2">
          <label htmlFor="move-to-project-name" className="text-xs text-fleet-text shrink-0">
            Name
          </label>
          <input
            id="move-to-project-name"
            spellCheck={false}
            className={fieldClass}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
          />
          <button
            type="button"
            disabled={results.length === 0}
            className="px-3 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 text-white shrink-0 disabled:opacity-40"
            onClick={() => move(results[selected]?.item)}
          >
            Move
          </button>
        </div>
        {error && (
          <div role="alert" className="px-3 pb-3 -mt-1 text-xs text-accent-error">
            {error}
          </div>
        )}
      </div>
    </Modal>
  )
}
