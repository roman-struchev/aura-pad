import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import type { FileNode } from './components/FileTree'
import { GlobalSearch } from './components/GlobalSearch'
import { FileSearch } from './components/FileSearch'
import { CommandPalette } from './components/CommandPalette'
import { MarkdownPreview } from './components/MarkdownPreview'
import { HtmlPreview } from './components/HtmlPreview'
import { ImageViewer } from './components/ImageViewer'
import { ZoomableImage } from './components/ZoomableImage'
import { PlantUmlPreview } from './components/PlantUmlPreview'
import { SettingsModal } from './components/SettingsModal'
import { TabBar } from './components/TabBar'
import { Sidebar } from './components/Sidebar'
import { AppHeader } from './components/AppHeader'
import { Breadcrumbs } from './components/Breadcrumbs'
import { FileActions } from './components/FileActions'
import { TerminalPanel } from './components/TerminalPanel'
import { UpdateToast } from './components/UpdateToast'
import { NameInputModal } from './components/NameInputModal'
import { MoveToProjectModal } from './components/MoveToProjectModal'
import { ScratchNamer } from './components/ScratchNamer'
import { Modal } from './components/Modal'
import { HttpSaveRequestModal } from './components/HttpSaveRequestModal'
import { PortsTab } from './components/PortsTab'
import { AiModals } from './components/AiModals'
import { GoogleTasksTab } from './components/GoogleTasksTab'
import { HttpClientTab } from './components/HttpClientTab'
import { GoogleTasksConfigModal } from './components/GoogleTasksConfigModal'
import { WorkTogetherConfigModal } from './components/WorkTogetherConfigModal'
import { ShareDialog } from './components/ShareDialog'
import { isExtensionPath, makeExtensionPath, parseExtensionPath } from '../../shared/extensionTab'
import type { WindowInit } from '../../shared/ipc'
import { EXTENSIONS } from './lib/extensions'
import { TreeContextMenu } from './components/TreeContextMenu'
import { LocalHistoryModal } from './components/LocalHistoryModal'
import { SpellcheckConfigModal } from './components/SpellcheckConfigModal'
import { DENSITY } from './density'
import { useTheme } from './hooks/useTheme'
import { useSettings } from './hooks/useSettings'
import { isBottomDock, useTerminals } from './hooks/useTerminals'
import { useTabs } from './hooks/useTabs'
import { useWorkspaceTree } from './hooks/useWorkspaceTree'
import { useGitStatus } from './hooks/useGitStatus'
import { useGitDecorations } from './hooks/useGitDecorations'
import { useDiagnostics } from './hooks/useDiagnostics'
import { useSidebarWidth } from './hooks/useSidebarWidth'
import { usePaneWidth } from './hooks/usePaneWidth'
import { useHttpClient } from './hooks/useHttpClient'
import { useRecentExternalFiles } from './hooks/useRecentExternalFiles'
import { useVoiceInput } from './hooks/useVoiceInput'
import { useReadAloud } from './hooks/useReadAloud'
import { useTranslate } from './hooks/useTranslate'
import { useWorkTogether } from './hooks/useWorkTogether'
import { useSpellcheck } from './hooks/useSpellcheck'
import type { MenuAction } from '../../shared/menuAction'
import { useMenuActions } from './hooks/useMenuActions'
import { useAppUpdate } from './hooks/useAppUpdate'
import { useMonacoWidgetFixes } from './hooks/useMonacoWidgetFixes'
import { useWindowLifecycle } from './hooks/useWindowLifecycle'
import { useHttpEnvironments } from './hooks/useHttpEnvironments'
import { buildCommands, type Command } from './lib/commands'
import { useGlobalHotkeys } from './hooks/useGlobalHotkeys'
import type { HttpRequestSpec } from '../../shared/http'
import { TranslatePopup } from './components/TranslatePopup'
import { DialogHost } from './components/DialogHost'
import { alertDialog } from './lib/dialogs'
import { isScratchPath, isUntitledScratch } from './lib/scratch'
import { untitledNumber } from '../../shared/scratchName'
import { useStableCallback } from './lib/useStableCallback'
import { findRepoForRoot } from './lib/repoForRoot'
import {
  isHtmlPath,
  isHttpPath,
  isImagePath,
  isPlantUmlPath,
  isPreviewablePath,
  isProsePath,
  isMarkdownPath,
  isSvgPath
} from './lib/fileType'
import { HttpResponsePane } from './components/HttpResponsePane'
import { curlCommandAt, toCurl } from './lib/http/curl'
import {
  blockAtLine,
  buildRequest,
  buildRequestFromText,
  parseHttpFile,
  defaultRequestName,
  specToHttpBlock,
  type BuildResult
} from './lib/http/httpFile'
import { setHttpBlockHandlers } from './lib/http/monacoHttp'
import { getLanguage } from './lib/language'
import { modelPath, modelUri } from './lib/modelUri'
import { getMonacoTheme } from './lib/editorTheme'
import { basename, dirname, isUnderAnyRoot } from './lib/path'
import { prettyPrintMarkup } from './lib/formatMarkup'
import { quoteForShell } from './lib/shellQuote'
import { MONO_FONT_FAMILY } from './lib/fonts'
import Editor from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import clsx from 'clsx'

function App(): React.JSX.Element {
  const { settings, settingsLoaded, updateSetting } = useSettings()
  // Read through a ref by the once-subscribed handlers (menu accelerators,
  // Monaco actions) so their guards see the live enabled flags, not a stale
  // mount-time snapshot.
  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = settings
  })
  const resolvedTheme = useTheme(settings.theme)
  const monacoTheme = getMonacoTheme(resolvedTheme)
  const density = DENSITY[settings.uiMode]

  const gitGutterOn = settings.extensions.git.enabled && settings.gitGutterEnabled
  // Stable identity unless the settings that feed it change - a fresh object
  // literal per render makes the editor re-apply updateOptions() on every
  // App render (i.e. on every keystroke).
  const editorOptions = useMemo<monaco.editor.IStandaloneEditorConstructionOptions>(
    () => ({
      minimap: { enabled: false },
      fontFamily: MONO_FONT_FAMILY,
      fontSize: density.editorFontSize,
      wordWrap: 'on',
      padding: { top: 6 },
      scrollBeyondLastLine: false,
      lineNumbers: settings.lineNumbersEnabled ? 'on' : 'off',
      // Tighter gutter than Monaco's defaults; 0 when line numbers are off
      // so text isn't indented for no reason.
      lineNumbersMinChars: settings.lineNumbersEnabled ? 4 : 0,
      // Wide enough for the git change bar when it is on.
      lineDecorationsWidth: (settings.lineNumbersEnabled ? 4 : 0) + (gitGutterOn ? 5 : 0),
      scrollbar: { verticalScrollbarSize: 5, horizontalScrollbarSize: 5 },
      stickyScroll: { enabled: settings.stickyScrollEnabled, maxLineCount: 4 }
    }),
    [density.editorFontSize, settings.lineNumbersEnabled, settings.stickyScrollEnabled, gitGutterOn]
  )

  const terminal = useTerminals()
  const http = useHttpClient()
  const workTogether = useWorkTogether({
    enabled: settings.extensions.workTogether.enabled,
    settingsLoaded,
    backendUrl: settings.extensions.workTogether.backendUrl,
    displayName: settings.extensions.workTogether.displayName || 'Host'
  })
  // Lets tab close/cleanup skip disposing the Monaco model for a path that's
  // still being shared (see the isPathShared guard in removeTabFromState).
  // `settingsLoaded` holds the session restore back until `tabsEnabled` is
  // the user's real choice rather than the default.
  // Whether this window owns the persisted session: a window torn off a tab
  // leaves openTabs.json alone (see createWindow in src/main/index.ts), and
  // the file it was torn off with arrives as an open-file-request below. The
  // restore inside useTabs is held back until this answer lands, so a
  // detached window never restores the primary window's list on its way to
  // being told not to.
  const [windowInit, setWindowInit] = useState<WindowInit | null>(null)
  useEffect(() => {
    window.api.getWindowInit().then(setWindowInit)
  }, [])
  // A torn-off window shows the tab and its editor, nothing else - no file
  // tree, no git panel, no terminal. Those all belong to the main window,
  // which is also where the tab goes when it is pushed back.
  const isLeanWindow = windowInit !== null && !windowInit.primary
  const scratchDir = windowInit?.scratchDir ?? null
  // The menu-action handler subscribes once, so it reads this through a ref
  // like it does the tabs themselves.
  const isLeanWindowRef = useRef(isLeanWindow)
  isLeanWindowRef.current = isLeanWindow
  const tabs = useTabs(
    settings.tabsEnabled,
    settingsLoaded && windowInit !== null,
    workTogether.isSharing,
    workTogether.stop,
    windowInit?.primary ?? true,
    scratchDir
  )
  // Lets a resumed session whose model didn't exist yet at reconnect time
  // (the tab wasn't open, or wasn't the active one) bind to it once it
  // actually becomes the active tab.
  const { notifyActivePath } = workTogether
  useEffect(() => {
    if (tabs.selectedPath) notifyActivePath(tabs.selectedPath)
  }, [tabs.selectedPath, notifyActivePath])
  // useTabs (like most of this file's hooks) returns a fresh object literal
  // every render, so effects that only need to *call* something on it (not
  // react to one of its values changing) read it through this ref instead of
  // depending on `tabs` itself - otherwise they'd tear down and re-attach
  // their listener on every single render. Written from an effect (not
  // inline during render) since refs aren't safe to mutate while rendering.
  const tabsRef = useRef(tabs)
  useEffect(() => {
    tabsRef.current = tabs
  })
  const terminalRef = useRef(terminal)
  useEffect(() => {
    terminalRef.current = terminal
  })
  const renameInputRef = useRef<HTMLInputElement>(null)
  const createInputRef = useRef<HTMLInputElement>(null)
  const tree = useWorkspaceTree({
    onFileCreated: tabs.openTab,
    onPathChanged: tabs.remapTabPaths,
    onPathDeleted: tabs.closeTabsUnder,
    renameInputRef,
    createInputRef
  })
  const treeRef = useRef(tree)
  useEffect(() => {
    treeRef.current = tree
  })
  const voice = useVoiceInput(settings.voiceModel, settings.voiceLanguage, (text) =>
    tabsRef.current.insertTextAtCursor(text)
  )
  // Same ref pattern as tabsRef: the menu-action hook subscribes once but
  // must always call the current render's toggle (which sees live status).
  const voiceRef = useRef(voice)
  useEffect(() => {
    voiceRef.current = voice
  })
  // Dictation needs an open file to insert into. If that file is showing the
  // Markdown/HTML preview, starting dictation flips it back to source first -
  // the text lands in the editor, which must be mounted. Everything reads
  // through refs so the menu accelerator (subscribed once) stays correct.
  const toggleDictation = (): void => {
    const t = tabsRef.current
    const v = voiceRef.current
    if (v.status !== 'idle') {
      // Stop/ignore paths don't care about the editor.
      v.toggle()
      return
    }
    if (!settingsRef.current.dictationEnabled) return
    if (!isProsePath(t.selectedPath)) return
    if (t.showMarkdownPreview && t.activeTabPath)
      t.updateTab(t.activeTabPath, { showPreview: false })
    v.toggle()
  }
  const canDictate = settings.dictationEnabled && isProsePath(tabs.selectedPath)

  // One entry point for both the toolbar buttons and the Option+Cmd+L menu
  // accelerator: picks the formatter by the active file's extension. Reads
  // through tabsRef so the menu handler (subscribed once) never acts on a
  // stale tab snapshot.
  const formatActiveDocument = (): void => {
    const t = tabsRef.current
    const path = t.activeTabPath
    if (!path) return
    if (path.endsWith('.json')) {
      try {
        t.setFileContent(path, JSON.stringify(JSON.parse(t.fileContent), null, 2))
      } catch {
        alertDialog('Invalid JSON format.')
      }
    } else if (path.endsWith('.html') || path.endsWith('.htm') || path.endsWith('.xml')) {
      t.setFileContent(path, prettyPrintMarkup(t.fileContent))
    }
  }

  // Where a terminal opened without explicit context (toolbar button, Ctrl+`)
  // should start: the workspace root the active file belongs to, else the
  // first open workspace, else undefined (falls back to the user's home).
  const defaultTerminalCwd = (): string | undefined => {
    const roots = treeRef.current.rootNodes
    const active = tabsRef.current.selectedPath
    const activeRoot = active
      ? roots.find((r) => active === r.path || active.startsWith(r.path + '/'))
      : undefined
    return (activeRoot ?? roots[0])?.path
  }

  const openDefaultTerminal = (): void => {
    terminalRef.current.openNewTerminal(defaultTerminalCwd())
  }

  // Shared by the toolbar button and the Ctrl+` menu accelerator.
  const toggleTerminal = (): void => {
    const term = terminalRef.current
    if (!term.showTerminal && term.terminals.length === 0) openDefaultTerminal()
    else term.setShowTerminal(!term.showTerminal)
  }

  // Hide/show the whole file-tree sidebar (button + Cmd+B); persisted in
  // settings so it survives a restart.
  const toggleSidebar = (): void => updateSetting('sidebarVisible', !settings.sidebarVisible)

  const readAloud = useReadAloud(settings.readVoices)
  const readAloudRef = useRef(readAloud)
  useEffect(() => {
    readAloudRef.current = readAloud
  })
  // The live Monaco instance, captured on mount - needed here (not just
  // inside useTabs) so read-aloud can start from the selection/cursor.
  const editorInstanceRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  // The same instance mirrored into state, so the translation popup (which
  // must be conditionally *rendered* with it) doesn't read a ref mid-render.
  const [mountedEditor, setMountedEditor] = useState<monaco.editor.IStandaloneCodeEditor | null>(
    null
  )

  const translate = useTranslate(settings.translateModel, settings.translatePair)
  const translateRef = useRef(translate)
  useEffect(() => {
    translateRef.current = translate
  })
  // Translation acts on the editor selection, so preview mode (no editor
  // mounted, nothing selected) is a no-op - unlike dictation, there's no
  // sensible fallback to flip to.
  const startTranslate = (): void => {
    if (!settingsRef.current.translateEnabled) return
    if (tabsRef.current.showMarkdownPreview || isImagePath(tabsRef.current.selectedPath)) return
    const editor = editorInstanceRef.current
    if (!editor) return
    translateRef.current.translateSelection(editor)
  }

  // Reads the selection if there is one; otherwise from the cursor to the end
  // of the file, falling back to the whole file if the cursor is already at
  // (or past) the end and that range is empty; in Markdown/HTML preview mode
  // (no editor mounted) the whole file. Markdown is flattened to prose before
  // speaking.
  const startReadAloud = (): void => {
    if (!settingsRef.current.readAloudEnabled) return
    const t = tabsRef.current
    if (!t.selectedPath) return
    const markdown = isMarkdownPath(t.selectedPath)
    let text = t.fileContent
    const editor = editorInstanceRef.current
    const model = editor?.getModel()
    if (!t.showMarkdownPreview && editor && model) {
      const selection = editor.getSelection()
      const position = editor.getPosition()
      if (selection && !selection.isEmpty()) {
        text = model.getValueInRange(selection)
      } else if (position) {
        const full = model.getFullModelRange()
        const fromCursor = model.getValueInRange(
          new monaco.Range(position.lineNumber, position.column, full.endLineNumber, full.endColumn)
        )
        text = fromCursor.trim().length > 0 ? fromCursor : model.getValue()
      }
    }
    readAloudRef.current.speak(text, { markdown })
  }

  // Fold-all / unfold-all toggle for the toolbar. Monaco ships both commands
  // (editor.foldAll / editor.unfoldAll) but wires no UI to them; a single
  // button flips between the two. Monaco has no "is everything folded" query,
  // so we track which file we last folded and derive the toggle state from
  // that - switching files naturally shows "fold" again (folds are per-model
  // view state and don't carry a shared "all folded" flag).
  const [foldedPath, setFoldedPath] = useState<string | null>(null)
  const foldedAll = !!tabs.selectedPath && foldedPath === tabs.selectedPath
  const toggleFold = (): void => {
    const editor = editorInstanceRef.current
    if (!editor) return
    const next = !foldedAll
    editor.getAction(next ? 'editor.foldAll' : 'editor.unfoldAll')?.run()
    setFoldedPath(next ? tabs.selectedPath : null)
  }

  const handleEditorMount = (editor: monaco.editor.IStandaloneCodeEditor): void => {
    tabs.handleEditorDidMount(editor)
    workTogether.registerEditor(editor)
    editorInstanceRef.current = editor
    setMountedEditor(editor)
    // The editor unmounts (and is disposed) when the last tab closes or the
    // preview takes over; drop the state mirror so nothing renders against a
    // disposed instance.
    editor.onDidDispose(() => setMountedEditor((cur) => (cur === editor ? null : cur)))
    // Right-click -> Read Aloud, for the selection (or from the cursor).
    editor.addAction({
      id: 'aurapad.read-aloud',
      label: 'Read Aloud',
      contextMenuGroupId: '9_aurapad',
      contextMenuOrder: 1,
      run: () => startReadAloud()
    })
    // Right-click -> Translate Selection; grayed out with nothing selected.
    // The keybinding here handles Option+Cmd+T while the editor has focus
    // (focused web content sees the key before the native menu on macOS);
    // the Edit-menu accelerator (menu.ts) covers every other focus state.
    editor.addAction({
      id: 'aurapad.translate',
      label: 'Translate Selection',
      contextMenuGroupId: '9_aurapad',
      contextMenuOrder: 2,
      precondition: 'editorHasSelection',
      keybindings: [monaco.KeyMod.Alt | monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyT],
      run: () => startTranslate()
    })
    // Right-click -> Run HTTP Request, plus the Cmd+Enter that fires while
    // the editor has focus (the Edit-menu accelerator covers the rest). Not
    // limited to .http files on purpose: a curl command in a README or a
    // shell script is exactly the case this started from.
    editor.addAction({
      id: 'aurapad.run-http',
      label: 'Run HTTP Request',
      contextMenuGroupId: '9_aurapad',
      contextMenuOrder: 0,
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      run: () => runHttpRequest()
    })
  }
  const git = useGitStatus(settings.extensions.git.enabled, tabs.saveAllDirtyFileTabs)
  useDiagnostics(tabs.selectedPath, tabs.isSaved, tree.rootNodes)
  useGitDecorations({
    editor: mountedEditor,
    path: tabs.selectedPath && !isExtensionPath(tabs.selectedPath) ? tabs.selectedPath : null,
    repos: git.repos,
    gutterEnabled: settings.gitGutterEnabled,
    blameEnabled: settings.inlineBlameEnabled
  })
  const recentExternalFiles = useRecentExternalFiles()

  // Record every open tab that falls outside all workspace roots, so it
  // shows up in the sidebar's "Recently Opened" list even after the tab
  // closes. Keyed on the path lists (not the object references) so this
  // only re-runs when a tab or workspace root actually changes. Gated on
  // rootsLoaded because on startup the tab-restore effect resolves before
  // the workspace tree finishes its (slower, filesystem-walking) initial
  // scan - running this against a still-empty root list would wrongly
  // flag every restored workspace tab as "outside".
  const openTabPathsKey = tabs.tabs.map((t) => t.path).join('\n')
  const rootPathsKey = tree.rootNodes.map((r) => r.path).join('\n')
  const outsideFolderPaths = recentExternalFiles.entries
    .filter((e) => e.type === 'directory')
    .map((e) => e.path)
  const outsideFoldersKey = outsideFolderPaths.join('\n')
  useEffect(() => {
    if (!tree.rootsLoaded) return
    const rootPaths = tree.rootNodes.map((r) => r.path)
    for (const tabPath of tabs.tabs.map((t) => t.path)) {
      // Extension tabs (ext://...) are synthetic, not real files, so they
      // never belong in the "Recently Opened (Outside)" list.
      if (isExtensionPath(tabPath)) continue
      // Untitled scratches (Cmd+T) live in the app's own folder: they are
      // reached through their tabs, and most are deleted as soon as they are
      // closed empty - an entry would only point at nothing. One the user
      // named is listed: once its tab is closed, nothing else leads to it.
      if (isUntitledScratch(tabPath, scratchDir)) continue
      if (isUnderAnyRoot(tabPath, rootPaths)) continue
      // A file inside a listed outside folder is reached through that folder:
      // it gets no entry of its own, it keeps the folder's from ageing out.
      const folder = outsideFolderPaths.find((f) => isUnderAnyRoot(tabPath, [f]))
      recentExternalFiles.touch(folder ?? tabPath)
    }
    // Undo any past mis-touches (e.g. from this same race before this fix,
    // or a workspace added after a file was opened externally) - an entry
    // that now resolves under a root (a folder added through Add Folder
    // included), anything inside another listed folder, or a synthetic
    // extension path that slipped in from an older version, doesn't belong in
    // the outside list.
    for (const entry of recentExternalFiles.entries) {
      const coveredByFolder = outsideFolderPaths.some(
        (f) => f !== entry.path && isUnderAnyRoot(entry.path, [f])
      )
      if (
        isExtensionPath(entry.path) ||
        isUntitledScratch(entry.path, scratchDir) ||
        isUnderAnyRoot(entry.path, rootPaths) ||
        coveredByFolder
      )
        recentExternalFiles.remove(entry.path)
    }
  }, [openTabPathsKey, rootPathsKey, outsideFoldersKey, tree.rootsLoaded, scratchDir])
  const sidebarWidth = useSidebarWidth(settings.sidebarWidth, settings.sidebarPosition, (w) =>
    updateSetting('sidebarWidth', w)
  )
  const httpPaneWidth = usePaneWidth(settings.httpPaneWidth, (w) =>
    updateSetting('httpPaneWidth', w)
  )

  // A response belongs to the tab it was run from; when that tab goes away
  // (closed, or its file deleted) the response - possibly megabytes of body -
  // has nowhere left to be shown, so it is dropped and any request still in
  // flight for it is cancelled.
  useEffect(() => {
    http.prune(openTabPathsKey ? openTabPathsKey.split('\n') : [])
  }, [openTabPathsKey, http])

  // Removing an entry from the "Recently Opened" list also closes its tab,
  // if it's still open - otherwise the tab would keep dangling with no way
  // to get back to it from the sidebar.
  // For a folder entry, that is every tab under it.
  const handleRemoveRecentExternalFile = async (path: string): Promise<void> => {
    for (const t of tabs.tabs.filter((t) => isUnderAnyRoot(t.path, [path]))) {
      await tabs.closeTab(t.path)
    }
    await window.api.removeRecentExternalFile(path).then(recentExternalFiles.replace)
    tree.refreshOutsideNodes()
  }

  // Search / settings overlay state
  const [showSearch, setShowSearch] = useState(false)
  // Survives the overlay unmounting so reopening Cmd+Shift+F restores the
  // last query. A ref (not state): it changes on every keystroke in the
  // overlay and nothing should re-render on that. Its value is snapshotted
  // into searchInitialQuery state at open time (refs can't be read during
  // render).
  const lastSearchQueryRef = useRef('')
  const [searchInitialQuery, setSearchInitialQuery] = useState('')
  // "Replace in Files" is the same overlay, opened with its replace row out.
  const [searchStartsInReplace, setSearchStartsInReplace] = useState(false)
  const [showFileSearch, setShowFileSearch] = useState(false)
  const [showCommandPalette, setShowCommandPalette] = useState(false)
  const [showSpellcheckConfig, setShowSpellcheckConfig] = useState(false)
  // The tab whose local history is open (null = closed).
  const [historyPath, setHistoryPath] = useState<string | null>(null)
  // The request waiting to be written to a .http file (from the HTTP Client tab).
  const [httpSaveSpec, setHttpSaveSpec] = useState<HttpRequestSpec | null>(null)
  // Quick open's live query, so switching to search-in-files carries it over.
  // Same reasoning as lastSearchQueryRef: it changes on every keystroke.
  const fileSearchQueryRef = useRef('')
  const [fileSearchInitialQuery, setFileSearchInitialQuery] = useState('')
  // Bumped whenever a command re-seeds Quick Open's query while the dialog is
  // already up: it keys the component, so "Go to Line…" pressed over an open
  // Quick Open really resets it to ":" instead of leaving the old query in
  // place (initialQuery is only read when it mounts).
  const [fileSearchSeed, setFileSearchSeed] = useState(0)
  // IDEA-style: opening search with text selected in the editor prefills the
  // query with that selection; otherwise the previous query is shown again.
  // Either way the overlay pre-selects it, so typing starts a fresh query.
  //
  // The two overlays are mutually exclusive - realising halfway through a
  // quick open that the file is better found by its contents switches this
  // one dialog over, query and all, instead of stacking a second one behind
  // it (and vice versa, below).
  const openGlobalSearch = (openWithReplace = false): void => {
    setShowCommandPalette(false)
    setSearchStartsInReplace(openWithReplace)
    if (showFileSearch) {
      lastSearchQueryRef.current = fileSearchQueryRef.current
      setShowFileSearch(false)
    } else {
      const selected = tabsRef.current.getSelectedText()
      if (selected && !selected.includes('\n')) lastSearchQueryRef.current = selected
    }
    setSearchInitialQuery(lastSearchQueryRef.current)
    setShowSearch(true)
  }
  // Double-Shift / "Go to File…": a toggle, except while search-in-files is
  // up - then it's the same switch in the other direction.
  const toggleFileSearch = (): void => {
    setShowCommandPalette(false)
    if (showSearch) {
      setShowSearch(false)
      setFileSearchInitialQuery(lastSearchQueryRef.current)
      fileSearchQueryRef.current = lastSearchQueryRef.current
      setShowFileSearch(true)
      return
    }
    if (!showFileSearch) {
      // Quick open always starts empty - only a switch seeds it.
      setFileSearchInitialQuery('')
      fileSearchQueryRef.current = ''
    }
    setShowFileSearch(!showFileSearch)
  }
  // Quick Open, opened straight into one of its locator modes: ":" for a line
  // number, "#" for the open file's structure (see lib/quickOpenQuery.ts).
  // The same dialog, so the two never stack with it or with each other.
  const openFileSearchWith = (prefix: ':' | '#'): void => {
    setShowCommandPalette(false)
    setShowSearch(false)
    setFileSearchInitialQuery(prefix)
    fileSearchQueryRef.current = prefix
    setFileSearchSeed((n) => n + 1)
    setShowFileSearch(true)
  }
  // Find Action toggles like Quick Open does, and takes over from whichever
  // other overlay is up rather than covering it.
  const toggleCommandPalette = (): void => {
    setShowSearch(false)
    setShowFileSearch(false)
    setShowCommandPalette((prev) => !prev)
  }
  const [showSettings, setShowSettings] = useState(false)
  // The dictation/read-aloud dialogs double as their Settings pages -
  // "Configure…" opens them on top of the Settings modal.
  const [showDictationConfig, setShowDictationConfig] = useState(false)
  const [showReadAloudConfig, setShowReadAloudConfig] = useState(false)
  const [showTranslateConfig, setShowTranslateConfig] = useState(false)
  const [showGoogleTasksConfig, setShowGoogleTasksConfig] = useState(false)
  const [showWorkTogetherConfig, setShowWorkTogetherConfig] = useState(false)
  const [showShareDialog, setShowShareDialog] = useState(false)
  // The file tree's share badge can point at a shared file that isn't the
  // active tab (or isn't open at all, if it was closed while still shared) -
  // open it first so ShareDialog's `tabs.selectedPath` lookup resolves to
  // the right session.
  const openShareDialogFor = async (path: string): Promise<void> => {
    await tabs.openTab(path)
    setShowShareDialog(true)
  }
  const [sidebarView, setSidebarView] = useState<'files' | 'git'>('files')
  // Which repo the git panel shows; set by the file tree's per-root badge.
  const [gitPanelRoot, setGitPanelRoot] = useState<string | null>(null)
  const appUpdate = useAppUpdate()

  useMonacoWidgetFixes()

  useGlobalHotkeys({
    // Escape priority chain: the translation popup sits on top of whatever
    // else is going on; then dictation (stop recording, throw the take away);
    // then read-aloud (stop speaking).
    onEscape: () => {
      if (treeRef.current.contextMenu) {
        treeRef.current.setContextMenu(null)
        return true
      }
      if (translateRef.current.popup) {
        translateRef.current.closePopup()
        return true
      }
      if (voiceRef.current.status === 'recording') {
        voiceRef.current.cancelRecording()
        return true
      }
      if (readAloudRef.current.speaking) {
        readAloudRef.current.stop()
        return true
      }
      return false
    },
    onToggleQuickOpen: toggleFileSearch,
    onCommandPalette: toggleCommandPalette,
    onGoToLine: () => openFileSearchWith(':'),
    onGoToSymbol: () => openFileSearchWith('#'),
    hasTreeSelection: tree.selectedPaths.length > 0,
    onCopySelection: tree.copySelection,
    onPasteIntoSelection: tree.pasteIntoSelection,
    onDeleteSelection: tree.deleteSelection
  })

  useEffect(() => {
    const handleClickOutside = (): void => tree.setContextMenu(null)
    window.addEventListener('click', handleClickOutside)
    return () => window.removeEventListener('click', handleClickOutside)
  }, [])

  // Put the cursor into this file's text as soon as the editor shows it: a new
  // file is for typing into, wherever focus was when it was asked for. An
  // object, so asking for the same path again is a new request.
  // `view` puts the cursor and scroll back where they were in the file this
  // one is a rename of: a new path is a new model, which starts at the top.
  type FocusRequest = { path: string; view?: monaco.editor.ICodeEditorViewState | null }
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null)
  const handledFocusRef = useRef<FocusRequest | null>(null)
  useEffect(() => {
    if (!focusRequest || handledFocusRef.current === focusRequest) return
    if (tabs.selectedPath !== focusRequest.path || !mountedEditor) return
    if (mountedEditor.getModel()?.uri.toString() !== modelUri(focusRequest.path).toString()) return
    handledFocusRef.current = focusRequest
    if (focusRequest.view) mountedEditor.restoreViewState(focusRequest.view)
    mountedEditor.focus()
  }, [focusRequest, tabs.selectedPath, mountedEditor])

  // Cmd+N's window gets its scratch as an ordinary file request.
  const handleFileRequested = useCallback((filePath: string): void => {
    if (untitledNumber(basename(filePath)) !== null) setFocusRequest({ path: filePath })
  }, [])
  useWindowLifecycle(tabsRef, handleFileRequested)

  // The name/type strip over the text of the active tab, for as long as the
  // file is Untitled: also once there is text in it, since "this should be
  // JSON" often comes after typing. Naming the file, moving it or the ✕ ends
  // it. Not while the file is shared: a rename ends the session.
  const [closedStrips, setClosedStrips] = useState<string[]>([])
  const scratchStripPath =
    tabs.selectedPath &&
    isUntitledScratch(tabs.selectedPath, scratchDir) &&
    !closedStrips.includes(tabs.selectedPath) &&
    !workTogether.isSharing(tabs.selectedPath)
      ? tabs.selectedPath
      : null
  const scratchNameRef = useRef<HTMLInputElement>(null)
  const [scratchRenamePath, setScratchRenamePath] = useState<string | null>(null)

  const renameScratch = async (
    path: string,
    name: string,
    focusEditor: boolean
  ): Promise<string | null> => {
    const wasActive = tabs.selectedPath === path
    const view = wasActive ? mountedEditor?.saveViewState() : null
    const result = await tabs.renameScratch(path, name)
    if ('error' in result) return result.error
    if (result.newPath !== path) recentExternalFiles.remove(path)
    if (focusEditor && wasActive) setFocusRequest({ path: result.newPath, view })
    return null
  }

  // A scratch into a folder of a project: the picker (moveScratchPath is the
  // file it is open for), or its tab dropped on the tree.
  const [moveScratchPath, setMoveScratchPath] = useState<string | null>(null)
  const canMoveScratch = tree.rootNodes.length > 0
  const moveScratch = async (path: string, dir: string, name = basename(path)): Promise<void> => {
    const wasActive = tabs.selectedPath === path
    const view = wasActive ? mountedEditor?.saveViewState() : null
    // Before the rename, never after it: a write to the old path would bring
    // that file back.
    if (!(await tabs.flushTab(path))) return
    const renamed = await tabs.renameScratch(path, name)
    if ('error' in renamed) return alertDialog(renamed.error)
    const newPath = await tree.handleMove(renamed.newPath, dir)
    if (!newPath) return
    recentExternalFiles.remove(path)
    if (wasActive) setFocusRequest({ path: newPath, view })
  }

  // Cmd+T: an Untitled scratch file (src/main/scratches.ts) in a new tab of
  // this window. Cmd+N, its new-window twin, is handled by main alone.
  //
  // With an empty one already in front there is nothing to add: the key goes
  // to its text, and from the text to its name field.
  const openScratchTab = async (): Promise<void> => {
    if (scratchStripPath && tabsRef.current.fileContent === '') {
      if (document.activeElement?.closest('.monaco-editor')) scratchNameRef.current?.focus()
      else setFocusRequest({ path: scratchStripPath })
      return
    }
    const filePath = await window.api.createScratch()
    if (filePath) {
      // The number may have been used before, by a tab whose strip was closed.
      setClosedStrips((prev) => prev.filter((p) => p !== filePath))
      setFocusRequest({ path: filePath })
      tabsRef.current.openTab(filePath)
    } else await alertDialog('Could not create a new file.')
  }

  const menuActions: Record<MenuAction, () => void> = {
    'new-tab': () => void openScratchTab(),
    'open-folder': () => treeRef.current.handleAddFolder(),
    save: () => tabsRef.current.handleSave(),
    // Context-sensitive: with focus anywhere inside the terminal panel (the
    // xterm textarea, or the panel itself after a click on its tab strip) Cmd+W closes the active terminal, not the
    // file tab hidden underneath it.
    'close-tab': () => {
      if (document.activeElement?.closest('[data-terminal-panel]')) {
        terminalRef.current.closeActiveTerminal()
      } else {
        tabsRef.current.handleCloseFile()
      }
    },
    'reopen-tab': () => tabsRef.current.reopenClosedTab(),
    'go-to-file': toggleFileSearch,
    'go-to-line': () => openFileSearchWith(':'),
    'go-to-symbol': () => openFileSearchWith('#'),
    'command-palette': toggleCommandPalette,
    'find-in-files': () => openGlobalSearch(),
    'replace-in-files': () => openGlobalSearch(true),
    'detach-tab': () => {
      const path = tabsRef.current.activeTabPath
      if (!path) return
      // Same command, mirrored: out of the main window, back into it from a
      // torn-off one.
      if (isLeanWindowRef.current) tabsRef.current.returnTab(path)
      else tabsRef.current.detachTab(path)
    },
    // Context-sensitive like close-tab above: with focus inside the terminal
    // panel Cmd+K clears that terminal (iTerm2/VS Code muscle memory) rather
    // than toggling the git panel behind it.
    'toggle-git-panel': () => {
      if (document.activeElement?.closest('[data-terminal-panel]')) {
        terminalRef.current.clearActiveTerminal()
      } else {
        setSidebarView((prev) => (prev === 'git' ? 'files' : 'git'))
      }
    },
    'toggle-sidebar': toggleSidebar,
    'toggle-dictation': toggleDictation,
    'translate-selection': startTranslate,
    'format-document': formatActiveDocument,
    'toggle-preview': () => {
      const t = tabsRef.current
      if (t.activeTabPath && isPreviewablePath(t.selectedPath)) t.togglePreview(t.activeTabPath)
    },
    'toggle-terminal': toggleTerminal,
    'run-http-request': () => runHttpRequest(),
    preferences: () => setShowSettings(true)
  }
  useMenuActions(menuActions)

  const httpEnv = useHttpEnvironments(tabs.selectedPath)
  const httpEnvironmentName = settings.extensions.httpClient.environment
  const httpEnvVariables = (httpEnvironmentName && httpEnv?.variables[httpEnvironmentName]) || {}

  // "Save as .http" from the HTTP Client form: which file, under which
  // heading (HttpSaveRequestModal), then append it there.
  const startHttpSave = (spec: HttpRequestSpec): void => setHttpSaveSpec(spec)

  const confirmHttpSave = async (target: string, name: string): Promise<void> => {
    const spec = httpSaveSpec
    if (!spec || !target) return
    setHttpSaveSpec(null)
    const result = await window.api.httpSaveRequest(target, specToHttpBlock(spec, name))
    if (!result.success) {
      await alertDialog(result.error ?? 'The request could not be saved.')
      return
    }
    // Opened right away: seeing the block land in the file is what tells the
    // user what was saved, and where.
    await tabs.openTab(target)
  }

  const selectHttpEnvironment = (name: string): void =>
    updateSetting('extensions', {
      ...settings.extensions,
      httpClient: { ...settings.extensions.httpClient, environment: name }
    })

  // Spell checking for the active prose file. The words the user adds go into
  // settings like any other preference, so they survive a restart and follow
  // the rest of the app's state.
  const addSpellWord = useStableCallback((word: string): void => {
    const existing = settings.spellUserWords
    if (existing.some((w) => w.toLowerCase() === word.toLowerCase())) return
    updateSetting('spellUserWords', [...existing, word])
  })
  const spell = useSpellcheck({
    enabled: settings.spellcheckEnabled,
    languages: settings.spellLanguages,
    userWords: settings.spellUserWords,
    path: tabs.selectedPath,
    content: tabs.fileContent,
    onAddWord: addSpellWord
  })

  // "Run" for the HTTP client. Every trigger (the ▶ Run CodeLens, Cmd+Enter,
  // the toolbar button, the Edit menu) lands here; they differ only in how
  // the request is located. An explicit selection always wins, then the
  // .http block - or the curl command - the cursor sits in.
  const runHttpRequest = useStableCallback((atLine?: number): void => {
    const path = tabs.selectedPath
    if (!path) return
    const editor = editorInstanceRef.current
    const model = editor?.getModel()
    const text = model?.getValue() ?? tabs.fileContent
    // Relative paths inside a request (-d @body.json, `< ./payload.json`)
    // resolve against the file's own directory, the way its author meant.
    const cwd = dirname(path)
    const selection = editor?.getSelection()
    const selected =
      selection && !selection.isEmpty() ? (model?.getValueInRange(selection) ?? '') : ''
    const cursorLine = atLine ?? (selection ? selection.positionLineNumber - 1 : 0)

    let built: BuildResult
    if (selected.trim()) {
      built = buildRequestFromText(selected, cwd, httpEnvVariables)
    } else if (isHttpPath(path)) {
      const block = blockAtLine(parseHttpFile(text, httpEnvVariables), cursorLine)
      built = block ? buildRequest(block, cwd) : { ok: false, error: 'No request in this file' }
    } else {
      // Any other file: a curl command the cursor is inside of, so a snippet
      // pasted into a README or a shell script is runnable where it lives.
      const command = curlCommandAt(text.split('\n'), cursorLine)
      built = command
        ? buildRequestFromText(command, cwd)
        : { ok: false, error: 'Put the cursor on a curl command, or select one, to run it' }
    }

    if (!built.ok) {
      http.showError(path, 'Request', built.error)
      return
    }
    http.send(path, built.spec)
  })

  const copyHttpBlockAsCurl = useStableCallback((line: number): void => {
    const path = tabs.selectedPath
    if (!path) return
    const text = editorInstanceRef.current?.getModel()?.getValue() ?? tabs.fileContent
    const block = blockAtLine(parseHttpFile(text, httpEnvVariables), line)
    const built = block ? buildRequest(block, dirname(path)) : null
    if (!built) return
    if (!built.ok) {
      http.showError(path, 'Request', built.error)
      return
    }
    navigator.clipboard.writeText(toCurl(built.spec))
  })

  // Monaco commands are registered once per process (there is no per-component
  // command scope), so the CodeLens calls through to whatever these stable
  // callbacks currently do.
  useEffect(() => {
    setHttpBlockHandlers({
      run: (_uri, line) => runHttpRequest(line),
      copyAsCurl: (_uri, line) => copyHttpBlockAsCurl(line)
    })
  }, [runHttpRequest, copyHttpBlockAsCurl])

  // Through the project's .venv/venv when there is one (the packages the
  // script imports live there), else the system python3.
  const runPythonFile = async (path: string): Promise<void> => {
    const quotedPath = quoteForShell(path, window.api.platform)
    const venvPython = await window.api.findProjectPython(path)
    const python = venvPython ? quoteForShell(venvPython, window.api.platform) : 'python3'
    terminal.openNewTerminal(dirname(path), `${python} ${quotedPath}`)
  }

  // The tree's eye icon: open the file and flip its preview. togglePreview
  // reads the tab's current showPreview inside its own state updater, so a
  // freshly opened file (showPreview:false) always turns preview on, and
  // re-clicking the eye on an already-previewing file flips back to source -
  // without racing a stale snapshot on rapid clicks across files.
  const previewMarkdown = async (node: FileNode): Promise<void> => {
    await tabs.openTab(node.path)
    tabs.togglePreview(node.path)
  }

  const openTerminalHere = (node: FileNode): void => {
    const cwd = node.type === 'directory' ? node.path : dirname(node.path)
    terminal.openNewTerminal(cwd)
  }

  const handleWindowDragOver = (e: DragEvent): void => {
    e.preventDefault()
  }

  // Open files dropped in from Finder/Explorer. webUtils.getPathForFile
  // resolves a dropped File's absolute filesystem path; directories are
  // silently skipped (openTab's readFile call just fails quietly for them,
  // same as any other unreadable path).
  const handleWindowDrop = (e: DragEvent): void => {
    e.preventDefault()
    for (const file of Array.from(e.dataTransfer.files)) {
      const filePath = window.api.getPathForFile(file)
      if (filePath) tabs.openTab(filePath)
    }
  }

  // An extension tab's synthetic path never matches a workspace root, so for
  // the breadcrumb/branch logic below its bound project (if any) stands in
  // for the "selected file". Google Tasks has no root - it falls through to
  // the no-selection defaults.
  const activeExt = tabs.selectedPath ? parseExtensionPath(tabs.selectedPath) : null
  const hasFileActions = !!tabs.selectedPath && !activeExt
  // The response pane belongs to the tab the request was run from, so it
  // follows tab switches instead of showing another file's response.
  const activeExchange = tabs.selectedPath ? http.exchanges[tabs.selectedPath] : undefined

  // Enabled built-in extensions that open as tabs, listed in the sidebar's
  // Extensions section (hidden when the list is empty).
  const enabledExtensions = (
    [
      ['http-client', settings.extensions.httpClient.enabled],
      ['ports', settings.extensions.ports.enabled],
      ['google-tasks', settings.extensions.googleTasks.enabled]
    ] as const
  )
    .filter(([, enabled]) => enabled)
    .map(([id]) => ({ id, icon: EXTENSIONS[id].icon, label: EXTENSIONS[id].title(null) }))

  // Show the active file where it lives in the tree (toolbar button and the
  // palette's "Reveal Active File"): un-hide the sidebar, leave the git panel,
  // scroll the row into view.
  const revealActiveFile = (): void => {
    if (!settings.sidebarVisible) updateSetting('sidebarVisible', true)
    setSidebarView('files')
    if (tabs.selectedPath) tree.setRevealPath(tabs.selectedPath)
  }

  // A breadcrumb click: like revealActiveFile, for any folder on the path.
  const revealPathInTree = (path: string): void => {
    if (!settings.sidebarVisible) updateSetting('sidebarVisible', true)
    setSidebarView('files')
    tree.revealAndSelect(path)
  }

  // Entry point from the file tree's per-root branch badge: focus that
  // root's repo in the git panel and reveal the panel. Also un-hides the
  // sidebar, since the git panel lives inside it.
  const openGitPanel = useStableCallback((rootPath: string): void => {
    setGitPanelRoot(findRepoForRoot(git.repos, rootPath)?.root ?? rootPath)
    setSidebarView('git')
    if (!settings.sidebarVisible) updateSetting('sidebarVisible', true)
  })

  // Everything the command palette offers, assembled only while it is open:
  // the native menu's own actions (lib/commands.ts turns them into entries)
  // plus what has no menu entry at all - the extension tabs, the terminal,
  // and the per-file actions that otherwise live in the floating toolbar.
  const paletteCommands = (): Command[] => {
    const filePath = hasFileActions ? tabs.selectedPath : null
    const extras: Command[] = []
    if (filePath) {
      extras.push({
        id: 'reveal-active-file',
        label: 'Reveal Active File in Tree',
        group: 'Go',
        run: revealActiveFile
      })
      // An image is never written by the editor, so it has no history.
      if (!isImagePath(filePath)) {
        extras.push({
          id: 'local-history',
          label: 'Local History…',
          group: 'File',
          run: () => setHistoryPath(filePath)
        })
      }
      if (filePath.endsWith('.py')) {
        extras.push({
          id: 'run-python',
          label: 'Run Python File',
          group: 'Run',
          run: () => runPythonFile(filePath)
        })
      }
      if (settings.readAloudEnabled && isProsePath(filePath)) {
        extras.push({ id: 'read-aloud', label: 'Read Aloud', group: 'Edit', run: startReadAloud })
      }
    }
    // Selecting occurrences, IDEA-style - the keys are Monaco keybinding rules
    // (monaco-setup.ts), listed here so they can be found at all.
    // The editor is read when the command runs, not while the palette
    // renders - a ref is not render state.
    if (filePath && !isImagePath(filePath)) {
      const mac = window.api.platform === 'darwin'
      const occurrence = (
        id: string,
        label: string,
        command: string,
        accelerator: string
      ): Command => ({
        id,
        label,
        group: 'Edit',
        accelerator,
        run: () => {
          const editor = editorInstanceRef.current
          if (!editor) return
          editor.focus()
          editor.trigger('command-palette', command, null)
        }
      })
      extras.push(
        occurrence(
          'add-next-occurrence',
          'Add Selection for Next Occurrence',
          'editor.action.addSelectionToNextFindMatch',
          mac ? 'Ctrl+G' : 'Alt+J'
        ),
        occurrence(
          'unselect-occurrence',
          'Unselect Occurrence',
          'cursorUndo',
          mac ? 'Ctrl+Shift+G' : 'Alt+Shift+J'
        ),
        occurrence(
          'select-all-occurrences',
          'Select All Occurrences',
          'editor.action.selectHighlights',
          mac ? 'Ctrl+Mod+G' : 'Ctrl+Alt+Shift+J'
        )
      )
    }
    if (canMoveScratch && isScratchPath(filePath, scratchDir)) {
      extras.push({
        id: 'move-to-project',
        label: 'Move to Project…',
        group: 'File',
        run: () => setMoveScratchPath(filePath)
      })
    }
    // Cmd+N belongs to main (a window is not the renderer's to open), so
    // this is the palette's own route to the same thing: a scratch file,
    // torn straight off into a window of its own.
    extras.push({
      id: 'new-window',
      label: 'New Window',
      group: 'File',
      accelerator: 'Mod+N',
      run: async () => {
        const scratch = await window.api.createScratch()
        if (scratch) window.api.openInNewWindow([scratch])
      }
    })
    extras.push({
      id: 'new-terminal',
      label: 'New Terminal',
      group: 'View',
      run: openDefaultTerminal
    })
    if (tabs.tabs.length > 0) {
      extras.push({
        id: 'close-all-tabs',
        label: 'Close All Tabs',
        group: 'File',
        run: () => tabs.closeAllTabs()
      })
    }
    for (const ext of enabledExtensions) {
      extras.push({
        id: `open-${ext.id}`,
        label: `Open ${ext.label}`,
        group: 'View',
        run: () => tabs.openTab(makeExtensionPath(ext.id))
      })
    }
    return buildCommands(
      menuActions,
      {
        activePath: filePath,
        canDictate,
        canReadAloud: settings.readAloudEnabled && isProsePath(filePath),
        translateEnabled: settings.translateEnabled
      },
      extras
    )
  }

  // Identity-stable wrappers for everything the memoized FileTree rows (via
  // Sidebar) receive - the hooks recreate their functions every render, and
  // a single fresh callback would re-render the whole expanded forest on
  // each keystroke.
  const handleTreeSelect = useStableCallback((path: string) => {
    tabs.openTab(path)
  })
  const handleTreeContextMenu = useStableCallback(tree.handleContextMenu)
  const handleTreeCreateNew = useStableCallback(tree.startCreate)
  const handleTreeMove = useStableCallback((sourcePath: string, targetDirPath: string) => {
    if (isScratchPath(sourcePath, scratchDir)) void moveScratch(sourcePath, targetDirPath)
    else void tree.handleMove(sourcePath, targetDirPath)
  })
  const handleTreeRowClick = useStableCallback(tree.handleRowClick)
  const handleTreeRunPython = useStableCallback((node: FileNode) => runPythonFile(node.path))
  const handleTreePreview = useStableCallback(previewMarkdown)
  const handleRemoveRecent = useStableCallback(handleRemoveRecentExternalFile)
  const handleTabClose = useStableCallback(tabs.closeTab)
  const handleTabCloseOthers = useStableCallback(tabs.closeOtherTabs)
  const handleTabCloseAll = useStableCallback(tabs.closeAllTabs)
  const handleTabTogglePin = useStableCallback(tabs.togglePin)
  const handleTabDetach = useStableCallback(tabs.detachTab)
  const handleTabReturn = useStableCallback(tabs.returnTab)
  const handleSaveScratchAs = useStableCallback(async (path: string) => {
    if (await tabs.saveScratchAs(path)) recentExternalFiles.remove(path)
  })
  const isScratchTab = useStableCallback((path: string) => isScratchPath(path, scratchDir))
  const handleTabReorder = useStableCallback(tabs.reorderTab)
  // Replace-in-files must not touch a file whose tab still holds unsaved
  // edits: that tab's next autosave would write the pre-replacement buffer
  // straight back over it.
  const unsavedTabPaths = useMemo(
    () => tabs.tabs.filter((t) => !t.isSaved).map((t) => t.path),
    [tabs.tabs]
  )
  // Plain .map in the JSX would hand Sidebar a fresh array every render.
  const recentExternalPaths = useMemo(
    () => recentExternalFiles.entries.map((e) => e.path),
    [recentExternalFiles.entries]
  )
  const recentExternalFolderPaths = useMemo(
    () => new Set(outsideFolderPaths),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outsideFoldersKey]
  )

  // The active file's actions: floated over the editor's top-right corner,
  // or - with breadcrumbs on - at the right end of their strip, where they no
  // longer sit on top of the code.
  const breadcrumbsShown = settings.breadcrumbsEnabled && hasFileActions && !!tabs.selectedPath
  const fileActions = (compact: boolean): React.ReactNode =>
    hasFileActions && (
      <FileActions
        compact={compact}
        selectedPath={tabs.selectedPath}
        isFileInWorkspace={
          !!tabs.selectedPath &&
          isUnderAnyRoot(
            tabs.selectedPath,
            tree.rootNodes.map((r) => r.path)
          )
        }
        showPreview={tabs.showMarkdownPreview}
        isPreviewable={isPreviewablePath(tabs.selectedPath)}
        canFold={isMarkdownPath(tabs.selectedPath) && !tabs.showMarkdownPreview}
        foldedAll={foldedAll}
        canDictate={canDictate}
        isProse={settings.readAloudEnabled && isProsePath(tabs.selectedPath)}
        workTogetherEnabled={
          settings.extensions.workTogether.enabled && !isImagePath(tabs.selectedPath)
        }
        workTogetherSharing={!!tabs.selectedPath && workTogether.isSharing(tabs.selectedPath)}
        workTogetherParticipantCount={
          (tabs.selectedPath && workTogether.sessions[tabs.selectedPath]?.participants.length) || 0
        }
        spellcheckOn={settings.spellcheckEnabled && settings.spellLanguages.length > 0}
        spellIssueCount={spell.issues.length}
        onNextSpellingIssue={() => spell.revealNextIssue(editorInstanceRef.current)}
        httpEnvironmentNames={httpEnv?.names ?? []}
        httpEnvironment={httpEnvironmentName}
        onSelectHttpEnvironment={selectHttpEnvironment}
        voice={voice}
        readAloud={readAloud}
        onRevealActiveFile={revealActiveFile}
        onMoveToProject={
          canMoveScratch && !scratchStripPath && isScratchPath(tabs.selectedPath, scratchDir)
            ? () => setMoveScratchPath(tabs.selectedPath)
            : undefined
        }
        onRunPython={() => tabs.selectedPath && runPythonFile(tabs.selectedPath)}
        onRunHttp={() => runHttpRequest()}
        onFormatDocument={formatActiveDocument}
        onToggleFold={toggleFold}
        onTogglePreview={() => tabs.activeTabPath && tabs.togglePreview(tabs.activeTabPath)}
        onToggleDictation={toggleDictation}
        onStartReadAloud={startReadAloud}
        onOpenShare={() => setShowShareDialog(true)}
      />
    )

  // Docked under the editor only means something with a sidebar beside it;
  // without one it is just the bottom.
  const terminalUnderEditor = terminal.dock === 'editor' && settings.sidebarVisible && !isLeanWindow
  const editorGridColumn = settings.sidebarPosition === 'left' ? 2 : 1

  return (
    <div
      className="flex h-screen bg-fleet-bg text-fleet-text flex-col relative overflow-hidden"
      onDragOver={handleWindowDragOver}
      onDrop={handleWindowDrop}
    >
      <AppHeader
        lean={isLeanWindow}
        sidebarVisible={settings.sidebarVisible}
        sidebarPosition={settings.sidebarPosition}
        terminalShown={terminal.showTerminal}
        onToggleSidebar={toggleSidebar}
        onOpenGlobalSearch={() => openGlobalSearch()}
        onToggleTerminal={toggleTerminal}
        onOpenSettings={() => setShowSettings(true)}
        tabBar={
          <TabBar
            tabs={tabs.tabs}
            activeTabPath={tabs.activeTabPath}
            setActiveTabPath={tabs.setActiveTabPath}
            closeTab={handleTabClose}
            closeOtherTabs={handleTabCloseOthers}
            closeAllTabs={handleTabCloseAll}
            togglePin={handleTabTogglePin}
            detachTab={isLeanWindow ? handleTabReturn : handleTabDetach}
            isPrimaryWindow={!isLeanWindow}
            showHistory={setHistoryPath}
            rootPaths={tree.rootNodes.map((r) => r.path)}
            reorderTab={handleTabReorder}
            isPathShared={workTogether.isSharing}
            isScratch={isScratchTab}
            saveScratchAs={handleSaveScratchAs}
            renameScratch={setScratchRenamePath}
            moveScratch={canMoveScratch ? setMoveScratchPath : undefined}
          />
        }
      />

      {/* The terminal panel docks to the bottom, left or right of everything
          under the header; this wrapper is what flips between column and row.
          Docked under the editor only, it turns into a grid instead and the
          editor/sidebar row below dissolves into it (display: contents), so
          the sidebar can span both rows. The panel never changes parent
          either way - moving it would remount every xterm and lose the
          scrollback. */}
      <div
        className={clsx(
          'flex-1 min-h-0 min-w-0 overflow-hidden',
          terminalUnderEditor
            ? 'grid'
            : clsx('flex', isBottomDock(terminal.dock) ? 'flex-col' : 'flex-row')
        )}
        style={
          terminalUnderEditor
            ? {
                gridTemplateColumns:
                  settings.sidebarPosition === 'left'
                    ? 'auto minmax(0, 1fr)'
                    : 'minmax(0, 1fr) auto',
                gridTemplateRows: 'minmax(0, 1fr) auto'
              }
            : undefined
        }
      >
        <div
          className={
            terminalUnderEditor
              ? 'contents'
              : 'flex flex-1 min-h-0 min-w-0 overflow-hidden relative'
          }
        >
          <div
            className={clsx(
              'flex-1 flex flex-col min-w-0 min-h-0 relative',
              settings.sidebarPosition === 'left' && 'order-2'
            )}
            style={terminalUnderEditor ? { gridColumn: editorGridColumn, gridRow: 1 } : undefined}
          >
            {tabs.externalChangeAvailable && (
              <div className="flex items-center justify-between gap-2 bg-yellow-900/90 text-yellow-100 text-xs px-3 py-1.5 shrink-0">
                <span>This file changed on disk.</span>
                <div className="flex items-center gap-3">
                  <button className="underline hover:text-white" onClick={tabs.reloadFromDisk}>
                    Reload
                  </button>
                  <button
                    className="underline hover:text-white"
                    onClick={() =>
                      tabs.activeTabPath &&
                      tabs.updateTab(tabs.activeTabPath, { externalChangeAvailable: false })
                    }
                  >
                    Ignore
                  </button>
                </div>
              </div>
            )}

            {/* A save that failed (autosave included): says so and why, rather
              than leaving only the dirty dot behind. Same fixed colour pair as
              the banner above - both halves are fixed, so it reads in every
              theme. */}
            {tabs.saveError && !tabs.isSaved && (
              <div
                role="alert"
                data-testid="save-error"
                className="flex items-center justify-between gap-2 bg-red-900/90 text-red-100 text-xs px-3 py-1.5 shrink-0"
              >
                <span className="truncate">Could not save this file: {tabs.saveError}</span>
                <button className="underline hover:text-white shrink-0" onClick={tabs.retrySave}>
                  Retry
                </button>
              </div>
            )}

            {breadcrumbsShown && tabs.selectedPath && (
              <Breadcrumbs
                actions={fileActions(true)}
                editor={
                  tabs.showMarkdownPreview || isImagePath(tabs.selectedPath) ? null : mountedEditor
                }
                path={tabs.selectedPath}
                rootPaths={tree.rootNodes.map((r) => r.path)}
                onRevealPath={revealPathInTree}
              />
            )}

            {scratchStripPath && (
              <ScratchNamer
                key={scratchStripPath}
                variant="strip"
                fileName={basename(scratchStripPath)}
                inputRef={scratchNameRef}
                keyHint={tabs.fileContent === ''}
                onRename={(name, focus) => renameScratch(scratchStripPath, name, focus)}
                onCancel={() => setFocusRequest({ path: scratchStripPath })}
                onMoveToProject={
                  canMoveScratch ? () => setMoveScratchPath(scratchStripPath) : undefined
                }
                onClose={() => {
                  setClosedStrips((prev) => [...prev, scratchStripPath])
                  setFocusRequest({ path: scratchStripPath })
                }}
              />
            )}

            <div className="flex-1 overflow-hidden flex">
              <div className="flex-1 min-w-0 overflow-hidden relative">
                {/* The active file's actions float over the editor's top-right
                  corner, Obsidian-style, rather than living in the title bar.
                  Anchored to the editor itself, not to the column around it:
                  the response pane is docked in that column too, and an
                  overlay spanning the whole width sat on top of the pane's
                  header - including the button that closes it. */}
                {hasFileActions && !breadcrumbsShown && (
                  <div className="absolute right-2 top-1 z-20">{fileActions(false)}</div>
                )}
                {activeExt ? (
                  activeExt.id === 'google-tasks' ? (
                    <GoogleTasksTab settings={settings} updateSetting={updateSetting} />
                  ) : activeExt.id === 'ports' ? (
                    <PortsTab />
                  ) : activeExt.id === 'http-client' ? (
                    <HttpClientTab
                      settings={settings}
                      updateSetting={updateSetting}
                      exchange={activeExchange}
                      onSend={(spec) => tabs.selectedPath && http.send(tabs.selectedPath, spec)}
                      onCancel={() => tabs.selectedPath && http.cancel(tabs.selectedPath)}
                      onSaveToFile={startHttpSave}
                      rootNodes={tree.rootNodes}
                      onOpenRequest={(filePath, line) => tabs.openTab(filePath, line)}
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center text-gray-500 text-sm">
                      Unknown extension: {activeExt.id}
                    </div>
                  )
                ) : tabs.selectedPath ? (
                  isImagePath(tabs.selectedPath) ? (
                    // Keyed by path: switching between two image tabs must
                    // not carry one image's zoom over to the next.
                    <ImageViewer
                      key={tabs.selectedPath}
                      path={tabs.selectedPath}
                      revision={tabs.activeTabRevision}
                    />
                  ) : tabs.showMarkdownPreview && isSvgPath(tabs.selectedPath) ? (
                    // Through <img>: an SVG drawn as an image runs no script
                    // and fetches nothing, whatever the file contains.
                    <ZoomableImage
                      key={tabs.selectedPath}
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(tabs.fileContent)}`}
                      alt={tabs.selectedPath}
                      checkerboard
                    />
                  ) : tabs.showMarkdownPreview && isPlantUmlPath(tabs.selectedPath) ? (
                    <PlantUmlPreview
                      key={tabs.selectedPath}
                      content={tabs.fileContent}
                      documentPath={tabs.selectedPath}
                      dark={resolvedTheme === 'dark' || resolvedTheme === 'monokai'}
                    />
                  ) : tabs.showMarkdownPreview && isMarkdownPath(tabs.selectedPath) ? (
                    <MarkdownPreview content={tabs.fileContent} documentPath={tabs.selectedPath} />
                  ) : tabs.showMarkdownPreview && isHtmlPath(tabs.selectedPath) ? (
                    <HtmlPreview content={tabs.fileContent} />
                  ) : (
                    <Editor
                      height="100%"
                      path={modelPath(tabs.selectedPath)}
                      language={getLanguage(tabs.selectedPath)}
                      theme={monacoTheme}
                      // Uncontrolled: the model owns the text and only tab-state
                      // bookkeeping flows through React on each keystroke - a
                      // `value` prop makes the library diff the entire file
                      // against the model on every render. Programmatic content
                      // changes go through useTabs' applyContentToModel.
                      defaultValue={tabs.fileContent}
                      // Unmounting (preview toggle, extension tab, last tab
                      // closed) must not dispose the current model - closing a
                      // tab does that explicitly in useTabs. Without this, every
                      // trip to Preview and back silently wiped the undo stack.
                      keepCurrentModel
                      onChange={tabs.handleEditorChange}
                      onMount={handleEditorMount}
                      options={editorOptions}
                    />
                  )
                ) : (
                  <div className="flex-1 h-full flex items-center justify-center text-gray-500 flex-col gap-4">
                    <span className="text-4xl text-gray-700">AuraPad</span>
                    <span>Double-Shift to search files</span>
                  </div>
                )}
              </div>

              {activeExchange && tabs.selectedPath && !activeExt && (
                <HttpResponsePane
                  exchange={activeExchange}
                  width={httpPaneWidth.width}
                  onStartResize={httpPaneWidth.startResizing}
                  onCancel={() => tabs.selectedPath && http.cancel(tabs.selectedPath)}
                  onClose={() => tabs.selectedPath && http.close(tabs.selectedPath)}
                />
              )}
            </div>
          </div>

          {settings.sidebarVisible && !isLeanWindow && (
            <div
              data-sidebar-pane
              className={clsx(
                'relative bg-fleet-sidebar flex flex-col shrink-0 border-fleet-border',
                settings.sidebarPosition === 'left' ? 'order-1 border-r' : 'border-l'
              )}
              style={{
                width: `${sidebarWidth.width}px`,
                fontSize: density.uiFontSize,
                ...(terminalUnderEditor && {
                  gridColumn: settings.sidebarPosition === 'left' ? 1 : 2,
                  gridRow: '1 / span 2'
                })
              }}
            >
              <div
                className={clsx(
                  'absolute top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-blue-500/50 transition-colors z-10',
                  settings.sidebarPosition === 'left'
                    ? 'right-0 translate-x-1/2'
                    : 'left-0 -translate-x-1/2'
                )}
                onMouseDown={(e) => {
                  e.preventDefault()
                  sidebarWidth.startResizing()
                }}
              />
              <Sidebar
                monacoTheme={monacoTheme}
                rowPadding={density.treeRowPadding}
                sidebarView={sidebarView}
                setSidebarView={setSidebarView}
                rootNodes={tree.rootNodes}
                onAddFolder={tree.handleAddFolder}
                extensions={enabledExtensions}
                activeExtensionId={activeExt?.id ?? null}
                onOpenExtension={(id) => tabs.openTab(makeExtensionPath(id))}
                recentExternalFiles={recentExternalPaths}
                outsideFolders={tree.outsideNodes}
                recentExternalFolderPaths={recentExternalFolderPaths}
                onRemoveRecentExternalFile={handleRemoveRecent}
                selectedPath={tabs.selectedPath}
                selectedPaths={tree.selectedPathSet}
                revealRequest={tree.revealRequest}
                onSelect={handleTreeSelect}
                onContextMenu={handleTreeContextMenu}
                onCreateNew={handleTreeCreateNew}
                onMove={handleTreeMove}
                onRowClick={handleTreeRowClick}
                onRunPython={handleTreeRunPython}
                onPreviewMarkdown={handleTreePreview}
                git={git}
                gitPanelRoot={gitPanelRoot}
                onSelectGitRoot={setGitPanelRoot}
                onOpenGit={openGitPanel}
                isPathShared={workTogether.isSharing}
                onOpenShare={openShareDialogFor}
              />
            </div>
          )}
        </div>

        {/* Below everything, the full width of the window (unless docked
          under the editor): the sidebar stops where the terminal starts rather than the terminal living inside the
          editor column, which left it a narrow sliver on a narrow window. In
          the layout rather than floating over the editor, so the editor gets
          the height that's left - a long file scrolls to its last line
          instead of ending underneath the panel. */}
        {terminal.showTerminal && terminal.terminals.length > 0 && !isLeanWindow && (
          <TerminalPanel
            terminal={terminal}
            fontSize={density.terminalFontSize}
            onOpenNew={openDefaultTerminal}
            sidebarSide={settings.sidebarPosition}
            layoutStyle={
              terminalUnderEditor ? { gridColumn: editorGridColumn, gridRow: 2 } : undefined
            }
          />
        )}
      </div>

      {showSearch && (
        <GlobalSearch
          onClose={() => setShowSearch(false)}
          initialQuery={searchInitialQuery}
          initialShowReplace={searchStartsInReplace}
          unsavedPaths={unsavedTabPaths}
          onQueryChange={(q) => {
            lastSearchQueryRef.current = q
          }}
          onSelect={(path, line, highlight) => {
            // Picking a result is a "go there" action: dismiss the overlay so
            // the editor (with the match selected) is immediately usable.
            setShowSearch(false)
            tabs.openTab(path, line, highlight)
          }}
        />
      )}

      {appUpdate.notification && (
        <UpdateToast
          notification={appUpdate.notification}
          installing={appUpdate.installing}
          progress={appUpdate.progress}
          onApply={appUpdate.apply}
          onDismiss={appUpdate.dismiss}
        />
      )}

      {showFileSearch && (
        <FileSearch
          key={fileSearchSeed}
          onClose={() => setShowFileSearch(false)}
          initialQuery={fileSearchInitialQuery}
          activePath={hasFileActions ? tabs.selectedPath : null}
          activeContent={tabs.fileContent}
          onQueryChange={(q) => {
            fileSearchQueryRef.current = q
          }}
          onSelect={(path, type, line) => {
            if (type === 'directory') tree.setRevealPath(path)
            else tabs.openTab(path, line)
            setShowFileSearch(false)
          }}
          onOpenFolder={(path) => {
            setShowFileSearch(false)
            void tree.openOutsideFolder(path).then((entries) => {
              if (entries) recentExternalFiles.replace(entries)
            })
          }}
          rootNodes={tree.rootNodes}
        />
      )}

      {showCommandPalette && (
        <CommandPalette commands={paletteCommands()} onClose={() => setShowCommandPalette(false)} />
      )}

      {httpSaveSpec && (
        <HttpSaveRequestModal
          rootNodes={tree.rootNodes}
          defaultName={defaultRequestName(httpSaveSpec)}
          onSave={confirmHttpSave}
          onCancel={() => setHttpSaveSpec(null)}
        />
      )}

      {historyPath && (
        <LocalHistoryModal
          filePath={historyPath}
          currentContent={tabs.tabs.find((t) => t.path === historyPath)?.content ?? ''}
          monacoTheme={monacoTheme}
          // Restored into the tab, not onto disk: one undoable edit, and the
          // ordinary save path takes it from there.
          onRestore={(content) => tabs.setFileContent(historyPath, content)}
          onClose={() => setHistoryPath(null)}
        />
      )}

      {tree.contextMenu && (
        <TreeContextMenu
          x={tree.contextMenu.x}
          y={tree.contextMenu.y}
          node={tree.contextMenu.node}
          selectedNodes={tree.selectedNodes}
          clipboardCount={tree.clipboardCount}
          rootPaths={tree.rootNodes.map((r) => r.path)}
          onClose={() => tree.setContextMenu(null)}
          onOpenTerminalHere={openTerminalHere}
          onCreateNew={tree.startCreate}
          onRename={tree.startRename}
          onCopy={tree.copySelection}
          onPaste={tree.pasteIntoNode}
          onDelete={tree.deleteSelection}
          onRemoveFolder={tree.handleRemoveFolder}
        />
      )}

      {tree.renameTarget && (
        <NameInputModal
          title={`Rename "${tree.renameTarget.name}"`}
          value={tree.renameValue}
          confirmLabel="Rename"
          inputRef={renameInputRef}
          onChange={tree.setRenameValue}
          onConfirm={tree.confirmRename}
          onCancel={() => tree.setRenameTarget(null)}
        />
      )}

      {scratchRenamePath && (
        <Modal
          title={`Rename "${basename(scratchRenamePath)}"`}
          width="w-[440px]"
          onClose={() => setScratchRenamePath(null)}
        >
          <ScratchNamer
            variant="dialog"
            fileName={basename(scratchRenamePath)}
            onRename={async (name, focus) => {
              const problem = await renameScratch(scratchRenamePath, name, focus)
              if (!problem) setScratchRenamePath(null)
              return problem
            }}
          />
        </Modal>
      )}

      {moveScratchPath && (
        <MoveToProjectModal
          fileName={basename(moveScratchPath)}
          rootNodes={tree.rootNodes}
          onMove={(dir, name) => {
            setMoveScratchPath(null)
            void moveScratch(moveScratchPath, dir, name)
          }}
          onClose={() => setMoveScratchPath(null)}
        />
      )}

      {tree.createTarget && (
        <NameInputModal
          title={`New ${tree.createTarget.type === 'directory' ? 'Folder' : 'File'} in "${tree.createTarget.parentPath.split('/').pop()}"`}
          value={tree.createValue}
          placeholder={tree.createTarget.type === 'directory' ? 'folder-name' : 'file-name.ts'}
          confirmLabel="Create"
          inputRef={createInputRef}
          onChange={tree.setCreateValue}
          onConfirm={tree.confirmCreate}
          onCancel={() => tree.setCreateTarget(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          updateSetting={updateSetting}
          density={density}
          appVersion={appUpdate.appVersion}
          updateNotification={appUpdate.notification}
          updateInstalling={appUpdate.installing}
          updateProgress={appUpdate.progress}
          onUpdateAction={appUpdate.apply}
          onConfigureDictation={() => setShowDictationConfig(true)}
          onConfigureReadAloud={() => setShowReadAloudConfig(true)}
          onConfigureTranslate={() => setShowTranslateConfig(true)}
          onConfigureSpellcheck={() => setShowSpellcheckConfig(true)}
          onConfigureGoogleTasks={() => setShowGoogleTasksConfig(true)}
          onConfigureWorkTogether={() => setShowWorkTogetherConfig(true)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showSpellcheckConfig && (
        <SpellcheckConfigModal
          settings={settings}
          updateSetting={updateSetting}
          density={density}
          onClose={() => setShowSpellcheckConfig(false)}
        />
      )}

      {showGoogleTasksConfig && (
        <GoogleTasksConfigModal
          settings={settings}
          updateSetting={updateSetting}
          density={density}
          onClose={() => setShowGoogleTasksConfig(false)}
        />
      )}

      {showWorkTogetherConfig && (
        <WorkTogetherConfigModal
          settings={settings}
          updateSetting={updateSetting}
          density={density}
          onClose={() => setShowWorkTogetherConfig(false)}
        />
      )}

      {showShareDialog && tabs.selectedPath && (
        <ShareDialog
          fileName={tabs.selectedPath.split('/').pop() ?? tabs.selectedPath}
          session={workTogether.sessions[tabs.selectedPath]}
          onShare={(role, ttlSeconds) =>
            workTogether.share(
              tabs.selectedPath!,
              tabs.fileContent,
              getLanguage(tabs.selectedPath!),
              role,
              ttlSeconds
            )
          }
          onRevokeLink={(linkId) => workTogether.revokeLink(tabs.selectedPath!, linkId)}
          onStop={() => workTogether.stop(tabs.selectedPath!)}
          onClose={() => setShowShareDialog(false)}
        />
      )}

      {translate.popup && mountedEditor && (
        <TranslatePopup
          editor={mountedEditor}
          popup={translate.popup}
          onReplace={() => translateRef.current.replaceSelection(mountedEditor)}
          onClose={() => translateRef.current.closePopup()}
        />
      )}

      <AiModals
        settings={settings}
        updateSetting={updateSetting}
        translate={translate}
        voice={voice}
        readAloud={readAloud}
        showTranslateConfig={showTranslateConfig}
        setShowTranslateConfig={setShowTranslateConfig}
        showDictationConfig={showDictationConfig}
        setShowDictationConfig={setShowDictationConfig}
        showReadAloudConfig={showReadAloudConfig}
        setShowReadAloudConfig={setShowReadAloudConfig}
      />

      <DialogHost />
    </div>
  )
}

export default App
