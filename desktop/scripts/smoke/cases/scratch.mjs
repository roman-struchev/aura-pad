import fs from 'fs'
import path from 'path'

// A26 - File > New Tab (Cmd+T) and New Window (Cmd+N): an Untitled-N.txt
// scratch file in the app's own folder, saved like any file, deleted when it
// is closed empty, and moved out by Save As….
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

    // --- Save As… ----------------------------------------------------------
    // Only scratch tabs offer it; the native dialog is stubbed from main.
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
    await ui.openFile(`${ws}/notes.txt`)
    await openContextMenu(`${ws}/notes.txt`)
    check('the tab context menu opens', await ui.buttonExists('Copy Path'))
    check('a regular tab has no Save As…', !(await ui.buttonExists('Save As…')))
    await cdp.evaluate(`document.body.click()`)
    await sleep(150)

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
