'use strict'

// 沙箱预加载脚本不能 require 本地模块。函数在页面主世界独立运行，
// 登录、声网授权与媒体轨道始终留在同一渲染进程，不向主进程传送。
function installChannelShare () {
  const revision = '/web/009184197aaa7tgk9/'
  const part = 'MtZqM+19qo499t7KBMSAw31wKik='
  let runtime
  const flutter = window._flutter ||= {}
  // 此版本仅 JS 构建提供可复用的 Dart 模块。其它版本保持原样。
  Object.defineProperty(flutter, 'buildConfig', {
    configurable: true,
    set (config) {
      Object.defineProperty(flutter, 'buildConfig', { configurable: true, writable: true, value: config })
      if (new URL(document.baseURI).pathname !== revision) return
      const js = config?.builds?.find(b => b.compileTarget === 'dart2js' && b.mainJsPath === 'main.dart.js')
      if (!js) return
      config.builds = [js]
      const modules = window.$__dart_deferred_initializers__ ||= {}
      Object.defineProperty(modules, part, {
        configurable: true,
        set (init) {
          Object.defineProperty(modules, part, {
            configurable: true, writable: true,
            value (...args) {
              const result = init.apply(this, args)
              const [, , [dart, , constants], services] = args
              runtime = { dart, constants, services }
              return result
            }
          })
        }
      })
    }
  })

  function supported () {
    const rtc = window.__ARTC__
    return !!(runtime?.dart.i11 && runtime.constants.aus &&
      runtime.services.cv && runtime.services.iA && runtime.services.H_ &&
      runtime.services.jJ && runtime.services.W && runtime.services.jy &&
      rtc?.createClient && rtc.createCustomVideoTrack)
  }

  // Dart 的编译符号仅适用于上面锁定的版本。沿用网页自己的会员查询、
  // SEND 授权及 OPEN/CLOSE，不跨进程读取账号凭据，不修改语音客户端。
  let pending
  let active
  let result = 'idle'

  function current () {
    const { services } = runtime
    const room = services.cv()
    return { area: room.k2, channel: room.id.a, uid: services.W().c, temporary: room.geMz() }
  }

  function sameRoom (room) {
    const next = current()
    return !next.temporary && room.area === next.area && room.channel === next.channel &&
      room.uid === next.uid
  }

  async function prepare () {
    if (active) return { error: 'busy' }
    pending = null
    if (!supported()) return { error: 'version' }
    const { services, dart } = runtime
    try {
      if (!services.W().b) return { error: 'login' }
      const room = current()
      if (!room.channel || !room.area) return { error: 'room' }
      const api = services.H_()
      const [plans, vip] = await Promise.all([dart.i11(api.ai7()), dart.i11(api.aia())])
      if (!vip) return { error: 'plans' }
      const tier = Number(vip.c) * 1000 > Date.now() ? 'ULTRA'
        : Number(vip.b) * 1000 > Date.now() ? 'PRO' : 'FREE'
      const options = plans.a.i(0, tier)
      if (!options?.length) return { error: 'plans' }
      const enabled = options.filter(item => item.e === true)
      const size = ['原画', '1080p', '720p', '480p']
        .map(s => enabled.find(p => p.a === 'DIMENSIONS' && p.b === s)).find(Boolean)
      const rate = enabled.filter(p => p.a === 'FRAMERATE' && [15, 30, 60].includes(Number(p.c)))
        .sort((a, b) => Number(b.c) - Number(a.c))[0]
      if (!size || !rate || !size.gcc3()) return { tier, error: 'locked' }
      const info = { tier, size: size.b, fps: Number(rate.c) }
      if (room.temporary || !sameRoom(room)) return { ...info, error: 'changed' }
      if (!Number.isSafeInteger(Number(room.uid)) || Number(room.uid) <= 0 || !services.jJ().gIl()) return { error: 'login' }
      if (services.jy().vS$.a || services.jy().C5$.a) return { error: 'busy' }
      const limit = plans.b.i(0, tier)
      if (!Number.isSafeInteger(limit) || limit < 1) return { error: 'plans' }
      pending = { room, size, rate, limit, until: Date.now() + 60000 }
      return info
    } catch { return { error: 'plans' } }
  }

  function status () {
    if (!active) return { state: result }
    if (!active.open) return { state: 'starting' }
    const stats = active.client.getLocalVideoStats()
    return {
      state: 'sending',
      width: stats.sendResolutionWidth, height: stats.sendResolutionHeight,
      fps: stats.sendFrameRate, bitrate: stats.sendBitrate
    }
  }

  // 先关本地采集，再清理频道。异步授权、加房或发布过程中也可以取消。
  function stop (reason = 'idle') {
    pending = null
    const job = active
    if (!job) return
    active = null
    result = reason
    clearInterval(job.timer)
    job.raw?.stop()
    job.video?.close()
    job.client?.leave().catch(() => {})
    if (job.open) return closeRoom(job)
  }

  async function closeRoom (job) {
    const { services, dart } = runtime
    if (services.W().c !== job.room.uid) return
    try {
      const closed = await dart.i11(services.H_().bka(job.room.area, job.room.channel, false))
      if (!closed && !active) result = 'close'
    } catch { if (!active) result = 'close' }
  }

  // 观看端在共享房间内请求加入，收到包含自己 ID 的名单后才会显示视频。
  // 使用 RTC 提供的发送者身份，人数上限取自本次账号的共享套餐。
  function handleViewers (job) {
    const host = Number(job.room.uid)
    const viewers = new Set()
    async function announce (extra) {
      if (active !== job || !job.open) return
      const ids = [...viewers]
      // 额满时让请求者看到自己排在限额之外，和网页观看端的判断一致。
      if (extra !== undefined) ids.push(extra)
      try {
        await job.client.sendStreamMessage({
          syncWithAudio: false,
          payload: JSON.stringify({
            messageType: 3, targetPid: -1, senderPid: host,
            currentUseCommonIds: ids, maxLimitedAudience: job.limit
          })
        })
      } catch {
        if (active === job) stop('audience')
      }
    }
    function leave (uid) {
      if (viewers.delete(Number(uid))) return announce()
    }
    job.client.on('user-left', user => leave(user.uid))
    job.client.on('stream-message', (uid, bytes) => {
      const id = Number(uid)
      if (active !== job || !job.open || !Number.isSafeInteger(id) || id <= 0 || id === host) return
      let data
      try { data = JSON.parse(new TextDecoder().decode(bytes)) } catch { return }
      if (data?.targetPid !== host || data.senderPid !== id) return
      if (data.messageType === 4) return leave(id)
      if (data.messageType !== 1) return
      if (!viewers.has(id) && viewers.size >= job.limit) return announce(id)
      viewers.add(id)
      return announce()
    })
  }

  async function start () {
    const job = pending
    pending = null
    if (active || !job || Date.now() > job.until || !sameRoom(job.room)) return 'changed'
    if (!navigator.userActivation.isActive) return 'capture'
    active = job
    const { room, size, rate } = job
    const { services, dart } = runtime
    const rtc = window.__ARTC__
    const [width, height] = { '480p': [640, 480], '720p': [1280, 720],
      '1080p': [1920, 1080], '原画': [3840, 2160] }[size.b]
    const fps = Number(rate.c)
    let phase = 'capture'
    job.timer = setInterval(() => {
      try {
        if (active !== job) return
        if (!sameRoom(room)) stop('changed')
        else if (!job.open && Date.now() > job.until + 30000) stop('timeout')
      } catch { stop('changed') }
    }, 500)

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: false, video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps } }
      })
      const [raw] = stream.getVideoTracks()
      if (active !== job) { raw.stop(); return 'cancel' }
      job.raw = raw
      raw.addEventListener('ended', () => { if (active === job) stop() }, { once: true })
      await raw.applyConstraints({ width: { max: width }, height: { max: height }, frameRate: { max: fps } })
      if (active !== job) return 'cancel'
      if (!sameRoom(room)) { stop('changed'); return 'changed' }
      phase = 'grant'
      const grant = await dart.i11(services.iA().aid(room.channel, fps, true,
        room.uid, size.gcc3(), services.W().b, null))
      if (active !== job || !grant?.a || !grant.c || !sameRoom(room)) throw Error()
      phase = 'join'
      const client = job.client = rtc.createClient({ mode: 'live', codec: 'h264' })
      client.on('connection-state-change', state => {
        if (state === 'DISCONNECTED' && active === job) stop('disconnected')
      })
      client.on('token-privilege-did-expire', () => { if (active === job) stop('disconnected') })
      if (typeof client.sendStreamMessage !== 'function') throw Error()
      handleViewers(job)
      await client.setClientRole('host')
      if (active !== job) return 'cancel'
      await client.join(services.jJ().gIl(), grant.c, grant.a, Number(room.uid))
      if (active !== job) { await client.leave(); return 'cancel' }
      if (!sameRoom(room)) throw Error()
      phase = 'publish'
      job.video = rtc.createCustomVideoTrack({
        mediaStreamTrack: raw, optimizationMode: 'detail',
        encoderConfig: { width, height, frameRate: fps }
      })
      await client.publish(job.video)
      if (active !== job) return 'cancel'
      if (!sameRoom(room)) { stop('changed'); return 'changed' }
      phase = 'open'
      const opened = await dart.i11(services.H_().af0(room.area, room.channel, size.b, rate.b, true))
      if (!opened) throw Error()
      if (active !== job) { await closeRoom(job); return 'cancel' }
      job.open = true
      if (!sameRoom(room)) { stop('changed'); return 'changed' }
      return 'sending'
    } catch (error) {
      if (active !== job) return 'cancel'
      if (phase === 'capture' && error.name === 'NotAllowedError') phase = 'cancel'
      stop(phase)
      return phase
    }
  }

  window.addEventListener('pagehide', () => stop())
  Object.defineProperty(window, 'oopzMacShare', {
    value: Object.freeze({ supported, prepare, start, stop: () => stop(), status })
  })
}

if (typeof process !== 'undefined' && process.type === 'renderer') {
  if (process.isMainFrame && location.origin === 'https://web.oopz.cn') {
    require('electron').contextBridge.executeInMainWorld({ func: installChannelShare })
  }
} else {
  module.exports = installChannelShare
}
