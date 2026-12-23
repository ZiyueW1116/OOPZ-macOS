'use strict'

const { ipcRenderer } = require('electron')

window.addEventListener('DOMContentLoaded', () => {
  const button = document.querySelector('button')
  const label = button.querySelector('span')
  const output = document.querySelector('output')
  button.addEventListener('click', () => ipcRenderer.send('share-toggle'))
  ipcRenderer.on('share-state', (_, state, stats) => {
    button.toggleAttribute('data-live', state === 'sending')
    button.disabled = state === 'starting' || state === 'stopping'
    label.textContent = { idle: '共享屏幕', starting: '正在连接…', sending: '停止共享', stopping: '正在停止…' }[state]
    button.title = label.textContent + '（⌘⇧S）'
    output.textContent = stats
  })
})
