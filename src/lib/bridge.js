/**
 * iframe 嵌入通信。
 *
 * 父页面 -> 预览页：{ source: 'fileviewer', type: 'command', action, payload }
 * 预览页 -> 父页面：{ source: 'fileviewer', type: 'ready' | 'state' | 'error', payload }
 *
 * 只接受来自 window.parent 的消息，且只响应白名单内的动作，
 * 预览页不会向父页面回传文件内容。
 */

const SOURCE = 'fileviewer'

export const ACTIONS = [
  'goto',
  'next',
  'prev',
  'zoom',
  'fit',
  'search',
  'clearSearch',
  'toggleOutline',
  'download',
  'reload',
  'getState'
]

export function isEmbedded() {
  return window.parent !== window
}

export function postToParent(type, payload = {}) {
  if (!isEmbedded()) return
  try {
    window.parent.postMessage({ source: SOURCE, type, payload }, '*')
  } catch {
    /* 父页面不可达时忽略 */
  }
}

export function notifyReady(payload) {
  postToParent('ready', payload)
}

export function notifyState(payload) {
  postToParent('state', payload)
}

export function notifyError(payload) {
  postToParent('error', payload)
}

/**
 * 注册命令处理函数，返回取消订阅函数。
 * @param {(action: string, payload: object) => void} handler
 */
export function onCommand(handler) {
  const listener = (event) => {
    if (event.source !== window.parent) return
    const data = event.data
    if (!data || data.source !== SOURCE || data.type !== 'command') return
    if (typeof data.action !== 'string' || !ACTIONS.includes(data.action)) return
    handler(data.action, data.payload && typeof data.payload === 'object' ? data.payload : {})
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}
