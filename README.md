# AuraPad

A fast, lightweight text and code editor for macOS, Windows, and Linux. Open a folder, edit
files, commit your changes — AuraPad stays out of your way. No plugins to configure, no
accounts, no telemetry: even voice dictation and read-aloud run entirely on your machine.

![AuraPad](docs/assets/screenshot.png)

## Download & Install

**macOS / Linux** — one command installs (or updates) the latest release and starts it:

```bash
curl -fsSL https://raw.githubusercontent.com/roman-struchev/aura-pad/main/scripts/install.sh | bash
```

**Windows** — download the `-setup.exe` from the
[latest release](https://github.com/roman-struchev/aura-pad/releases/latest).

> **macOS:** a `.dmg` downloaded in a browser shows "AuraPad is damaged" (builds aren't
> notarized yet). Use the command above instead, or run `xattr -cr /Applications/AuraPad.app`.

## Highlights

- **Real editor engine** — Monaco (the editor behind VS Code): syntax highlighting for ~25
  languages, multi-cursor editing, find & replace.
- **Voice dictation** — press `Cmd+D`, speak, and the text lands at the cursor. Powered by
  Whisper running on-device; audio never leaves your machine.
- **Read aloud** — have any document read to you with natural neural voices, with automatic
  language switching and 1×/1.5×/2× speed.
- **Translate in place** — select text and hit `Option+Cmd+T`: Google Translate for best
  quality, or fully offline local models.
- **Git built in** — status badges, diffs, branch switching, stage/commit/push/pull without
  leaving the editor.
- **Run HTTP requests** — press `Cmd+Enter` on a `curl` command anywhere, keep
  `.http`/`.rest` files next to your code, or fill in a request in the HTTP Client tab; the
  response lands beside the editor, and every call is kept in a local history.
- **Work Together** — share a live link to any open tab; others edit or view it in a
  plain browser, no install needed.
- **Find Action** — `Shift+Cmd+A` lists every command with its shortcut; `Cmd+L` /
  `#symbol` in quick open jump to a line or into the open file's structure.
- **Instant startup, small footprint** — opens folders and megabyte-sized files without
  ceremony.

## Features

**Editing**

- Syntax highlighting for ~25 languages (46 file extensions), multi-cursor editing,
  find & replace.
- Pull a tab out into a window of its own — drag it off the strip, or `Shift+Cmd+D` /
  right-click → Move to New Window. That window is just the tab and the editor: no file
  tree, no git panel, no terminal. Drag it out again (or right-click → Move Back to Main
  Window) and it returns to the main window. Either way the window goes when its last
  tab does — sent back or simply closed — rather than staying behind empty.
- New tab with `Cmd+T`, new window with `Cmd+N`: an empty *Untitled* file to jot into
  without picking a folder first. It is autosaved in the app's own folder and comes back
  after a restart; right-click its tab → *Save As…* to move it where it belongs. A strip
  over the text offers a type (Markdown, JSON, YAML, …) and a name at any moment, before
  or after typing; `Cmd+T` again in an empty one goes to the name field. The strip leaves
  once the file has a name, or by its ✕. *Move to Project…* (in the strip, or the tab's
  menu) puts it into any folder of an open project, found by typing part of its path;
  dropping the tab on a folder in the tree does too. *Rename…* in the tab's menu changes
  the name or type later. An *Untitled* one you close empty is deleted; one you named is
  kept, and listed in Recently Opened.
- Select occurrences the IntelliJ IDEA way: `Ctrl+G` adds the next occurrence of the
  selection (or of the word under the caret), `Ctrl+Shift+G` takes the last one back,
  `Ctrl+Cmd+G` selects them all — then type once to edit every one. (`Cmd+D`, VS Code's
  key for this, is dictation here.) On Windows/Linux: `Alt+J`, `Alt+Shift+J`,
  `Ctrl+Alt+Shift+J`.
- Tabs with pinning and drag-to-reorder; reopen the last closed tab with `Cmd+Shift+T`.
  With more tabs than fit, the strip scrolls (wheel included), always keeps the
  active tab in view, and the chevron at its end lists every open tab.
  Tabs can be switched off entirely for a one-file-at-a-time view.
- Autosave a moment after you stop typing. A save that fails (no write permission, a full
  disk) says so above the editor, with the reason and a Retry button.
- **Local history** — because the editor saves for you, it also keeps the way back: right-click
  a tab → *Local History* to see the states the file was in before AuraPad wrote over it,
  diffed against what you have now, and restore any of them (as an undoable edit, so `Cmd+Z`
  takes it back). Versions are stored in the app's own folder, never next to your files, and
  are kept for two weeks.
- Error checking for TypeScript, JavaScript, and Python; uses your project's own ESLint
  setup if it has one.
- One-click Markdown and HTML preview; format JSON/HTML/XML with `Option+Cmd+L`.
- **Images** (PNG, JPEG, GIF, WebP, BMP, ICO, AVIF) open in a tab of their own instead of
  the editor: fitted to the pane (never blown up past 100%), zoomed with the buttons or
  `Cmd`+wheel / pinch, back to Fit or 1:1 in one click, with the pixel size and file size
  shown and a checkerboard behind transparent areas. The tab is read-only and follows the
  file when it changes on disk. Images up to 10 MB are shown; larger ones offer *Open in
  Default App*. SVG stays editable text, and its preview (`Cmd+Shift+P`) draws it as an
  image — scripts inside the file never run.
- **PlantUML** (`.puml`, `.plantuml`, `.pu`, `.iuml`): the preview renders the diagram right
  in the editor, with the PlantUML engine bundled in the app — no Java, no server, nothing
  leaves your machine. It follows the dark or light theme, reads local `!include` files from
  disk, and shows PlantUML's own error (with the line) when the source doesn't parse. The
  standard library (`!include <C4/…>`, AWS, …) is not bundled and is not fetched.
- Opens files that aren't UTF-8 (cp1251, UTF-16, …) and writes them back in their original
  encoding instead of corrupting them.
- Paste an image into a Markdown file (a screenshot, or a file copied in Finder/Explorer)
  and it is written to an `assets/` folder next to the document, with a relative link left
  at the cursor — the note and its images move together. The preview renders them.
- **Sticky scroll** (Settings → Editor, off by default) keeps the function, class or Markdown heading you are inside pinned to
  the top of the editor while its body scrolls past. **Breadcrumbs** (Settings → Editor,
  off by default) show project › folders › file › symbol above the editor; click the path
  to reveal the file in the tree, a symbol to jump to it. While they are on, the file's
  action buttons (Run, Preview, Share…) sit at the right end of that strip instead of
  floating over the code.
- Themes: dark, light, system, Monokai, and Solarized; adjustable UI density, line numbers,
  and sidebar side.

**Voice & language**

- **Dictation** (`Cmd+D`): speak, and the text appears at the cursor. Works fully offline —
  speech recognition (Whisper) runs on your machine.
- **Read aloud**: natural-sounding voices read your document, switching between English and
  Russian automatically. Also fully offline (Piper). Speed toggle 1×/1.5×/2×, `Esc` stops.
- **Translate** (`Option+Cmd+T` or right-click a selection): Google Translate for best
  quality, or local offline models if the text should never leave your machine.
- **Spell checking** (Settings → Voice & Language → Spelling): unknown words are underlined
  in Markdown and text files, with `Cmd+.` on one offering corrections and *Add to
  Dictionary*; the toolbar shows how many are left and walks you to the next. Code spans,
  fenced blocks, URLs and file names are skipped, so it underlines prose and not `useState`.
  English and Russian dictionaries (Hunspell, from `wooorm/dictionaries`, pinned to one
  commit) are downloaded once and used together — a word only counts as wrong when neither
  knows it, which is what a Russian note full of English terms needs.
- Voice and translation models are downloaded once (after you confirm) and cached for
  offline use.

**Files**

- Open several folders side by side in one tree.
- Create, rename, and delete files; drag them between folders to move them. Drop a file in
  from Finder/Explorer to open it.
- Right-click a file (in the tree or on its tab) for **Copy Path**, **Copy Relative Path**
  (relative to the project it is in) and **Open in Default App**; with several rows selected,
  the copy actions give one path per line.
- Copy & paste files and folders (`Cmd+C` / `Cmd+V`), including several at once —
  `Cmd`-click to add a row, `Shift`-click for a range. The clipboard is the system one on
  macOS, so a file copied in Finder pastes into the tree and vice versa.
- Quick open with a double-tap of `Shift`; full-text search across all folders
  (`Shift+Cmd+F`), with match case, whole word, regular expressions and a file filter
  (`*.ts, src/**`). Only one search dialog is ever open: switching between quick open and
  search-in-files carries the typed query across.
- **Go to line and to a symbol** from that same dialog: `:42` jumps to the line, `#name`
  lists what the open file is made of — Markdown headings, or the classes, functions and
  constants of a TypeScript/JavaScript/Python file (no language server involved, so it is
  a best-effort list, not a compiler's). `Cmd+L` and `Cmd+F12` open it straight in those
  modes. Both suffixes also work after a filename — `App.tsx:120`, `git.ts#getBranches` —
  which opens that file at that place.
- **Find Action** (`Shift+Cmd+A`) — one list of everything the app can do, filtered as you
  type: dictation, translation, git panel, terminal, preview, the HTTP client, formatting,
  local history. Only what applies to the file in front of you is offered, and each entry
  shows its shortcut, so it doubles as the way to learn them.
- Replace across files (`Shift+Cmd+R`, or the arrow next to the search field): every match
  previews the line as it will be written, files are unchecked one by one, and one Undo
  puts the whole batch back (every rewritten file also gets a local-history version, which
  outlives the session). Files with unsaved edits in a tab are skipped and say so —
  their next autosave would write the old text straight back.
- Stays in sync with changes made outside the app — and warns instead of losing your
  unsaved edits. That includes open tabs on files from outside the workspaces.
- Files opened from outside the workspaces (Finder, "Open With…") stay in a "Recently
  Opened" list in the sidebar.
- **Folders outside the workspaces** — say `~/.claude` — can be kept at hand too: type
  `~/` or `/` in quick open to browse any folder, `Enter` steps into one, and `Cmd+Enter`
  (or the row's **Open in Sidebar** button) lists it under "Recently Opened (Outside)". There
  it expands like a project folder — open, edit, create, rename, delete, live updates from
  disk — but it is not a project: search, quick open's file list and git leave it alone.
  It stays listed across restarts like the files there (dropped after a week unused; opening
  a file in it counts as use), `×` removes it and closes its tabs, and adding the same
  folder with Add Folder turns it into a workspace. Your home folder itself and `/` are
  too large to open this way.
- Respects `.gitignore`. Text files up to 10 MB open in the editor; full-text search scans
  every text file up to 2 MB, whatever its extension (binaries are skipped). The result
  list stops at 500 matches (50 per file) and says so when it does; the match counts —
  and what Replace All changes — still cover every match in the listed files.

**Git**

- See changed files at a glance, view diffs, stage, commit (or amend), push, and pull —
  right in the editor (`Cmd+K`).
- **Change markers** beside the line numbers for every line that differs from the last
  commit — green for added, blue for changed, a red wedge where lines were removed —
  updated as you type, before anything is saved. Click one to see what the commit had
  there and **Revert** that piece alone (an ordinary edit, so `Cmd+Z` brings yours back).
- **Inline blame**: the cursor line's author, age and commit message, shown faintly at
  its end — off by default, switched on in Settings → Editor (where the markers can be
  turned off too).
- Switch branches and browse the commit history without leaving the panel.
- Works with several repos open at once; can be turned off entirely in Settings.

**Terminal**

- A real terminal inside the app: multiple tabs, opens at any folder from the file tree.
  The panel is a drawer across the bottom of the window — full width, under the sidebar
  too — and drag its top edge to resize; the editor keeps the height that's left.
- Dock it where you like: the buttons in the panel's tab strip pin it to the left, the
  bottom, the right, or the bottom of the editor only — there the sidebar keeps its full
  height beside the panel instead of stopping above it. Or drag the empty part of the strip
  to the left/right fifth of the window (anywhere else keeps whichever bottom it was in).
  The choice is remembered.
- URLs in the output are clickable and open in your browser.
- `Cmd+K` with the cursor in the terminal clears its scrollback (the same key toggles the
  Git panel everywhere else); the shell keeps running and a half-typed command survives.
- `Cmd+F` with the cursor in the terminal opens a find box for its scrollback — Enter/Shift+Enter
  step through matches, Escape closes it and hands focus back to the shell.

**HTTP requests**

- Run a `curl` command straight from any file — a **▶ Run** button appears above it (in a
  `.md`, a `.sh`, a scratch note, anywhere), or press `Cmd+Enter` with the cursor inside it.
  Multi-line commands pasted from a terminal or browser devtools work as they are. The
  button only shows up where the command can actually run: a `curl … | bash` from a README
  needs a shell, and this client never uses one.
- `.http` / `.rest` request files (the JetBrains HTTP Client / VS Code REST Client format):
  requests separated by `###`, `@variables` with `{{placeholders}}`, and a **▶ Run** button
  above every request. They're plain text, so they live in git next to the code.
- **Environments** — the same request file against dev, stage or prod. Put a
  `http-client.env.json` next to the requests (or at the project root) with a block of
  variables per environment, and pick one from the selector next to ▶ Run; a
  `http-client.private.env.json` beside it holds the tokens and stays out of git (add it to
  your `.gitignore`). Same format as JetBrains' HTTP Client. The selected environment's
  values win over the file's own `@variables`, which is what lets one file point at three
  hosts; the private file's values win over the committed ones.
- An **HTTP Client tab** for one-off requests (sidebar → Extensions): pick the method,
  type the URL, add headers and a body, hit Send. Paste a `curl` command into the URL
  field — or use the clipboard button — and the whole form fills itself in: the line
  breaks, the padding and the stray trailing backslash a terminal adds when you copy a
  wrapped command are all ignored. The tab has **environments** of its own (the gear beside
  the picker): named sets of constants — hosts, tokens, ids — that fill in `{{placeholders}}`
  in the URL, the headers and the body, so one form serves dev, stage and prod. A
  placeholder with nothing behind it stops the send and says which one it was, rather than
  quietly requesting a URL with a hole in it. (These live in the app's settings; for a
  secret that shouldn't, keep the request in a `.http` file with a private env file beside
  it.) It hands one back too — or **save the request into a `.http` file**
  (the page-plus icon): name it, pick one of the request files already in the project or a
  folder to make a new one in — `api/orders.http` makes the `api/` folder too — and it is
  appended there as a `###` block and opened, so an experiment turns into something that
  lives in the repository, filed where the rest of that service's calls are.
- The response opens beside the editor (or below the form): status, time and size, the body
  (JSON and XML pretty-printed, images shown as images), every response header, the request
  as it was actually sent, and one click to copy any of it — or to copy the request back out
  as a `curl` command. Beside the editor it is headed by the request line, since nothing
  else on screen says which request answered; in the tab the form above says it already.
- **The requests panel** in that tab (the panel icon in its options row, hidden until you
  ask for it — the choice sticks) holds two lists:
  - **Saved** — every `###` block of every `.http`/`.rest` file in the open folders, with a
    search box. Click one to put the whole request back in the form, ▶ to run it there and
    then, or ↗ to open the file it lives in at that block. A `{{placeholder}}` the file
    leaves to an environment stays a placeholder, so a request saved against staging runs
    against dev by picking dev.
  - **History** of the last 50 requests, whichever way they were sent. Click one to load the
    whole request — method, URL, headers, body, redirect and TLS options — back into the
    form and re-run it. It is stored locally in the app's data directory and keeps the
    headers you sent (so re-running works) — clear it from the panel when that matters.
- Requests are parsed, never handed to a shell, so opening someone else's `.http`/`.rest`
  file and pressing Run can't execute anything but an HTTP request.
- No ambient state: the client sends exactly what the request says. It keeps no cookie jar
  and reuses no browser session, so a session-cookie API needs its `Cookie` header written
  out (`-b`, or a `Cookie:` line).

**Ports**

- A **Ports tab** (sidebar → Extensions) for the "address already in use" minute: every TCP
  port this machine is listening on, with the process, its pid and the user. Type a port
  (or part of a process name) to filter, then stop it — one click, `SIGTERM`, with
  `SIGKILL` as a separate button for one that ignores it. Click the Port, Process, PID or
  User header to sort by it (again to reverse); it starts ordered by port. The list keeps
  itself current while the tab is open (and the moment you come back to the app), except
  while the pointer is over it — rows are kept sorted, and one appearing must not move the
  row you were about to click. No confirmation in the way: the
  two buttons are the safety, and the row says afterwards what was sent to what. It only
  ever signals a process that is currently listening: the list is the allowlist.

**Work Together**

- Share any open tab as a live link — others edit or read it in a regular browser, no
  install needed, with read-only/read-write and an expiry you set.
- Off by default; the backend URL is pre-filled with a hosted instance, or point it at
  your own. Self-hostable backend:
  [`server/`](docs/server.md) in this repo. The contract a backend
  must implement is in [docs/edit-together/specification.md](docs/edit-together/specification.md).

**Google Tasks**

- Your Google task lists in a tab: add, complete, reorder, and edit tasks alongside your
  files. Connect in one click with your Google account.
- Several Google accounts side by side; move a task (with its subtasks) to another
  account in two clicks — the arrows icon on hover, or right-click the task.

**Updates**

- The app checks for new releases in the background. On Windows (and Linux AppImage) it
  downloads and installs them itself; on macOS it re-runs the install script above, since
  these builds aren't signed — the toast follows the download percentage while it does.

The full list of keyboard shortcuts is available in the app under Settings → Shortcuts.

## Development

The repo holds two components: the Electron app in `desktop/` and the Work Together
backend in `server/` (see [docs/server.md](docs/server.md)). All docs are in `docs/`.
`make test` runs the checks of both.

Install deps and run the app in dev mode:

```bash
cd desktop
npm install
npm run dev
```

Checks (from `desktop/`):

```bash
npm run smoke      # launches the app against a throwaway profile and drives it
npm run typecheck
npm run lint
npm run format
```

`npm run smoke` is the test suite — a few hundred checks over the baseline behavior
(opening and editing files, tabs, tree operations, encodings, search, previews,
terminal, settings, git, HTTP requests, ports) in a few minutes. What it can't reach (native menu
accelerators, native dialogs, OAuth, the updater) is a manual checklist in
[docs/TEST_CASES.md](docs/TEST_CASES.md).

Build for your platform:

```bash
npm run build:mac    # or build:win / build:linux
```

Release a new version (bumps the minor version, tags, and pushes — CI builds and publishes):

```bash
npm run release
```
