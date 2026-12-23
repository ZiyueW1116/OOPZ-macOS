'use strict'

// 真实标题栏和 WebContentsView，模拟频道状态。禁止外部网络和硬件采集。
const { app, BrowserWindow, WebContentsView } = require('electron')
const assert = require('node:assert/strict')
const path = require('node:path')
const { channelMenu } = require('../lib/channel-share')

app.whenReady().then(async () => {
  setTimeout(() => { console.error('按钮测试超时'); app.exit(1) }, 20000)
  const win = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.resolve(__dirname, '../lib/titlebar.js'), sandbox: true }
  })
  const view = new WebContentsView({ webPreferences: { partition: 'button-test', sandbox: true } })
  win.contentView.addChildView(view)
  const page = view.webContents
  page.session.setPermissionRequestHandler((_, __, cb) => cb(false))
  page.session.setPermissionCheckHandler(() => false)
  page.session.protocol.handle('https', () => new Response('<html><body>测试频道</body></html>', {
    headers: { 'Content-Type': 'text/html' }
  }))
  const messages = []
  const button = channelMenu(() => win, () => page, () => null, {
    showMessageBox: async (_, options) => messages.push(options.message)
  })
  const bar = win.webContents
  bar.ipc.on('share-toggle', button.toggle)
  await win.loadFile(path.resolve(__dirname, '../lib/titlebar.html'))
  await page.loadURL('https://web.oopz.cn/')
  await page.executeJavaScript(`
    const mock = window.oopzMacShare = {
      joined: false,
      state: 'idle',
      prepare() { return this.joined ? {} : {error: 'room'} },
      start() { if (!navigator.userActivation.isActive) return 'capture'; return this.state = 'sending' },
      status() { return {state: this.state} },
      stop() { this.state = 'idle' }
    }`)
  async function clickAndWait (state) {
    await bar.executeJavaScript('document.querySelector("button").click()')
    for (let i = 0; i < 80; i++) {
      await new Promise(resolve => setTimeout(resolve, 50))
      const shown = await bar.executeJavaScript('document.querySelector("button span").textContent')
      if (shown === state && (messages.length || state === '停止共享')) return
    }
    throw Error('按钮未切换到' + state)
  }
  await clickAndWait('共享屏幕')
  assert.deepEqual(messages, ['请先加入一个语音频道，再开启屏幕共享。'])
  await page.executeJavaScript('window.oopzMacShare.joined = true')
  await clickAndWait('停止共享')
  assert.equal(await page.executeJavaScript('window.oopzMacShare.state'), 'sending')
  assert.equal(await bar.executeJavaScript('document.querySelector("button").hasAttribute("data-live")'), true)
  await clickAndWait('共享屏幕')
  assert.equal(await page.executeJavaScript('window.oopzMacShare.state'), 'idle')
  assert.equal(messages.length, 1)
  console.log('通过：未入频道提示、开始共享、再次点击停止。')
  app.exit(0)
}).catch(error => { console.error(error); app.exit(1) })
