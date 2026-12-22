import type { AppSettings } from './settings'
import type { OpenTabsState } from './openTabsState'
import type { FileNode } from './fileNode'
import type { ListeningPort } from './ports'
import type { SearchResponse } from './searchResult'
import type { ReplaceRequest, ReplaceResult, SearchOptions } from './searchQuery'
import type { GitBlameLine, GitCommit, GitRepoStatus } from './gitStatus'
import type { GTask, GTaskInput, GTaskList, GTasksClientStatus } from './googleTasks'
import type { HttpEnvironments, HttpHistoryEntry, HttpRequestSpec, HttpSendResult } from './http'
import type { LintMarker } from './lint'
import type { LocalHistoryEntry } from './localHistory'
import type { RecentExternalFile } from './recentExternalFile'
import type { SpellDictionaryFiles, SpellLanguage } from './spellcheck'
import type { PathListingResult } from './pathMatch'

// Handed to a window as it mounts. The files a torn-off window opens with
// arrive separately, as ordinary 'open-file-request' events once the renderer
// announces itself - the same path an OS file open takes, and idempotent, so
// React's double-invoked mount effects can't drop or duplicate them.
//
// `primary` is the main window: the one with the sidebar, the terminal and the
// persisted session. Every other window is a tab someone pulled out - just the
// tab strip and the editor, and its tabs can be pushed back here.
export interface WindowInit {
  primary: boolean
  // Where Cmd+T / Cmd+N scratch files live (src/main/scratches.ts): the
  // renderer keeps them out of the Recently Opened list and offers Save As…
  // on their tabs.
  scratchDir: string
}
import type { MenuAction } from './menuAction'
import type { UpdateNotification, UpdateProgress } from './updateNotification'
import type {
  WorkTogetherLink,
  WorkTogetherLinkRole,
  WorkTogetherResult,
  WorkTogetherSession,
  WorkTogetherSessionStatus,
  WorkTogetherResumeState
} from './workTogether'

// The single source of truth for every IPC channel: its name, its arguments,
// and its result type. main registers handlers against these contracts
// (src/main/ipc.ts), the preload script *generates* the renderer-facing
// window.api from the method->channel maps below, and window.api's type in
// the renderer is derived from the same maps - so a signature exists in
// exactly one place instead of the three hand-synced copies (main handler,
// preload wrapper, index.d.ts) this file replaced.

export interface OpResult {
  success: boolean
  error?: string
}

export interface FileReadResult extends OpResult {
  content?: string
}

// Why an image came back empty: the viewer says so instead of showing a
// blank pane. `size` (bytes) is set whenever the file could be stat'ed.
export interface ImageDataUrlResult {
  success: boolean
  dataUrl?: string
  size?: number
  reason?: 'too-large' | 'unsupported' | 'denied' | 'missing'
}

// An image pasted into a Markdown file, written next to it: the relative path
// is what goes into the document, the absolute one is what the tree and the
// watcher deal in.
export interface PastedImageResult extends OpResult {
  relativePath?: string
  absolutePath?: string
}

// rename/create/copy/move/delete of a tree entry. On success carries the
// rebuilt workspace trees so the renderer doesn't need a second round-trip.
export interface PathOpResult extends OpResult {
  newPath?: string
  trees?: FileNode[]
}

// The batch form of the above, for operations that run over a whole tree
// selection (or an OS-clipboard file list): `error` carries the collected
// per-entry failures, `trees` comes back even on partial failure.
export interface PathsOpResult extends OpResult {
  newPaths?: string[]
  trees?: FileNode[]
}

// stage/unstage/discard/commit: success flag plus the post-operation repo
// statuses, again to save the immediate follow-up status call.
export interface GitMutationResult extends OpResult {
  statuses: GitRepoStatus[]
}

// push/pull/checkout surface git's own stdout/stderr - auth errors and
// non-fast-forward messages are outcomes the user needs to read, not just a
// boolean.
export interface GitCombinedResult {
  success: boolean
  output: string
}

export type GTasksResult<T> = { success: true; data: T } | { success: false; error: string }

export interface GTasksAddAccountResult extends OpResult {
  email?: string
}

export interface TranslateResult extends OpResult {
  text?: string
}

export type GTaskUpdateInput = Partial<GTaskInput> & { status?: 'needsAction' | 'completed' }

// ---------------------------------------------------------------------------
// invoke (renderer -> main -> renderer)

export interface InvokeContracts {
  'get-app-version': { args: []; result: string }
  'get-workspaces': { args: []; result: FileNode[] }
  // null when the user cancels the folder picker.
  'add-workspace': { args: []; result: FileNode[] | null }
  'remove-workspace': { args: [path: string]; result: FileNode[] }
  // Quick Open's Cmd+Enter on a folder: lists it under "Recently Opened
  // (Outside)". `covered` when a workspace already holds it (the renderer
  // reveals it there instead); `error` when main refuses (never listed, not
  // a folder, home or /).
  'open-outside-folder': {
    args: [path: string]
    result:
      | { covered: true }
      | { covered?: false; entries: RecentExternalFile[]; trees: FileNode[] }
      | { covered?: false; error: string }
  }
  'get-outside-folder-trees': { args: []; result: FileNode[] }
  'search-projects': { args: [query: string, options?: SearchOptions]; result: SearchResponse }
  // Replace across files, and the single step back out of it. Both act on the
  // renderer's explicit selection - see src/main/replaceInFiles.ts.
  'replace-in-files': { args: [request: ReplaceRequest]; result: ReplaceResult }
  'undo-replace-in-files': { args: []; result: ReplaceResult }
  'get-recent-external-files': { args: []; result: RecentExternalFile[] }
  'touch-recent-external-file': { args: [filePath: string]; result: RecentExternalFile[] }
  'remove-recent-external-file': { args: [filePath: string]; result: RecentExternalFile[] }
  'list-path-matches': { args: [rawInput: string]; result: PathListingResult }
  'read-file': { args: [path: string]; result: FileReadResult }
  'save-file': { args: [path: string, content: string]; result: OpResult }
  'rename-path': { args: [oldPath: string, newName: string]; result: PathOpResult }
  'create-path': {
    args: [parentPath: string, name: string, type: 'file' | 'directory']
    result: PathOpResult
  }
  'copy-paths': { args: [sourcePaths: string[], targetDirPath: string]; result: PathsOpResult }
  'delete-paths': { args: [targetPaths: string[]]; result: PathsOpResult }
  'move-path': {
    args: [sourcePath: string, targetDirPath: string, newName?: string]
    result: PathOpResult
  }
  // File copy/paste against the OS clipboard, so Finder/Explorer and the
  // tree share one clipboard in both directions.
  'clipboard-write-files': { args: [paths: string[]]; result: OpResult }
  'clipboard-read-files': { args: []; result: string[] }
  // Whether this window owns the persisted session - see createWindow in
  // src/main/index.ts.
  'get-window-init': { args: []; result: WindowInit }
  // A fresh empty Untitled-N.txt for Cmd+T - see src/main/scratches.ts. null
  // if it could not be written.
  'create-scratch': { args: []; result: string | null }
  // Save As… on a scratch tab: asks where, then moves the file there. null
  // when the user cancels the dialog.
  'save-scratch-as': { args: [path: string]; result: { newPath?: string; error?: string } | null }
  // Write the clipboard's image next to a Markdown file - see
  // src/main/pastedImages.ts.
  'save-pasted-image': { args: [documentPath: string]; result: PastedImageResult }
  // A local image the Markdown preview references (or the image viewer
  // shows), as a data: URL (the page's CSP has no file: source, on purpose).
  'read-image-data-url': {
    args: [imagePath: string]
    result: ImageDataUrlResult
  }
  // Local history: the states a file was in before AuraPad wrote over it,
  // newest first, and the text of one of them (see src/main/localHistory.ts).
  'local-history-list': { args: [filePath: string]; result: LocalHistoryEntry[] }
  'local-history-read': { args: [filePath: string, id: string]; result: FileReadResult }
  // Hand a file to whatever the OS opens it with (the tree's and the tab's
  // "Open in Default App"). An invoke, not a send: "no application knows how
  // to open this" is an answer the user needs to see.
  'open-in-default-app': { args: [targetPath: string]; result: OpResult }
  // Spelling dictionaries: which are installed, getting one, dropping one,
  // and handing its text to the checker's worker (src/main/spellDictionaries).
  // The Ports extension: what is listening on this machine, and stopping one
  // of them (src/main/ports.ts).
  'list-listening-ports': { args: []; result: ListeningPort[] }
  'kill-listening-process': { args: [pid: number, force: boolean]; result: OpResult }
  'spell-dictionaries': { args: []; result: SpellLanguage[] }
  'spell-download-dictionary': { args: [lang: string]; result: OpResult }
  'spell-remove-dictionary': { args: [lang: string]; result: OpResult }
  'spell-read-dictionary': { args: [lang: string]; result: SpellDictionaryFiles }
  'get-theme': { args: []; result: boolean }
  'get-settings': { args: []; result: AppSettings }
  'save-settings': { args: [settings: AppSettings]; result: AppSettings }
  'get-open-tabs': { args: []; result: OpenTabsState }
  'save-open-tabs': { args: [state: OpenTabsState]; result: void }
  'create-pty': { args: [cwd?: string]; result: string }
  'git-status': { args: []; result: GitRepoStatus[] }
  'git-diff': {
    args: [root: string, relPath: string]
    result: { original: string; modified: string }
  }
  'git-head-content': { args: [root: string, relPath: string]; result: string | null }
  'git-blame-line': {
    args: [root: string, relPath: string, line: number, content: string]
    result: GitBlameLine | null
  }
  'git-stage': { args: [root: string, relPaths: string[]]; result: GitMutationResult }
  'git-unstage': { args: [root: string, relPaths: string[]]; result: GitMutationResult }
  'git-discard': { args: [root: string, relPath: string]; result: GitMutationResult }
  'git-commit': {
    args: [root: string, message: string, relPaths: string[], amend: boolean]
    result: GitMutationResult
  }
  'git-last-commit-message': { args: [root: string]; result: string }
  'git-push': { args: [root: string]; result: GitCombinedResult }
  'git-pull': {
    args: [root: string]
    result: GitCombinedResult & { statuses: GitRepoStatus[] }
  }
  'git-log': { args: [root: string, limit: number, skip: number]; result: GitCommit[] }
  'git-branches': { args: [root: string]; result: string[] }
  'git-checkout': {
    args: [root: string, branch: string]
    result: GitCombinedResult & { statuses: GitRepoStatus[] }
  }
  'gtasks-accounts': { args: []; result: string[] }
  'gtasks-client-status': { args: []; result: GTasksClientStatus }
  'gtasks-add-account': { args: []; result: GTasksAddAccountResult }
  'gtasks-remove-account': { args: [email: string]; result: void }
  'gtasks-lists': { args: [email: string]; result: GTasksResult<GTaskList[]> }
  'gtasks-tasks': { args: [email: string, listId: string]; result: GTasksResult<GTask[]> }
  'gtasks-create-task': {
    args: [email: string, listId: string, input: GTaskInput]
    result: GTasksResult<GTask>
  }
  'gtasks-update-task': {
    args: [email: string, listId: string, taskId: string, input: GTaskUpdateInput]
    result: GTasksResult<GTask>
  }
  'gtasks-move-task': {
    args: [
      email: string,
      listId: string,
      taskId: string,
      previousTaskId?: string,
      destinationListId?: string
    ]
    result: GTasksResult<GTask>
  }
  // Moves a task (with its subtasks) into a list of another connected
  // account: created there, then deleted here. Resolves with the new task.
  'gtasks-transfer-task': {
    args: [fromEmail: string, fromListId: string, taskId: string, toEmail: string, toListId: string]
    result: GTasksResult<GTask>
  }
  // The HTTP client. requestId is the renderer's handle for cancelling a
  // request that is still in flight (see the http-cancel send channel).
  'http-send': { args: [requestId: string, spec: HttpRequestSpec]; result: HttpSendResult }
  // Newest first, capped at HTTP_HISTORY_LIMIT; clearing returns the (empty)
  // list so the caller doesn't need a second round-trip.
  // The environments a .http file can run against, and appending a request
  // built in the HTTP Client tab to a .http file so it stops being a one-off.
  'http-environments': { args: [filePath: string]; result: HttpEnvironments }
  'http-save-request': { args: [filePath: string, block: string]; result: OpResult }
  'http-history': { args: []; result: HttpHistoryEntry[] }
  'http-history-clear': { args: []; result: HttpHistoryEntry[] }
  'find-project-python': { args: [absPath: string]; result: string | null }
  'lint-python': { args: [absPath: string]; result: LintMarker | null }
  'lint-eslint': { args: [absPath: string, workspaceRoot: string]; result: LintMarker[] }
  'translate-google-web': {
    args: [text: string, from: string, to: string]
    result: TranslateResult
  }
  'work-together-create-session': {
    args: [
      backendUrl: string,
      filePath: string,
      language: string,
      content: string,
      maxTtlSeconds: number
    ]
    result: WorkTogetherResult<WorkTogetherSession>
  }
  'work-together-mint-link': {
    args: [
      backendUrl: string,
      sessionId: string,
      hostToken: string,
      role: WorkTogetherLinkRole,
      ttlSeconds: number
    ]
    result: WorkTogetherResult<WorkTogetherLink>
  }
  'work-together-revoke-link': {
    args: [backendUrl: string, sessionId: string, hostToken: string, linkId: string]
    result: WorkTogetherResult<void>
  }
  'work-together-end-session': {
    args: [backendUrl: string, sessionId: string, hostToken: string]
    result: WorkTogetherResult<void>
  }
  'work-together-get-status': {
    args: [backendUrl: string, sessionId: string, hostToken: string]
    result: WorkTogetherResult<WorkTogetherSessionStatus>
  }
  // Opens (or replaces) the main-process WebSocket relay for this session;
  // resolves once the socket is open or has failed/timed out, so the
  // renderer knows whether it's safe to start sending sync/awareness frames.
  'work-together-connect': {
    args: [sessionId: string, backendUrl: string, token: string]
    result: { success: boolean; error?: string }
  }
  'work-together-send': {
    args: [sessionId: string, data: Uint8Array]
    result: void
  }
  'work-together-disconnect': {
    args: [sessionId: string]
    result: void
  }
  // Sessions still live when the Host last quit/reloaded, so they can be
  // reconnected to (not re-created) on next launch - see
  // shared/workTogether.ts's WorkTogetherResumableSession doc comment.
  'get-work-together-resume-state': { args: []; result: WorkTogetherResumeState }
  'save-work-together-resume-state': { args: [state: WorkTogetherResumeState]; result: void }
}

// window.api method name -> invoke channel.
export const INVOKE_CHANNELS = {
  getAppVersion: 'get-app-version',
  getWorkspaces: 'get-workspaces',
  addWorkspace: 'add-workspace',
  removeWorkspace: 'remove-workspace',
  openOutsideFolder: 'open-outside-folder',
  getOutsideFolderTrees: 'get-outside-folder-trees',
  searchProjects: 'search-projects',
  replaceInFiles: 'replace-in-files',
  undoReplaceInFiles: 'undo-replace-in-files',
  getRecentExternalFiles: 'get-recent-external-files',
  touchRecentExternalFile: 'touch-recent-external-file',
  removeRecentExternalFile: 'remove-recent-external-file',
  listPathMatches: 'list-path-matches',
  readFile: 'read-file',
  saveFile: 'save-file',
  renamePath: 'rename-path',
  createPath: 'create-path',
  copyPaths: 'copy-paths',
  deletePaths: 'delete-paths',
  movePath: 'move-path',
  writeClipboardFiles: 'clipboard-write-files',
  readClipboardFiles: 'clipboard-read-files',
  getWindowInit: 'get-window-init',
  createScratch: 'create-scratch',
  saveScratchAs: 'save-scratch-as',
  savePastedImage: 'save-pasted-image',
  readImageDataUrl: 'read-image-data-url',
  localHistoryList: 'local-history-list',
  localHistoryRead: 'local-history-read',
  openInDefaultApp: 'open-in-default-app',
  listListeningPorts: 'list-listening-ports',
  killListeningProcess: 'kill-listening-process',
  spellDictionaries: 'spell-dictionaries',
  spellDownloadDictionary: 'spell-download-dictionary',
  spellRemoveDictionary: 'spell-remove-dictionary',
  spellReadDictionary: 'spell-read-dictionary',
  getTheme: 'get-theme',
  getSettings: 'get-settings',
  saveSettings: 'save-settings',
  getOpenTabs: 'get-open-tabs',
  saveOpenTabs: 'save-open-tabs',
  createPty: 'create-pty',
  getGitStatus: 'git-status',
  getGitDiff: 'git-diff',
  getGitHeadContent: 'git-head-content',
  gitBlameLine: 'git-blame-line',
  gitStage: 'git-stage',
  gitUnstage: 'git-unstage',
  gitDiscard: 'git-discard',
  gitCommit: 'git-commit',
  gitLastCommitMessage: 'git-last-commit-message',
  gitPush: 'git-push',
  gitPull: 'git-pull',
  gitLog: 'git-log',
  gitBranches: 'git-branches',
  gitCheckout: 'git-checkout',
  gtasksAccounts: 'gtasks-accounts',
  gtasksClientStatus: 'gtasks-client-status',
  gtasksAddAccount: 'gtasks-add-account',
  gtasksRemoveAccount: 'gtasks-remove-account',
  gtasksLists: 'gtasks-lists',
  gtasksTasks: 'gtasks-tasks',
  gtasksCreateTask: 'gtasks-create-task',
  gtasksUpdateTask: 'gtasks-update-task',
  gtasksMoveTask: 'gtasks-move-task',
  gtasksTransferTask: 'gtasks-transfer-task',
  httpSend: 'http-send',
  httpEnvironments: 'http-environments',
  httpSaveRequest: 'http-save-request',
  httpHistory: 'http-history',
  httpHistoryClear: 'http-history-clear',
  findProjectPython: 'find-project-python',
  lintPython: 'lint-python',
  lintEslint: 'lint-eslint',
  translateGoogleWeb: 'translate-google-web',
  workTogetherCreateSession: 'work-together-create-session',
  workTogetherMintLink: 'work-together-mint-link',
  workTogetherRevokeLink: 'work-together-revoke-link',
  workTogetherEndSession: 'work-together-end-session',
  workTogetherGetStatus: 'work-together-get-status',
  workTogetherConnect: 'work-together-connect',
  workTogetherSend: 'work-together-send',
  workTogetherDisconnect: 'work-together-disconnect',
  getWorkTogetherResumeState: 'get-work-together-resume-state',
  saveWorkTogetherResumeState: 'save-work-together-resume-state'
} as const satisfies Record<string, keyof InvokeContracts>

// ---------------------------------------------------------------------------
// send (renderer -> main, fire-and-forget)

export interface SendContracts {
  // Tear a tab off into its own window.
  'open-in-new-window': [paths: string[]]
  // The way back: hand a tab to the main window. Emptying the detached one
  // out is what closes it, via 'close-window' below - same as closing its
  // last tab any other way.
  'move-tab-to-primary': [path: string]
  'close-window': []
  // A scratch tab closed with nothing in it: main deletes the file - only if
  // it is in the scratch folder and empty on disk.
  'discard-scratch': [path: string]
  'reveal-in-finder': [targetPath: string]
  'confirm-close': []
  'decline-close': []
  'renderer-ready': []
  'apply-update': []
  'destroy-pty': [termId: string]
  'pty-write': [termId: string, data: string]
  'pty-resize': [termId: string, cols: number, rows: number]
  'http-cancel': [requestId: string]
  // Every file this window has open in a tab, so main can watch the ones no
  // workspace root covers (src/main/watcher.ts). Sent whole on each change.
  'set-open-files': [paths: string[]]
}

export const SEND_CHANNELS = {
  openInNewWindow: 'open-in-new-window',
  moveTabToPrimary: 'move-tab-to-primary',
  closeWindow: 'close-window',
  discardScratch: 'discard-scratch',
  revealInFinder: 'reveal-in-finder',
  confirmClose: 'confirm-close',
  declineClose: 'decline-close',
  notifyRendererReady: 'renderer-ready',
  applyUpdate: 'apply-update',
  destroyPty: 'destroy-pty',
  ptyWrite: 'pty-write',
  ptyResize: 'pty-resize',
  httpCancel: 'http-cancel',
  setOpenFiles: 'set-open-files'
} as const satisfies Record<string, keyof SendContracts>

// ---------------------------------------------------------------------------
// events (main -> renderer). The per-terminal pty-data-<id>/pty-exit-<id>
// channels are dynamic and stay hand-written in the preload script.

export interface EventContracts {
  'theme-updated': [isDark: boolean]
  'workspaces-changed': [trees: FileNode[]]
  // The folders listed under "Recently Opened (Outside)", rebuilt.
  'outside-folders-changed': [trees: FileNode[]]
  'file-changed-externally': [path: string]
  'open-file-request': [path: string]
  'request-close': []
  'menu-action': [action: MenuAction]
  'update-notification': [update: UpdateNotification]
  'update-progress': [progress: UpdateProgress]
  'git-status-changed': [statuses: GitRepoStatus[]]
}

export const EVENT_CHANNELS = {
  onThemeUpdated: 'theme-updated',
  onWorkspacesChanged: 'workspaces-changed',
  onOutsideFoldersChanged: 'outside-folders-changed',
  onFileChangedExternally: 'file-changed-externally',
  onOpenFileRequest: 'open-file-request',
  onRequestClose: 'request-close',
  onMenuAction: 'menu-action',
  onUpdateNotification: 'update-notification',
  onUpdateProgress: 'update-progress',
  onGitStatusChanged: 'git-status-changed'
} as const satisfies Record<string, keyof EventContracts>

// ---------------------------------------------------------------------------
// The renderer-facing window.api shape, derived from the maps above.

export type Unsubscribe = () => void

export type InvokeApi = {
  [M in keyof typeof INVOKE_CHANNELS]: (
    ...args: InvokeContracts[(typeof INVOKE_CHANNELS)[M]]['args']
  ) => Promise<InvokeContracts[(typeof INVOKE_CHANNELS)[M]]['result']>
}

export type SendApi = {
  [M in keyof typeof SEND_CHANNELS]: (...args: SendContracts[(typeof SEND_CHANNELS)[M]]) => void
}

export type EventApi = {
  [M in keyof typeof EVENT_CHANNELS]: (
    callback: (...args: EventContracts[(typeof EVENT_CHANNELS)[M]]) => void
  ) => Unsubscribe
}

// getPathForFile is appended where the DOM `File` type exists
// (src/preload/index.d.ts) - shared code compiles under the node tsconfig too.
export type AuraPadApi = InvokeApi &
  SendApi &
  EventApi & {
    onPtyData: (termId: string, callback: (data: string) => void) => Unsubscribe
    onPtyExit: (termId: string, callback: () => void) => Unsubscribe
    // Per-session, dynamic like the pty channels above: one binary Yjs
    // sync/awareness/control frame per event (see specification.md §4-5),
    // and the close code/reason once the backend drops the connection.
    onWorkTogetherMessage: (sessionId: string, callback: (data: Uint8Array) => void) => Unsubscribe
    onWorkTogetherClosed: (
      sessionId: string,
      callback: (code: number, reason: string) => void
    ) => Unsubscribe
  }
