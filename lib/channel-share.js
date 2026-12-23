'use strict'

const errors = {
  version: '页面还在加载，或当前 Oopz 网页版本与实验版不兼容。',
  login: '请先登录 Oopz，等语音服务就绪后再试。',
  plans: '暂时无法获取共享权益，请稍后重试。',
  locked: '当前账号没有可用的共享分辨率。请核对屏幕共享 Pro 或 Ultra 权益。未采集屏幕。',
  room: '请先加入一个语音频道，再开启屏幕共享。',
  changed: '请确认处于同一个非临时语音频道，再重新发起共享。',
  busy: '已有共享或正在观看其他人的共享，请先停止。',
  capture: '无法采集画面，请检查 macOS 的屏幕录制权限。',
  grant: '未取得 Oopz 发送授权，请核对当前频道和屏幕共享权益。',
  join: '未能加入 Oopz 共享房间。',
  audience: '无法向频道确认观众名单，已停止共享。',
  publish: '视频发送失败，已停止采集。',
  open: '频道未确认开启共享，已停止发送。',
  close: '已停止发送，频道未确认关闭共享状态。',
  disconnected: '共享连接已断开，已停止采集。',
  timeout: '共享连接超时，已停止采集。'
}

function channelMenu (getWindow, getPage, getTray, dialog) {
  let timer
  let state = 'idle'
  let generation = 0

  function invoke (action) {
    const page = getPage()
    if (!page || page.isDestroyed() || new URL(page.getURL()).origin !== 'https://web.oopz.cn') throw Error()
    return page.executeJavaScript('window.oopzMacShare?.' + action + '()', action === 'start')
  }

  function render (next, stats = '') {
    state = next
    const win = getWindow()
    if (!win || win.isDestroyed()) return
    win.webContents.send('share-state', next, stats)
    getTray()?.setTitle(next === 'sending' ? '● 共享中' : next === 'starting' ? '连接共享中' : '')
  }

  function reset () {
    generation++
    clearInterval(timer)
    timer = null
    render('idle')
  }

  function notify (code) {
    const win = getWindow()
    if (!win || win.isDestroyed() || !errors[code]) return
    return dialog.showMessageBox(win, { message: errors[code], buttons: ['知道了'] })
  }

  async function stop () {
    if (state === 'idle' || state === 'stopping') return
    const id = ++generation
    clearInterval(timer)
    render('stopping')
    let error
    try {
      await invoke('stop')
      if ((await invoke('status'))?.state === 'close') error = 'close'
    } catch { error = 'version' }
    if (generation !== id) return
    reset()
    if (error) await notify(error)
  }

  async function toggle () {
    if (state === 'sending') return stop()
    const win = getWindow()
    if (!win || win.isDestroyed() || state !== 'idle') return
    const id = ++generation
    win.show()
    render('starting')
    try {
      const info = await invoke('prepare')
      if (generation !== id) return
      if (!info || info.error) {
        reset()
        return notify(info?.error || 'version')
      }
      getPage().focus()
      const code = await invoke('start')
      if (generation !== id) return
      if (code !== 'sending') {
        reset()
        if (code !== 'cancel') return notify(code || 'version')
        return
      }
      render('sending')
      timer = setInterval(async () => {
        try {
          const next = await invoke('status')
          if (generation !== id) return
          if (next?.state !== 'sending') {
            reset()
            return notify(next?.state)
          }
          const stats = next.width && next.height
            ? next.width + ' × ' + next.height + ' · ' + Math.round(next.fps || 0) + ' 帧/秒'
            : ''
          render('sending', stats)
        } catch { if (generation === id) await stop() }
      }, 1000)
    } catch {
      if (generation !== id) return
      await stop()
      await notify('version')
    }
  }

  const menu = {
    label: '屏幕共享',
    submenu: [
      { label: '开始或停止共享', accelerator: 'Command+Shift+S', click: toggle },
      { label: '停止屏幕共享', accelerator: 'Command+Shift+E', click: stop }
    ]
  }
  return { menu, toggle, reset }
}
module.exports = { channelMenu }
