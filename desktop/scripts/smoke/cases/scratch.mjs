import fs from 'fs'
import path from 'path'

// A26 - File > New Tab (Cmd+T) and New Window (Cmd+N): an Untitled-N.txt
// scratch file in the app's own folder, saved like any file, deleted when it
// is closed empty, and moved out by Save As…. An empty one shows a strip to
// name it or pick its type.
//
// The menu items are clicked from main (the accelerators themselves can't be
// sent over CDP - see docs/TEST_CASES.md Part B), which runs the exact
// handler the key does.
export default {
  id: 'A26',
  title: 'New tab, new window (scratch files)',
  async run({ cdp, ui, ws, fixture, check, skip, connectMain, waitFor, sleep }) {
    const main = await connectMain()
    if (!main) {
      skip('File > New Tab opens a scratch file', 'no --inspect target')
      return
    }
    const scratchDir = path.join(fixture.profile, 'scratches')
    const clickMenu = (label) =>
      main.evaluate(`(() => {
        const file = require('electron').Menu.getApplicationMenu().items.find((i) => i.label === 'File')
        const item = file && file.submenu.items.find((i) => i.label === ${JSON.stringify(label)})
        if (!item) return false
        item.click()
        return true
      })()`)
    const activePath = () => cdp.evaluate('window.api.getOpenTabs().then((s) => s.activeTabPath)')
    const isUntitled = (p, n) =>
      typeof p === 'string' &&
      path.dirname(p) === scratchDir &&
      path.basename(p) === `Untitled-${n}.txt`

    // --- New Tab -----------------------------------------------------------
    check('File has a New Tab item', await clickMenu('New Tab'))
    const first = path.join(scratchDir, 'Untitled-1.txt')
    check(
      'it opens Untitled-1.txt as the active tab',
      await waitFor(
        `window.api.getOpenTabs().then((s) => s.activeTabPath === ${JSON.stringify(first)})`,
        { timeoutMs: 8000 }
      ),
      String(await activePath())
    )
    check(
      'the file exists, empty, in the app folder',
      fs.existsSync(first) && fs.statSync(first).size === 0
    )

    await ui.typeInEditor('scratch-note ')
    check(
      'typing into it autosaves like any file',
      await waitFor(
        `window.api.readFile(${JSON.stringify(first)}).then((r) => (r.content || '').includes('scratch-note'))`,
        { timeoutMs: 10_000 }
      )
    )
    await sleep(600)
    const recent = await cdp.evaluate('window.api.getRecentExternalFiles()')
    check(
      'it stays out of Recently Opened',
      Array.isArray(recent) && !recent.some((e) => e.path.startsWith(scratchDir)),
      JSON.stringify(recent?.map((e) => e.path))
    )

    // A second one gets the next free number; closed empty, it is deleted -
    // and Reopen Closed Tab has nothing to bring back.
    await clickMenu('New Tab')
    const second = path.join(scratchDir, 'Untitled-2.txt')
    check(
      'a second New Tab is Untitled-2.txt',
      await waitFor(
        `window.api.getOpenTabs().then((s) => s.activeTabPath === ${JSON.stringify(second)})`,
        { timeoutMs: 8000 }
      ),
      String(await activePath())
    )
    await ui.closeTab('Untitled-2.txt')
    check(
      'closing it empty deletes the file',
      await waitFor(
        `window.api.getOpenTabs().then((s) => !s.paths.includes(${JSON.stringify(second)}))`,
        {
          timeoutMs: 5000
        }
      ).then(async (closed) => {
        for (let i = 0; i < 20 && fs.existsSync(second); i++) await sleep(100)
        return closed && !fs.existsSync(second)
      })
    )
    check('the one with text in it is kept', fs.existsSync(first))

    // Scrolled into view first: by now earlier cases have filled the strip,
    // and a tab parked past its edge would take the right-click elsewhere.
    const openContextMenu = async (tabPath) => {
      await cdp.evaluate(`(() => {
        document.querySelector(${JSON.stringify(`[data-tab-path="${tabPath}"]`)})
          ?.scrollIntoView({ inline: 'nearest' })
        return true
      })()`)
      await sleep(150)
      const rect = await ui.rectOf(`[data-tab-path="${tabPath}"]`)
      await ui.clickAt(rect.x + 20, rect.cy, { button: 'right' })
      await sleep(200)
    }

    // --- The name/type strip -------------------------------------------------
    const stripShown = `!!document.querySelector('[data-testid="scratch-strip"]')`
    const nameField = `document.querySelector('[data-testid="scratch-strip"] input')`
    const inEditor = `!!document.activeElement?.closest('.monaco-editor')`
    const isActive = (p) =>
      waitFor(`window.api.getOpenTabs().then((s) => s.activeTabPath === ${JSON.stringify(p)})`, {
        timeoutMs: 8000
      })
    const pickType = (ext) => ui.click(`[data-scratch-type="${ext}"]`)
    const scratch = (name) => path.join(scratchDir, name)

    check('an Untitled with text in it still has the strip', await cdp.evaluate(stripShown))
    await cdp.evaluate(`(document.activeElement?.blur(), true)`)
    await clickMenu('New Tab')
    await isActive(second)
    check('an empty scratch shows the strip', await waitFor(stripShown, { timeoutMs: 5000 }))
    check(
      'with the cursor in the text, wherever focus was before',
      await waitFor(inEditor, { timeoutMs: 5000 })
    )
    await pickType('json')
    check('picking JSON makes it Untitled-2.json', await isActive(scratch('Untitled-2.json')))
    check(
      'on disk too, with no .txt left',
      fs.existsSync(scratch('Untitled-2.json')) && !fs.existsSync(second)
    )
    check('the cursor is back in the text', await waitFor(inEditor, { timeoutMs: 5000 }))
    const tabCount = (await ui.openTabs()).paths.length
    await clickMenu('New Tab')
    check(
      'New Tab again goes to the name field',
      await waitFor(`document.activeElement === ${nameField}`, { timeoutMs: 5000 })
    )
    await sleep(700)
    check('and adds no second empty tab', (await ui.openTabs()).paths.length === tabCount)

    // Refused names say why and change nothing.
    const typeName = async (name) => {
      await cdp.evaluate(`(${nameField}.focus(), ${nameField}.select(), true)`)
      await cdp.send('Input.insertText', { text: name })
      await ui.key('Enter', 'Enter', 13)
    }
    await typeName('Untitled-1.txt')
    check(
      'a taken name is refused in the strip',
      await waitFor(`!!document.querySelector('[data-testid="scratch-strip"] [role="alert"]')`, {
        timeoutMs: 5000
      })
    )
    check(
      'the file it would have replaced is untouched',
      fs.readFileSync(first, 'utf-8').includes('scratch-note')
    )
    await ui.key('Escape', 'Escape', 27)
    check('Escape goes back to the text', await waitFor(inEditor, { timeoutMs: 5000 }))

    // Typing first and choosing after: the strip stays, and picking a type
    // leaves the text and the cursor where they were.
    await cdp.send('Input.insertText', { text: 'ab' })
    await ui.key('ArrowLeft', 'ArrowLeft', 37)
    await sleep(200)
    check('typing does not take the strip away', await cdp.evaluate(stripShown))
    await pickType('md')
    const secondMd = scratch('Untitled-2.md')
    check('a type can be picked after typing', await isActive(secondMd))
    await waitFor(inEditor, { timeoutMs: 5000 })
    await cdp.send('Input.insertText', { text: '-' })
    check(
      'the text is kept and the cursor is where it was',
      await waitFor(
        `window.api.readFile(${JSON.stringify(secondMd)}).then((r) => r.content === 'a-b')`,
        { timeoutMs: 10_000 }
      ),
      fs.existsSync(secondMd) ? fs.readFileSync(secondMd, 'utf-8') : 'no file'
    )

    // Named: the extension comes from the current type, and the strip is done.
    await typeName('smoke named')
    const namedMd = scratch('smoke named.md')
    check('a name without an extension keeps the type', await isActive(namedMd))
    check('naming the file ends the strip', await waitFor(`!(${stripShown})`))
    check(
      'nothing is left under the old names',
      !fs.readdirSync(scratchDir).some((n) => n.startsWith('Untitled-2'))
    )
    const listed = await waitFor(
      `window.api.getRecentExternalFiles().then((l) => {
        const names = l.map((e) => e.path.split('/').pop())
        return names.includes('smoke named.md') && !names.some((n) => n.startsWith('Untitled'))
      })`,
      { timeoutMs: 5000 }
    )
    check('a named one is in Recently Opened', listed)

    // The ✕ puts it away for this tab only.
    await clickMenu('New Tab')
    await isActive(second)
    await waitFor(stripShown, { timeoutMs: 5000 })
    await cdp.evaluate(
      `(document.querySelector('[data-testid="scratch-strip"] [aria-label="Hide"]').click(), true)`
    )
    check('the ✕ hides the strip', await waitFor(`!(${stripShown})`))
    await openContextMenu(second)
    await ui.clickButton('Rename…')
    await ui.click('[data-testid="scratch-rename"] [data-scratch-type="yaml"]')
    await isActive(scratch('Untitled-2.yaml'))
    await sleep(300)
    check('and a new type does not bring it back', !(await cdp.evaluate(stripShown)))
    await ui.closeTab('Untitled-2.yaml')
    await sleep(400)

    // Left with a click into the text, a typed name still counts.
    await clickMenu('New Tab')
    await isActive(second)
    await waitFor(stripShown, { timeoutMs: 5000 })
    await cdp.evaluate(`(${nameField}.focus(), true)`)
    await cdp.send('Input.insertText', { text: 'kept.sql' })
    await ui.click('.monaco-editor')
    check('clicking into the text confirms the name', await isActive(scratch('kept.sql')))
    await ui.closeTab('kept.sql')
    await sleep(800)
    check('a named file closed empty is kept', fs.existsSync(scratch('kept.sql')))

    // The same with text in it, clicking a line: the cursor is where the click
    // put it, and what is typed next lands there.
    const startWith = async (text) => {
      await clickMenu('New Tab')
      await isActive(second)
      await waitFor(inEditor, { timeoutMs: 5000 })
      await cdp.send('Input.insertText', { text })
      await sleep(200)
    }
    const typeInNameField = async (text) => {
      await cdp.evaluate(`(${nameField}.focus(), true)`)
      await cdp.send('Input.insertText', { text })
    }
    await startWith('l1\nl2\nl3\nl4')
    await typeInNameField('clicked')
    const editorRect = await ui.rectOf('.monaco-editor')
    await ui.clickAt(editorRect.x + 90, editorRect.y + 6 + 18 * 1.5)
    await isActive(scratch('clicked.txt'))
    await sleep(500)
    await cdp.send('Input.insertText', { text: 'X' })
    check(
      'typing goes on where the click was',
      await waitFor(
        `window.api.readFile(${JSON.stringify(scratch('clicked.txt'))}).then((r) => r.content === 'l1\\nl2X\\nl3\\nl4')`,
        { timeoutMs: 8000 }
      ),
      JSON.stringify(fs.readFileSync(scratch('clicked.txt'), 'utf-8'))
    )
    await ui.closeTab('clicked.txt')
    await sleep(300)

    // Name typed, then straight to the tab's ✕: the note must stay reachable.
    await startWith('important')
    await sleep(1500)
    await typeInNameField('closed at once')
    await ui.closeTab('Untitled-2.txt')
    check(
      'a file named while its tab closes is in Recently Opened',
      await waitFor(
        `window.api.getRecentExternalFiles().then((l) => l.some((e) => e.path === ${JSON.stringify(scratch('closed at once.txt'))}))`,
        { timeoutMs: 5000 }
      )
    )
    await waitFor(
      `window.api.getOpenTabs().then((s) => !s.paths.some((p) => p.endsWith('/Untitled-2.txt') || p.endsWith('/closed at once.txt')))`,
      { timeoutMs: 5000 }
    )
    await clickMenu('Reopen Closed Tab')
    check('and Reopen Closed Tab finds it', await isActive(scratch('closed at once.txt')))
    await ui.closeTab('closed at once.txt')
    await sleep(300)

    await startWith('')
    await pickType('md')
    await isActive(secondMd)
    await typeName('readme')
    check('"readme" keeps the picked type', await isActive(scratch('readme.md')))
    await ui.closeTab('readme.md')
    await sleep(300)

    // --- Save As… ----------------------------------------------------------
    // Only scratch tabs offer it; the native dialog is stubbed from main.
    await ui.openFile(`${ws}/notes.txt`)
    await openContextMenu(`${ws}/notes.txt`)
    check('the tab context menu opens', await ui.buttonExists('Copy Path'))
    check('a regular tab has no Save As…', !(await ui.buttonExists('Save As…')))
    check('nor Rename…', !(await ui.buttonExists('Rename…')))
    await cdp.evaluate(`document.body.click()`)
    await sleep(150)

    // Rename… does the same for one that already has text.
    await openContextMenu(namedMd)
    await ui.clickButton('Rename…')
    await waitFor(`!!document.querySelector('[data-testid="scratch-rename"]')`)
    await ui.click('[data-testid="scratch-rename"] [data-scratch-type="html"]')
    const namedHtml = scratch('smoke named.html')
    check(
      'Rename… changes the type of one with text in it',
      await waitFor(
        `window.api.getOpenTabs().then((s) => s.paths.includes(${JSON.stringify(namedHtml)}))`,
        { timeoutMs: 8000 }
      )
    )
    check(
      'keeping the text',
      fs.existsSync(namedHtml) && fs.readFileSync(namedHtml, 'utf-8') === 'a-b'
    )
    await waitFor(`!document.querySelector('[data-testid="scratch-rename"]')`)
    await ui.closeTab('smoke named.html')
    await sleep(300)

    // --- Move to Project… --------------------------------------------------
    const picker = `document.querySelector('[data-testid="move-to-project"]')`
    fs.mkdirSync(path.join(ws, 'inbox', 'deep'), { recursive: true })
    fs.writeFileSync(path.join(ws, 'inbox', 'deep', 'taken.txt'), 'mine')
    await waitFor(
      `window.api.getWorkspaces().then((t) => JSON.stringify(t).includes('inbox/deep'))`,
      { timeoutMs: 8000 }
    )
    await sleep(800)
    await clickMenu('New Tab')
    await isActive(second)
    await waitFor(inEditor, { timeoutMs: 5000 })
    await cdp.send('Input.insertText', { text: 'to the project' })
    await openContextMenu(second)
    await ui.clickButton('Move to Project…')
    check('Move to Project… opens the folder picker', await waitFor(`!!${picker}`))
    await waitFor(`document.activeElement === ${picker}.querySelector('input')`)
    await cdp.send('Input.insertText', { text: 'inbdeep' })
    const deep = path.join(ws, 'inbox', 'deep')
    check(
      'typing part of the path finds a subfolder',
      await waitFor(
        `${picker}.querySelector('[data-folder]')?.dataset.folder.endsWith('/inbox/deep')`
      )
    )
    const setMoveName = async (name) => {
      await cdp.evaluate(
        `(() => { const i = ${picker}.querySelector('#move-to-project-name'); i.focus(); i.select(); return true })()`
      )
      await cdp.send('Input.insertText', { text: name })
      await ui.key('Enter', 'Enter', 13)
    }
    await setMoveName('taken')
    check(
      'a name taken there is refused in the picker',
      (await waitFor(`!!${picker}?.querySelector('[role="alert"]')`)) &&
        fs.readFileSync(path.join(deep, 'taken.txt'), 'utf-8') === 'mine'
    )
    await setMoveName('moved')
    check(
      'Enter moves the tab there under the new name',
      await waitFor(
        `window.api.getOpenTabs().then((s) => (s.activeTabPath || '').endsWith('/inbox/deep/moved.txt'))`,
        { timeoutMs: 8000 }
      ),
      String(await activePath())
    )
    // Past the autosave delay: nothing may write the old path again.
    await sleep(1500)
    check(
      'the text goes along, unsaved part included, and nothing stays behind',
      fs.readFileSync(path.join(deep, 'moved.txt'), 'utf-8') === 'to the project' &&
        !fs.readdirSync(scratchDir).some((n) => n.startsWith('Untitled-2') || n === 'moved.txt')
    )
    await ui.closeTab('moved.txt')
    await sleep(300)

    // A name taken among the scratch files says nothing about the project.
    await startWith('second note')
    await openContextMenu(second)
    await ui.clickButton('Move to Project…')
    await waitFor(`document.activeElement === ${picker}?.querySelector('input')`)
    await cdp.send('Input.insertText', { text: 'inbdeep' })
    await setMoveName('kept.sql')
    check(
      'a name used only in the scratch folder is free in a project',
      await waitFor(
        `window.api.getOpenTabs().then((s) => (s.activeTabPath || '').endsWith('/inbox/deep/kept.sql'))`,
        { timeoutMs: 8000 }
      )
    )
    await ui.closeTab('kept.sql')
    await sleep(300)

    // A scratch from another window's tab strip is not this window's to move.
    await cdp.evaluate(`(() => {
      const row = [...document.querySelectorAll('[data-tree-row]')].find((r) => r.dataset.path.endsWith('/inbox'))
      const dataTransfer = new DataTransfer()
      dataTransfer.setData('application/x-aura-path', ${JSON.stringify(scratch('readme.md'))})
      row.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
      return true
    })()`)
    await sleep(500)
    check(
      'a scratch not open here is left alone, without an error',
      fs.existsSync(scratch('readme.md')) &&
        !(await cdp.evaluate(`!!document.querySelector('[role="dialog"]')`))
    )

    // The same by dropping the tab on a folder in the tree.
    await startWith('dropped')
    const dropped = await cdp.evaluate(`(() => {
      const tab = document.querySelector(${JSON.stringify(`[data-tab-path="${second}"]`)})
      const row = [...document.querySelectorAll('[data-tree-row]')].find((r) => r.dataset.path.endsWith('/inbox'))
      if (!tab || !row) return false
      const dataTransfer = new DataTransfer()
      const fire = (el, type) =>
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: 50, clientY: 50 }))
      fire(tab, 'dragstart')
      fire(row, 'dragover')
      fire(row, 'drop')
      fire(tab, 'dragend')
      return true
    })()`)
    check(
      'a scratch tab dropped on a tree folder moves there',
      dropped &&
        (await waitFor(
          `window.api.getOpenTabs().then((s) => (s.activeTabPath || '').endsWith('/inbox/Untitled-2.txt'))`,
          { timeoutMs: 8000 }
        )) &&
        // Waited for: on a busy machine the edit reaches the tab after the
        // drop, and autosave writes it to the new path. Closing before that
        // would raise the unsaved-changes prompt over the rest of the case.
        (await waitFor(
          `window.api.readFile(${JSON.stringify(path.join(ws, 'inbox', 'Untitled-2.txt'))}).then((r) => r.content === 'dropped')`,
          { timeoutMs: 10_000 }
        ))
    )
    await sleep(300)
    await ui.closeTab('Untitled-2.txt')
    await sleep(300)

    const target = path.join(ws, 'from-scratch.md')
    await main.evaluate(`(() => {
      const { dialog } = require('electron')
      globalThis.__smokeSaveDialog = dialog.showSaveDialog
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: ${JSON.stringify(target)} })
      return true
    })()`)
    try {
      await openContextMenu(first)
      check('a scratch tab offers Save As…', await ui.buttonExists('Save As…'))
      await ui.clickButton('Save As…')
      check(
        'Save As… moves the tab to the chosen file',
        await waitFor(
          `window.api.getOpenTabs().then((s) => s.paths.includes(${JSON.stringify(target)}) && !s.paths.includes(${JSON.stringify(first)}))`,
          { timeoutMs: 8000 }
        ),
        JSON.stringify((await ui.openTabs()).paths)
      )
      check(
        'the text goes with it and no Untitled is left behind',
        fs.existsSync(target) &&
          fs.readFileSync(target, 'utf-8').includes('scratch-note') &&
          !fs.existsSync(first)
      )
    } finally {
      await main.evaluate(`(() => {
        require('electron').dialog.showSaveDialog = globalThis.__smokeSaveDialog
        return true
      })()`)
    }

    // --- New Window --------------------------------------------------------
    const windowIds = `require('electron').BrowserWindow.getAllWindows().map((w) => w.id)`
    const idsBefore = await main.evaluate(windowIds)
    check('File has a New Window item', await clickMenu('New Window'))
    let newIds = []
    for (let i = 0; i < 40 && newIds.length === 0; i++) {
      await sleep(200)
      newIds = (await main.evaluate(windowIds)).filter((id) => !idsBefore.includes(id))
    }
    check('it opens a window', newIds.length === 1, JSON.stringify(newIds))
    if (newIds.length !== 1) {
      main.close()
      return
    }
    const win = `require('electron').BrowserWindow.fromId(${newIds[0]})`
    const inWin = (js) =>
      main.evaluate(`${win}.webContents.executeJavaScript(${JSON.stringify(js)})`)
    let winTabs = []
    for (let i = 0; i < 40; i++) {
      winTabs = await inWin(
        `[...document.querySelectorAll('[data-tab-path]')].map((t) => t.dataset.tabPath)`
      )
      if (winTabs?.length) break
      await sleep(200)
    }
    check(
      'holding a fresh Untitled scratch',
      winTabs?.length === 1 && isUntitled(winTabs[0], 1),
      JSON.stringify(winTabs)
    )
    const init = await inWin('window.api.getWindowInit()')
    check('a lean window, not a second main one', init?.primary === false, JSON.stringify(init))

    // Its only tab closed empty: the window goes, and so does the file.
    const scratchInWin = winTabs?.[0]
    await inWin(`(() => {
      const tab = document.querySelector('[data-tab-path]')
      const r = tab.getBoundingClientRect()
      tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: r.x + 10, clientY: r.y + 10 }))
      return true
    })()`)
    await sleep(300)
    await inWin(`(() => {
      const item = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Close')
      item?.click()
      return !!item
    })()`)
    let gone = false
    for (let i = 0; i < 40 && !gone; i++) {
      await sleep(200)
      gone = !(await main.evaluate(windowIds)).includes(newIds[0])
    }
    check('closing its empty tab closes the window', gone)
    check('and deletes the scratch file', !!scratchInWin && !fs.existsSync(scratchInWin))
    main.close()
  }
}
