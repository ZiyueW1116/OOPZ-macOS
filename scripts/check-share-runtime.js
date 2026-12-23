'use strict'
// 在独立内存分区检查线上页面兼容性。禁止申请硬件权限，不加入频道。
const { app, BrowserWindow } = require('electron')
const path = require('node:path')
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    webPreferences: {
      partition: 'share-check',
      preload: path.resolve(__dirname, '../preload.js'),
      contextIsolation: true,
      sandbox: true
    }
  })
  const wc = win.webContents
  wc.session.setPermissionRequestHandler((_, __, respond) => respond(false))
  wc.session.setPermissionCheckHandler(() => false)
  wc.on('preload-error', (_, file, error) => console.error(file, error.message))
  await win.loadURL('https://web.oopz.cn/')
  for (let i = 0; i < 35; i++) {
    const info = await wc.executeJavaScript(`({
      revision: new URL(document.baseURI).pathname,
      builds: window._flutter?.buildConfig?.builds?.map(b => b.compileTarget),
      sdk: typeof window.__ARTC__?.createClient,
      parts: Object.keys(window.$__dart_deferred_initializers__ || {}).length,
      ready: window.oopzMacShare?.supported()
    })`)
    if (info.ready || i === 34) {
      if (info.ready) {
        // 画布只产生测试帧，使用网页自带 SDK 验证轨道兼容性，不连接声网房间。
        info.video = await wc.executeJavaScript(`(async () => {
          const canvas = document.createElement('canvas')
          canvas.width = 1280
          canvas.height = 720
          canvas.getContext('2d').fillRect(0, 0, 1280, 720)
          const [raw] = canvas.captureStream(30).getVideoTracks()
          const sdk = window.__ARTC__
          const client = sdk.createClient({ mode: 'live', codec: 'h264' })
          await client.setClientRole('host')
          const track = sdk.createCustomVideoTrack({ mediaStreamTrack: raw,
            optimizationMode: 'detail', encoderConfig: { width: 1280, height: 720, frameRate: 30 } })
          const valid = track.getMediaStreamTrack().readyState === 'live'
          track.close()
          raw.stop()
          await client.leave()
          return valid && raw.readyState === 'ended'
        })()`)
      }
      console.log(info)
      app.exit(info.ready && info.video ? 0 : 1)
      return
    }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
}).catch(e => { console.error(e.message); app.exit(1) })
