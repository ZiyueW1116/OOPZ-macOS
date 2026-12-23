'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const install = require('../preload')

function fixture ({ tier = 'PRO', reject = '', join, open } = {}) {
  const calls = []
  const handlers = {}
  const replies = []
  const room = { k2: 'area', id: { a: 'channel' }, geMz: () => false }
  const raw = new EventTarget()
  raw.stop = () => calls.push('stop')
  raw.applyConstraints = async () => {}
  const rtc = {
    createClient: ({ mode, codec }) => ({
      on (event, fn) { handlers[event] = fn },
      async sendStreamMessage ({ payload, syncWithAudio }) {
        assert.equal(syncWithAudio, false)
        if (reject === 'audience') throw Error()
        replies.push(JSON.parse(payload))
      },
      async setClientRole () {},
      async join () {
        assert.equal(mode, 'live')
        assert.equal(codec, 'h264')
        calls.push('join')
        await join
      },
      async publish () { calls.push('publish'); if (reject === 'publish') throw Error() },
      async leave () { calls.push('leave') },
      getLocalVideoStats: () => ({ sendResolutionWidth: 1280, sendResolutionHeight: 720, sendFrameRate: 29 })
    }),
    createCustomVideoTrack: () => ({ close: () => calls.push('close') })
  }
  const api = {
    W: () => ({ b: 'account', c: '123' }), cv: () => room,
    jJ: () => ({ gIl: () => 'app' }),
    jy: () => ({ vS$: { a: false }, C5$: { a: false } }),
    iA: () => ({ aid: async (channel, fps, send) => {
      assert.equal(channel, 'channel')
      assert.equal(send, true)
      calls.push('grant')
      return reject === 'grant' ? {} : { a: 'test', c: 'test' }
    } }),
    H_: () => ({
      ai7: async () => ({ a: { i: (_, plan) => [
        { a: 'DIMENSIONS', b: '原画', e: plan === 'ULTRA', gcc3: () => 3 },
        { a: 'DIMENSIONS', b: '1080p', e: plan !== 'FREE', gcc3: () => 2 },
        { a: 'FRAMERATE', b: '30帧', c: '30', e: true },
        { a: 'FRAMERATE', b: '60帧', c: '60', e: true }
      ] }, b: { i: () => 1 } }),
      aia: async () => ({ b: tier === 'PRO' ? 4e9 : 0, c: tier === 'ULTRA' ? 4e9 : 0 }),
      af0: async (...args) => { calls.push(['open', ...args]); await open; return reject !== 'open' },
      bka: async (...args) => { calls.push(['end', ...args]); return true }
    })
  }
  const window = { __ARTC__: rtc, addEventListener () {} }
  const navigator = { userActivation: { isActive: true }, mediaDevices: {
    async getDisplayMedia (opts) {
      assert.equal(opts.audio, false)
      calls.push('capture')
      return { getVideoTracks: () => [raw] }
    }
  } }
  vm.runInNewContext('(' + install.toString() + ')()', {
    window, navigator, document: { baseURI: 'https://web.oopz.cn/web/009184197aaa7tgk9/' },
    URL, TextDecoder, setInterval, clearInterval
  })
  const share = window.oopzMacShare
  assert.equal(share.supported(), false)
  window._flutter.buildConfig = { builds: [{ compileTarget: 'dart2js', mainJsPath: 'main.dart.js' }] }
  const modules = window.$__dart_deferred_initializers__
  const part = 'MtZqM+19qo499t7KBMSAw31wKik='
  modules[part] = () => {}
  modules[part](null, null, [{ i11: x => x }, null, { aus: true }], api)
  return { share, calls, raw, room, handlers, replies }
}

test('无可用分辨率时不采集也不申请发送授权', async () => {
  const { share, calls } = fixture({ tier: 'FREE' })
  assert.equal((await share.prepare()).error, 'locked')
  assert.equal(await share.start(), 'changed')
  assert.deepEqual(calls, [])
})

test('选择可用的最高画质，发布成功后才通知频道，系统停止时撤销', async () => {
  const { share, calls, raw } = fixture()
  const info = await share.prepare()
  assert.equal(info.size, '1080p')
  assert.equal(info.fps, 60)
  assert.equal(await share.start(), 'sending')
  assert.equal(share.status().height, 720)
  raw.dispatchEvent(new Event('ended'))
  assert.deepEqual(calls, ['capture', 'grant', 'join', 'publish',
    ['open', 'area', 'channel', '1080p', '60帧', true],
    'stop', 'close', 'leave', ['end', 'area', 'channel', false]])
})

for (const reject of ['grant', 'publish', 'open']) {
  test(reject + ' 失败立即释放采集', async () => {
    const { share, calls } = fixture({ reject })
    await share.prepare()
    assert.equal(await share.start(), reject)
    assert.ok(calls.includes('stop'))
    if (reject !== 'open') assert.equal(calls.some(c => c[0] === 'open'), false)
  })
}

test('更换频道后原操作失效', async () => {
  const { share, room, calls } = fixture({ tier: 'ULTRA' })
  assert.equal((await share.prepare()).size, '原画')
  room.id.a = 'other'
  assert.equal(await share.start(), 'changed')
  assert.deepEqual(calls, [])
})

test('加房期间停止，即使稍后成功也不发布', async () => {
  const { promise, resolve } = Promise.withResolvers()
  const { share, calls } = fixture({ join: promise })
  await share.prepare()
  const start = share.start()
  await new Promise(done => setImmediate(done))
  share.stop()
  resolve()
  await start
  assert.ok(calls.includes('join') && !calls.includes('publish'))
})

test('频道确认前退出，迟到的开启响应需要关闭', async () => {
  const { promise, resolve } = Promise.withResolvers()
  const { share, calls } = fixture({ open: promise })
  await share.prepare()
  const start = share.start()
  await new Promise(done => setImmediate(done))
  share.stop()
  resolve()
  await start
  assert.deepEqual(calls.at(-1), ['end', 'area', 'channel', false])
})

test('只回应发给自己的真实观看请求，遵守人数上限并在离开后腾出名额', async () => {
  const { share, handlers, replies } = fixture()
  await share.prepare()
  await share.start()
  const send = (uid, messageType = 1, targetPid = 123, senderPid = uid) =>
    handlers['stream-message'](uid, Buffer.from(JSON.stringify({ messageType, senderPid, targetPid })))
  await send(9, 1, 456)
  await send(9, 1, 123, 10)
  await handlers['stream-message'](9, Buffer.from('null'))
  await handlers['stream-message'](9, Buffer.from('{'))
  assert.equal(replies.length, 0)
  await send(9)
  assert.deepEqual(replies[0], {
    messageType: 3, targetPid: -1, senderPid: 123, currentUseCommonIds: [9], maxLimitedAudience: 1
  })
  await send(9)
  await send(10)
  await send(9, 4)
  await send(10)
  await handlers['user-left']({ uid: 10 })
  share.stop()
  await send(11)
  assert.deepEqual(replies.map(r => r.currentUseCommonIds), [[9], [9], [9, 10], [], [10], []])
})

test('观众确认失败时停止推流并关闭频道共享', async () => {
  const { share, handlers, calls } = fixture({ reject: 'audience' })
  await share.prepare()
  await share.start()
  await handlers['stream-message'](9, Buffer.from('{"messageType":1,"senderPid":9,"targetPid":123}'))
  assert.equal(share.status().state, 'audience')
  assert.deepEqual(calls.at(-1), ['end', 'area', 'channel', false])
})

function toolbar (session) {
  const { channelMenu } = require('../lib/channel-share')
  const messages = []
  const states = []
  const page = {
    isDestroyed: () => false,
    getURL: () => 'https://web.oopz.cn/',
    focus () {},
    executeJavaScript (js, gesture) {
      const action = js.match(/\?\.(\w+)\(\)/)[1]
      assert.equal(gesture, action === 'start')
      return session.share[action]()
    }
  }
  const win = {
    show () {},
    isDestroyed: () => false,
    webContents: { send: (_, state) => states.push(state) }
  }
  const control = channelMenu(() => win, () => page, () => null, {
    showMessageBox: async (_, opts) => messages.push(opts.message)
  })
  return { ...control, states, messages }
}

test('未加入频道时只提示先加入，优先于权益检查', async () => {
  const session = fixture({ tier: 'FREE' })
  session.room.id.a = ''
  const button = toolbar(session)
  await button.toggle()
  assert.deepEqual(button.messages, ['请先加入一个语音频道，再开启屏幕共享。'])
  assert.deepEqual(session.calls, [])
  assert.equal(button.states.at(-1), 'idle')
})

test('点击一次选屏并共享，再点一次停止，全程无需额外确认', async t => {
  const session = fixture()
  const button = toolbar(session)
  t.after(button.reset)
  await button.toggle()
  assert.equal(button.states.at(-1), 'sending')
  await button.toggle()
  assert.deepEqual(button.states, ['starting', 'sending', 'stopping', 'idle'])
  assert.deepEqual(button.messages, [])
  assert.equal(session.calls.filter(c => c === 'capture').length, 1)
  assert.deepEqual(session.calls.at(-1), ['end', 'area', 'channel', false])
})

test('连接中重复点击不重复采集，托盘停止后迟到的连接不会发布', async t => {
  const { promise, resolve } = Promise.withResolvers()
  const session = fixture({ join: promise })
  const button = toolbar(session)
  t.after(button.reset)
  const pending = button.toggle()
  await new Promise(done => setImmediate(done))
  await button.toggle()
  await button.menu.submenu[1].click()
  resolve()
  await pending
  assert.equal(button.states.at(-1), 'idle')
  assert.equal(session.calls.filter(c => c === 'capture').length, 1)
  assert.equal(session.calls.includes('publish'), false)
})

test('取消选择画面后按钮恢复，不提示错误', async () => {
  const session = fixture()
  session.share = { prepare: async () => ({}), start: async () => 'cancel' }
  const button = toolbar(session)
  await button.toggle()
  assert.deepEqual(button.states, ['starting', 'idle'])
  assert.deepEqual(button.messages, [])
})
