import { CONFIG } from './config.js'

const cache = new Map()

function remember(key, value) {
  cache.set(key, value)
  while (cache.size > CONFIG.cacheEntries) {
    const first = cache.keys().next().value
    cache.delete(first)
  }
}

export function getCached(url) {
  return cache.get(url) || null
}

export function clearCache() {
  cache.clear()
}

export class LoadError extends Error {
  constructor(message, code, detail) {
    super(message)
    this.name = 'LoadError'
    this.code = code
    this.detail = detail || ''
  }
}

function filenameFromDisposition(header) {
  if (!header) return ''
  const star = header.match(/filename\*\s*=\s*([^;]+)/i)
  if (star) {
    let raw = star[1].trim().replace(/^"|"$/g, '')
    const parts = raw.split("''")
    if (parts.length === 2) raw = parts[1]
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  const plain = header.match(/filename\s*=\s*([^;]+)/i)
  if (plain) return plain[1].trim().replace(/^"|"$/g, '')
  return ''
}

export function nameFromUrl(url) {
  try {
    const path = new URL(url).pathname
    const last = path.split('/').filter(Boolean).pop() || ''
    return decodeURIComponent(last)
  } catch {
    return ''
  }
}

/** 把用户输入整理成绝对地址。支持省略协议。 */
export function normalizeUrl(input) {
  let value = String(input || '').trim()
  if (!value) return ''
  if (value.startsWith('//')) value = 'https:' + value
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) value = 'https://' + value
  try {
    const u = new URL(value)
    if (!['http:', 'https:', 'blob:', 'data:'].includes(u.protocol)) return ''
    return u.href
  } catch {
    return ''
  }
}

async function readWithProgress(response, onProgress) {
  const total = Number(response.headers.get('content-length')) || 0
  if (!response.body || !response.body.getReader) {
    const buf = await response.arrayBuffer()
    onProgress && onProgress(buf.byteLength, buf.byteLength)
    return new Uint8Array(buf)
  }
  const reader = response.body.getReader()
  const chunks = []
  let loaded = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    if (onProgress) onProgress(loaded, total)
    if (loaded > CONFIG.maxFileSize) {
      try {
        await reader.cancel()
      } catch {
        /* 忽略取消失败 */
      }
      throw new LoadError('文件超过大小上限', 'too-large', `上限 ${CONFIG.maxFileSize} 字节`)
    }
  }
  const out = new Uint8Array(loaded)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}

async function requestOnce(url, { onProgress, signal }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('timeout')), CONFIG.timeoutMs)
  const onAbort = () => controller.abort(new Error('cancelled'))
  if (signal) signal.addEventListener('abort', onAbort, { once: true })
  try {
    const response = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      signal: controller.signal
    })
    if (!response.ok) {
      throw new LoadError(`服务器返回 ${response.status}`, 'http', response.status + ' ' + response.statusText)
    }
    const bytes = await readWithProgress(response, onProgress)
    return {
      bytes,
      contentType: response.headers.get('content-type') || '',
      filename: filenameFromDisposition(response.headers.get('content-disposition')),
      finalUrl: response.url || url
    }
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onAbort)
  }
}

/**
 * 下载文件。直接请求失败时按顺序尝试代理前缀。
 * @returns {Promise<{bytes: Uint8Array, contentType: string, filename: string, finalUrl: string, viaProxy: boolean, elapsed: number}>}
 */
export async function loadFile(url, options = {}) {
  const { onProgress, signal, proxyPrefix = '', useCache = true } = options

  const cached = useCache ? cache.get(url) : null
  if (cached) {
    onProgress && onProgress(cached.bytes.length, cached.bytes.length)
    return { ...cached, fromCache: true, elapsed: 0 }
  }

  const started = performance.now()
  const attempts = [{ target: url, viaProxy: false }]
  const prefixes = []
  if (proxyPrefix) prefixes.push(proxyPrefix)
  for (const p of CONFIG.proxies) if (p && !prefixes.includes(p)) prefixes.push(p)
  for (const p of prefixes) {
    const joined = /[?&]$/.test(p) ? p + encodeURIComponent(url) : p + url
    attempts.push({ target: joined, viaProxy: true })
  }

  let lastError = null
  let firstHttpError = null
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i]
    try {
      const res = await requestOnce(attempt.target, { onProgress, signal })
      const payload = {
        bytes: res.bytes,
        contentType: res.contentType,
        filename: res.filename || nameFromUrl(url),
        finalUrl: res.finalUrl,
        viaProxy: attempt.viaProxy,
        size: res.bytes.length
      }
      if (useCache) remember(url, payload)
      return { ...payload, elapsed: performance.now() - started }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new LoadError('请求已取消', 'cancelled', '')
      }
      if (err instanceof LoadError) {
        lastError = err
        if (err.code === 'too-large') throw err
        if (err.code === 'http' && !firstHttpError) firstHttpError = err
        continue
      }
      lastError = new LoadError('无法读取文件', 'network', err && err.message ? err.message : String(err))
    }
  }

  // 服务器明确返回了错误状态码时，优先展示该结果，不再提示跨域
  if (firstHttpError) throw firstHttpError

  const hint = attempts.length === 1
    ? '直接请求失败。目标服务器需要允许跨域访问（Access-Control-Allow-Origin），或配置代理前缀后重试。'
    : '直接请求与代理均失败。'
  throw new LoadError(hint, 'network', lastError ? lastError.message : '')
}

/** 解码文本。优先使用 Content-Type 中的 charset，失败回退 UTF-8 与 GBK。 */
export function decodeText(bytes, contentType = '') {
  const m = /charset\s*=\s*"?([\w-]+)"?/i.exec(contentType)
  const labels = []
  if (m) labels.push(m[1])
  labels.push('utf-8', 'gbk', 'big5')
  for (const label of labels) {
    try {
      return { text: new TextDecoder(label, { fatal: label === 'utf-8' }).decode(bytes), encoding: label }
    } catch {
      /* 尝试下一个编码 */
    }
  }
  return { text: new TextDecoder('utf-8', { fatal: false }).decode(bytes), encoding: 'utf-8' }
}

export function makeBlobUrl(bytes, mime) {
  return URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' }))
}
