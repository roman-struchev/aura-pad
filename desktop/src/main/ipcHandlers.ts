import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import { handleInvoke, handleInvokeWithEvent, handleSend } from './ipc'
import {
  loadWorkspaces,
  saveWorkspaces,
  getWorkspaceTrees,
  getOutsideFolderTrees,
  searchInWorkspaces,
  readFileContent,
  writeFileContent,
  renamePath,
  createPath,
  copyPaths,
  deletePaths,
  movePath
} from './workspaces'
import { readFilesFromClipboard, writeFilesToClipboard } from './clipboardFiles'
import { loadSettings, saveSettings } from './settings'
import { loadOpenTabsState, saveOpenTabsState } from './openTabsState'
import { loadWorkTogetherResumeState, saveWorkTogetherResumeState } from './workTogetherResumeState'
import {
  loadRecentExternalFiles,
  touchRecentExternalFile,
  touchRecentExternalFolder,
  removeRecentExternalFile,
  loadOutsideFolders
} from './recentExternalFiles'
import { listPathMatches } from './pathBrowse'
import { createScratchFile, discardScratchIfEmpty, isScratchPath, moveScratchTo } from './scratches'
import { replaceInFiles, undoReplaceInFiles } from './replaceInFiles'
import { readImageDataUrl, savePastedImage } from './pastedImages'
import { readHttpEnvironments } from './httpEnv'
import {
  downloadDictionary,
  listInstalledDictionaries,
  readDictionary,
  removeDictionary
} from './spellDictionaries'
import { appendHttpRequest } from './httpSave'
import { killListeningProcess, listListeningPorts } from './ports'
import { listSnapshots, readSnapshot, recordSnapshot, shouldSnapshot } from './localHistory'
import {
  grantPath,
  grantPaths,
  isAllowedPath,
  pathDenial,
  relativeDenial,
  PATH_DENIED
} from './pathAccess'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { encodeFileContent } from './encoding'
import { setupWatchers, recordSelfWrite, setOpenFiles } from './watcher'
import {
  getAllRepoStatuses,
  getDiff,
  getHeadContent,
  blameLine,
  stagePaths,
  unstagePaths,
  discardPath,
  commit as gitCommit,
  lastCommitMessage,
  push as gitPush,
  pull as gitPull,
  getLog,
  getBranches,
  checkoutBranch
} from './git'
import {
  listAccounts as gtasksListAccounts,
  getClientStatus as gtasksGetClientStatus,
  addAccount as gtasksAddAccount,
  removeAccount as gtasksRemoveAccount,
  listTaskLists as gtasksListTaskLists,
  listTasks as gtasksListTasks,
  createTask as gtasksCreateTask,
  updateTask as gtasksUpdateTask,
  moveTask as gtasksMoveTask,
  transferTask as gtasksTransferTask
} from './googleTasks'
import { cancelHttpRequest, sendHttpRequest } from './http'
import { clearHttpHistory, loadHttpHistory } from './httpHistory'
import { lintPython, lintEslint, findProjectPython } from './lint'
import { googleWebTranslate } from './translate'
import { applyUpdate } from './updater'
import {
  createSession as workTogetherCreateSession,
  mintLink as workTogetherMintLink,
  revokeLink as workTogetherRevokeLink,
  endSession as workTogetherEndSession,
  getSessionStatus as workTogetherGetSessionStatus,
  connectSession as workTogetherConnectSession,
  sendSessionMessage as workTogetherSendSessionMessage,
  disconnectSession as workTogetherDisconnectSession
} from './workTogether'

// Domain-scoped IPC registration. Window-lifecycle channels (confirm-close,
// decline-close, renderer-ready) stay in index.ts, next to the state they
// mutate; the per-terminal pty channels stay in terminals.ts.

function registerAppIpc(): void {
  handleInvoke('get-app-version', () => app.getVersion())
  handleInvoke('local-history-list', (filePath) =>
    pathDenial(filePath) ? [] : listSnapshots(filePath)
  )

  handleInvoke('local-history-read', (filePath, id) => {
    const denial = pathDenial(filePath)
    if (denial) return { success: false, error: denial }
    return readSnapshot(filePath, id)
  })

  // Spelling dictionaries. No path arguments at all: the language names the
  // dictionary and main decides where it lives, so nothing here widens the
  // filesystem surface.
  // The Ports extension. No path is involved, so the allowlist has nothing to
  // say here; killListeningProcess does its own checking - it will only ever
  // signal a pid that is currently listening (see src/main/ports.ts).
  handleInvoke('list-listening-ports', () => listListeningPorts())
  handleInvoke('kill-listening-process', (pid, force) => killListeningProcess(pid, force))

  handleInvoke('spell-dictionaries', () => listInstalledDictionaries())
  handleInvoke('spell-download-dictionary', (lang) => downloadDictionary(lang))
  handleInvoke('spell-remove-dictionary', (lang) => removeDictionary(lang))
  handleInvoke('spell-read-dictionary', (lang) => readDictionary(lang))

  handleInvoke('get-theme', () => nativeTheme.shouldUseDarkColors)
  handleSend('apply-update', () => applyUpdate())

  handleInvoke('get-settings', () => loadSettings())
  handleInvoke('save-settings', (settings) => {
    saveSettings(settings)
    return settings
  })

  handleInvoke('get-open-tabs', () => loadOpenTabsState())
  handleInvoke('save-open-tabs', (state) => {
    saveOpenTabsState(state)
  })

  handleInvoke('translate-google-web', (text, from, to) => googleWebTranslate(text, from, to))
}

function registerWorkspaceIpc(): void {
  handleInvoke('get-workspaces', () => getWorkspaceTrees())

  handleInvoke('add-workspace', async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || result.filePaths.length === 0) return null

    const selectedPath = result.filePaths[0]
    const paths = loadWorkspaces()

    if (!paths.includes(selectedPath)) {
      paths.push(selectedPath)
      saveWorkspaces(paths)
      setupWatchers()
    }

    return getWorkspaceTrees()
  })

  handleInvoke('remove-workspace', (pathToRemove) => {
    saveWorkspaces(loadWorkspaces().filter((p) => p !== pathToRemove))
    setupWatchers()
    return getWorkspaceTrees()
  })

  handleInvoke('search-projects', (query, options) => searchInWorkspaces(query, options))
  handleInvoke('replace-in-files', (request) => replaceInFiles(request))
  handleInvoke('undo-replace-in-files', () => undoReplaceInFiles())

  handleInvoke('get-recent-external-files', () => loadRecentExternalFiles())
  // Only records a file the renderer was allowed to open in the first place:
  // the list is itself a source of access (see pathAccess), so letting the
  // renderer write into it freely would hand out permanent grants.
  handleInvoke('touch-recent-external-file', (filePath) =>
    isAllowedPath(filePath) ? touchRecentExternalFile(filePath) : loadRecentExternalFiles()
  )
  handleInvoke('remove-recent-external-file', (filePath) => {
    const wasFolder = loadRecentExternalFiles().some(
      (e) => e.path === filePath && e.type === 'directory'
    )
    const entries = removeRecentExternalFile(filePath)
    // A folder entry going away stops being watched; a file entry changes
    // nothing a watcher covers.
    if (wasFolder) setupWatchers()
    return entries
  })

  // Quick Open's Cmd+Enter on a folder. The renderer can only name a folder
  // it was already allowed to see (a path-mode listing grants what it lists),
  // so this never widens access; listing the folder is what keeps that grant
  // across restarts. Home and / are refused: walking and recursively watching
  // either would be enormous.
  handleInvoke('open-outside-folder', async (folderPath) => {
    if (typeof folderPath !== 'string' || pathDenial(folderPath)) return { error: PATH_DENIED }
    const resolved = path.resolve(folderPath)
    try {
      if (!fs.statSync(resolved).isDirectory()) return { error: 'That is not a folder.' }
    } catch {
      return { error: 'That folder does not exist.' }
    }
    if (resolved === path.parse(resolved).root || resolved === os.homedir()) {
      return { error: `${resolved} is too large to open in the sidebar. Pick a folder inside it.` }
    }
    if (loadWorkspaces().some((root) => resolved === root || resolved.startsWith(root + path.sep)))
      return { covered: true as const }
    // Listed folders don't nest: one already holding this folder is where it
    // gets revealed (and the one that counts as used); folders this one holds
    // give way to it.
    const listed = loadOutsideFolders()
    const container = listed.find((f) => resolved === f || resolved.startsWith(f + path.sep))
    if (container) {
      touchRecentExternalFile(container)
    } else {
      for (const inner of listed.filter((f) => f.startsWith(resolved + path.sep))) {
        removeRecentExternalFile(inner)
      }
      touchRecentExternalFolder(resolved)
    }
    const entries = loadRecentExternalFiles()
    setupWatchers()
    return { entries, trees: await getOutsideFolderTrees() }
  })
  handleInvoke('get-outside-folder-trees', () => getOutsideFolderTrees())
  // Quick Open's path mode: what main lists here is what the renderer may then
  // open, which is how a file outside every workspace still gets opened.
  handleInvoke('list-path-matches', (rawInput) => {
    const listing = listPathMatches(rawInput)
    grantPath(listing.dir)
    grantPaths(listing.entries.map((entry) => entry.path))
    return listing
  })

  // Tree context menu's "Open in Finder": reveals the file/folder selected in
  // its parent window (Finder / Explorer / the Linux file manager).
  handleSend('reveal-in-finder', (_event, targetPath) => {
    if (pathDenial(targetPath)) return
    shell.showItemInFolder(targetPath)
  })

  // Tree/tab "Open in Default App". Same allowlist as every other path: this
  // hands a file to another program, which is a bigger step than reading it.
  handleInvoke('open-in-default-app', async (targetPath) => {
    const denial = pathDenial(targetPath)
    if (denial) return { success: false, error: denial }
    // openPath answers with an empty string on success and the OS's own
    // message otherwise ("no application is associated with...").
    const message = await shell.openPath(targetPath)
    return message ? { success: false, error: message } : { success: true }
  })

  handleInvoke('read-file', (filePath) => {
    const denial = pathDenial(filePath)
    return denial ? { success: false, error: denial } : readFileContent(filePath)
  })

  handleInvoke('save-file', (filePath, content) => {
    const denial = pathDenial(filePath)
    if (denial) return { success: false, error: denial }
    // The state this write is about to replace, kept where the user can get
    // back to it (src/main/localHistory.ts). Guarded by shouldSnapshot so the
    // usual autosave - seconds after the last one - doesn't pay for a read of
    // the whole file it is going to overwrite anyway.
    if (shouldSnapshot(filePath)) {
      const previous = readFileContent(filePath)
      if (previous.success && previous.content !== undefined) {
        recordSnapshot(filePath, previous.content, 'Save')
      }
    }
    // Encoded once here so the bytes on disk and the self-write hash the
    // watcher compares against are guaranteed to be the same bytes.
    const encoded = encodeFileContent(filePath, content)
    const result = writeFileContent(filePath, encoded)
    if (result.success) recordSelfWrite(filePath, encoded)
    return result
  })

  // Windows whose open files are being watched for, so a closed window's
  // files stop being watched with it.
  const openFileReporters = new Set<number>()
  handleSend('set-open-files', (event, paths) => {
    const id = event.sender.id
    if (!openFileReporters.has(id)) {
      openFileReporters.add(id)
      event.sender.once('destroyed', () => {
        openFileReporters.delete(id)
        setOpenFiles(id, [])
      })
    }
    // Only paths this window may read anyway - a tab can't hold anything else.
    setOpenFiles(
      id,
      paths.filter((p) => pathDenial(p) === null)
    )
  })

  handleInvoke('rename-path', async (oldPath, newName) => {
    const denial = pathDenial(oldPath)
    if (denial) return { success: false, error: denial }
    const result = await renamePath(oldPath, newName)
    if (result.success) setupWatchers()
    return result
  })

  handleInvoke('create-path', (parentPath, name, type) => {
    const denial = pathDenial(parentPath)
    return denial ? { success: false, error: denial } : createPath(parentPath, name, type)
  })

  handleInvoke('copy-paths', (sourcePaths, targetDirPath) => {
    const denial = pathDenial(...sourcePaths, targetDirPath)
    return denial ? { success: false, error: denial } : copyPaths(sourcePaths, targetDirPath)
  })

  handleInvoke('delete-paths', async (targetPaths) => {
    const denial = pathDenial(...targetPaths)
    if (denial) return { success: false, error: denial }
    const result = await deletePaths(targetPaths)
    // Watchers are re-armed whenever anything was trashed - a partial batch
    // still changed the tree, so this can't hang off `success` alone.
    setupWatchers()
    return result
  })

  handleInvoke('save-pasted-image', (documentPath) => savePastedImage(documentPath))
  handleInvoke('read-image-data-url', (imagePath) => readImageDataUrl(imagePath))

  handleInvoke('clipboard-write-files', (paths) => {
    const denial = pathDenial(...paths)
    return denial ? { success: false, error: denial } : writeFilesToClipboard(paths)
  })

  // Read side of the OS clipboard: the paths come from Finder/Explorer, not
  // from the renderer, and pasting them is what grants them.
  handleInvoke('clipboard-read-files', () => {
    const paths = readFilesFromClipboard()
    grantPaths(paths)
    return paths
  })

  handleInvoke('move-path', async (sourcePath, targetDirPath, newName) => {
    const denial = pathDenial(sourcePath, targetDirPath)
    if (denial) return { success: false, error: denial }
    const result = await movePath(sourcePath, targetDirPath, newName)
    if (result.success) setupWatchers()
    return result
  })
}

// Not part of the typed contracts on purpose: this channel is preload-only
// (see getPathForFile there), and putting it in shared/ipc.ts would generate a
// window.api method that let the page grant itself any path it liked.
function registerDropGrantIpc(): void {
  ipcMain.on('grant-dropped-path', (_event, droppedPath: unknown) => {
    if (typeof droppedPath === 'string') grantPath(droppedPath)
  })
}

function registerGitIpc(): void {
  const refreshedStatuses = (): ReturnType<typeof getAllRepoStatuses> =>
    getAllRepoStatuses(loadWorkspaces())

  handleInvoke('git-status', async () => {
    if (!loadSettings().extensions.git.enabled) return []
    return refreshedStatuses()
  })

  // Every git call runs `git` with the given root as its cwd, so an
  // unchecked root is a shell-out anywhere on disk; the relative paths are
  // checked too, since `../..` walks straight back out of the repo.
  const gitFailure = (denial: string): { success: false; output: string } => ({
    success: false,
    output: denial
  })

  handleInvoke('git-diff', (root, relPath) =>
    relativeDenial(root, [relPath]) ? { original: '', modified: '' } : getDiff(root, relPath)
  )

  handleInvoke('git-head-content', (root, relPath) =>
    relativeDenial(root, [relPath]) ? null : getHeadContent(root, relPath)
  )

  handleInvoke('git-blame-line', (root, relPath, line, content) =>
    relativeDenial(root, [relPath]) ? null : blameLine(root, relPath, line, content)
  )

  handleInvoke('git-stage', async (root, relPaths) => {
    const denial = relativeDenial(root, relPaths)
    const result = denial ? { success: false, error: denial } : await stagePaths(root, relPaths)
    return { ...result, statuses: await refreshedStatuses() }
  })

  handleInvoke('git-unstage', async (root, relPaths) => {
    const denial = relativeDenial(root, relPaths)
    const result = denial ? { success: false, error: denial } : await unstagePaths(root, relPaths)
    return { ...result, statuses: await refreshedStatuses() }
  })

  handleInvoke('git-discard', async (root, relPath) => {
    const denial = relativeDenial(root, [relPath])
    const result = denial ? { success: false, error: denial } : await discardPath(root, relPath)
    return { ...result, statuses: await refreshedStatuses() }
  })

  handleInvoke('git-commit', async (root, message, relPaths, amend) => {
    const denial = relativeDenial(root, relPaths)
    const result = denial
      ? { success: false, error: denial }
      : await gitCommit(root, message, relPaths, amend)
    return { ...result, statuses: await refreshedStatuses() }
  })

  handleInvoke('git-last-commit-message', (root) =>
    pathDenial(root) ? '' : lastCommitMessage(root)
  )
  handleInvoke('git-push', (root) => {
    const denial = pathDenial(root)
    return denial ? gitFailure(denial) : gitPush(root)
  })

  handleInvoke('git-pull', async (root) => {
    const denial = pathDenial(root)
    const result = denial ? gitFailure(denial) : await gitPull(root)
    return { ...result, statuses: await refreshedStatuses() }
  })

  handleInvoke('git-log', (root, limit, skip) =>
    pathDenial(root) ? [] : getLog(root, limit, skip)
  )
  handleInvoke('git-branches', (root) => (pathDenial(root) ? [] : getBranches(root)))

  handleInvoke('git-checkout', async (root, branch) => {
    const denial = pathDenial(root)
    const result = denial ? gitFailure(denial) : await checkoutBranch(root, branch)
    return { ...result, statuses: await refreshedStatuses() }
  })
}

function registerGoogleTasksIpc(): void {
  handleInvoke('gtasks-accounts', () => gtasksListAccounts())
  handleInvoke('gtasks-client-status', () => gtasksGetClientStatus())
  handleInvoke('gtasks-add-account', () => gtasksAddAccount())
  handleInvoke('gtasks-remove-account', (email) => gtasksRemoveAccount(email))
  handleInvoke('gtasks-lists', (email) => gtasksListTaskLists(email))
  handleInvoke('gtasks-tasks', (email, listId) => gtasksListTasks(email, listId))
  handleInvoke('gtasks-create-task', (email, listId, input) =>
    gtasksCreateTask(email, listId, input)
  )
  handleInvoke('gtasks-update-task', (email, listId, taskId, input) =>
    gtasksUpdateTask(email, listId, taskId, input)
  )
  handleInvoke('gtasks-move-task', (email, listId, taskId, previousTaskId, destinationListId) =>
    gtasksMoveTask(email, listId, taskId, previousTaskId, destinationListId)
  )
  handleInvoke('gtasks-transfer-task', (fromEmail, fromListId, taskId, toEmail, toListId) =>
    gtasksTransferTask(fromEmail, fromListId, taskId, toEmail, toListId)
  )
}

function registerHttpIpc(): void {
  handleInvoke('http-send', (requestId, spec) => sendHttpRequest(requestId, spec))
  handleSend('http-cancel', (_event, requestId) => cancelHttpRequest(requestId))
  handleInvoke('http-environments', (filePath) =>
    pathDenial(filePath)
      ? { dir: null, names: [], variables: {}, hasPrivate: false }
      : readHttpEnvironments(filePath)
  )

  handleInvoke('http-save-request', (filePath, block) => {
    const denial = pathDenial(filePath)
    if (denial) return { success: false, error: denial }
    return appendHttpRequest(filePath, block)
  })

  handleInvoke('http-history', () => loadHttpHistory())
  handleInvoke('http-history-clear', () => clearHttpHistory())
}

function registerDiagnosticsIpc(): void {
  // Both shell out with the given path as an argument (and eslint with the
  // root as its cwd), so they are as much a spawn surface as the pty is.
  handleInvoke('find-project-python', (absPath) =>
    pathDenial(absPath) ? null : findProjectPython(absPath)
  )
  handleInvoke('lint-python', (absPath) => (pathDenial(absPath) ? null : lintPython(absPath)))
  handleInvoke('lint-eslint', (absPath, workspaceRoot) =>
    pathDenial(absPath, workspaceRoot) ? [] : lintEslint(absPath, workspaceRoot)
  )
}

function registerWorkTogetherIpc(): void {
  handleInvoke('work-together-create-session', (backendUrl, filePath, language, content, maxTtl) =>
    workTogetherCreateSession(backendUrl, filePath, language, content, maxTtl)
  )
  handleInvoke('work-together-mint-link', (backendUrl, sessionId, hostToken, role, ttlSeconds) =>
    workTogetherMintLink(backendUrl, sessionId, hostToken, role, ttlSeconds)
  )
  handleInvoke('work-together-revoke-link', (backendUrl, sessionId, hostToken, linkId) =>
    workTogetherRevokeLink(backendUrl, sessionId, hostToken, linkId)
  )
  handleInvoke('work-together-end-session', (backendUrl, sessionId, hostToken) =>
    workTogetherEndSession(backendUrl, sessionId, hostToken)
  )
  handleInvoke('work-together-get-status', (backendUrl, sessionId, hostToken) =>
    workTogetherGetSessionStatus(backendUrl, sessionId, hostToken)
  )
  // Bound to the window that opened the session, so a shared tab in a second
  // window receives its own messages.
  handleInvokeWithEvent('work-together-connect', (event, sessionId, backendUrl, token) =>
    workTogetherConnectSession(sessionId, backendUrl, token, event.sender.id)
  )
  handleInvoke('work-together-send', (sessionId, data) => {
    workTogetherSendSessionMessage(sessionId, data)
  })
  handleInvoke('work-together-disconnect', (sessionId) => {
    workTogetherDisconnectSession(sessionId)
  })
  handleInvoke('get-work-together-resume-state', () => loadWorkTogetherResumeState())
  handleInvoke('save-work-together-resume-state', (state) => {
    saveWorkTogetherResumeState(state)
  })
}

// Cmd+T's Untitled-N.txt and what becomes of it - see src/main/scratches.ts.
function registerScratchIpc(): void {
  handleInvoke('create-scratch', () => {
    try {
      return createScratchFile()
    } catch {
      return null
    }
  })

  handleInvokeWithEvent('save-scratch-as', async (event, filePath) => {
    if (!isScratchPath(filePath)) return { error: 'Only an Untitled scratch tab can be moved.' }
    const parent = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.SaveDialogOptions = {
      defaultPath: path.join(app.getPath('documents'), path.basename(filePath))
    }
    const result = parent
      ? await dialog.showSaveDialog(parent, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    try {
      moveScratchTo(filePath, result.filePath)
    } catch (e) {
      return { error: (e as Error).message }
    }
    // The user picked it in a native dialog: theirs to read and write from
    // now on, like a file they opened from Finder.
    grantPath(result.filePath)
    return { newPath: result.filePath }
  })

  handleSend('discard-scratch', (_event, filePath) => discardScratchIfEmpty(filePath))
}

export function registerIpcHandlers(): void {
  registerAppIpc()
  registerWorkspaceIpc()
  registerScratchIpc()
  registerDropGrantIpc()
  registerGitIpc()
  registerGoogleTasksIpc()
  registerHttpIpc()
  registerDiagnosticsIpc()
  registerWorkTogetherIpc()
}
