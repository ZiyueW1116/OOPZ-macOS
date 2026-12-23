'use strict'

// 只采集隔离的测试窗口。两个 WebRTC 端点都在本机，不登录、不申请频道授权。
const { app, BrowserWindow } = require('electron')
const path = require('node:path')
const { isPermissionAllowed } = require('../lib/security')

async function loopback () {
  const sender = new RTCPeerConnection({ iceServers: [] })
  const receiver = new RTCPeerConnection({ iceServers: [] })
  const sdk = window.__ARTC__
  let raw, track
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
  async function connect (a, b, description) {
    await a.setLocalDescription(description)
    for (let i = 0; i < 60 && a.iceGatheringState !== 'complete'; i++) await delay(50)
    await b.setRemoteDescription(a.localDescription)
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: false, video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 60 } }
    })
    raw = stream.getVideoTracks()[0]
    await raw.applyConstraints({ width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: 60 } })
    track = sdk.createCustomVideoTrack({
      mediaStreamTrack: raw, optimizationMode: 'detail',
      encoderConfig: { width: 1920, height: 1080, frameRate: 60 }
    })
    const tx = sender.addTransceiver(track.getMediaStreamTrack(), { direction: 'sendonly' })
    tx.setCodecPreferences(RTCRtpSender.getCapabilities('video').codecs.filter(c => c.mimeType === 'video/H264'))
    await connect(sender, receiver, await sender.createOffer())
    await connect(receiver, sender, await receiver.createAnswer())
    const measure = async () => {
      const sent = [...(await sender.getStats()).values()].find(r => r.type === 'outbound-rtp')
      const stats = await receiver.getStats()
      const got = [...stats.values()].find(r => r.type === 'inbound-rtp')
      return {
        codec: stats.get(got?.codecId)?.mimeType, encoder: sent?.encoderImplementation,
        width: got?.frameWidth, height: got?.frameHeight,
        encoded: sent?.framesEncoded || 0, bytes: got?.bytesReceived || 0,
        decoded: got?.framesDecoded || 0, fps: got?.framesPerSecond
      }
    }
    await delay(2500)
    const first = await measure()
    await delay(4000)
    const last = await measure()
    return { first, last, ok: last.codec === 'video/H264' && last.decoded > first.decoded &&
      last.bytes > first.bytes && last.encoded > first.encoded }
  } finally {
    sender.close()
    receiver.close()
    track?.close()
    raw?.stop()
  }
}

app.whenReady().then(async () => {
  setTimeout(() => { console.error('测试超时'); app.exit(1) }, 45000)
  const pattern = new BrowserWindow({
    show: false, width: 1920, height: 1080, useContentSize: true, enableLargerThanScreen: true,
    webPreferences: { partition: 'pattern', backgroundThrottling: false, sandbox: true }
  })
  await pattern.loadURL('data:text/html,' + encodeURIComponent(
    '<style>body{background:#153748}div{width:25vw;height:100vh;background:#4ae59a;animation:move 2s alternate linear infinite}@keyframes move{to{transform:translateX(74vw)}}</style><div></div>'))
  const test = new BrowserWindow({
    show: false,
    webPreferences: {
      partition: 'loopback', backgroundThrottling: false, sandbox: true,
      preload: path.resolve(__dirname, '../preload.js')
    }
  })
  const wc = test.webContents
  const allowed = (page, permission) => page === wc && permission === 'display-capture' &&
    isPermissionAllowed(permission, wc.getURL())
  wc.session.setPermissionRequestHandler((page, permission, cb) => cb(allowed(page, permission)))
  wc.session.setPermissionCheckHandler(allowed)
  wc.session.setDisplayMediaRequestHandler((request, cb) => {
    if (request.frame !== wc.mainFrame || !request.userGesture || request.audioRequested) return cb({})
    cb({ video: pattern.webContents.mainFrame })
  })
  await test.loadURL('https://web.oopz.cn/')
  for (let i = 0; i < 50; i++) {
    if (await wc.executeJavaScript('window.oopzMacShare?.supported()')) {
      const result = await wc.executeJavaScript('(' + loopback.toString() + ')()', true)
      console.log(result)
      app.exit(result.ok ? 0 : 1)
      return
    }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw Error('网页版本或 SDK 不兼容')
}).catch(e => { console.error(e.message); app.exit(1) })
