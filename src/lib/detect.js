/**
 * 文件类型识别。依次使用：扩展名、Content-Type、文件头字节。
 * 返回 kind 用于选择渲染器，label 用于界面展示。
 */

const EXT_MAP = {
  pdf: 'pdf',
  docx: 'docx',
  docm: 'docx',
  dotx: 'docx',
  doc: 'ole',
  dot: 'ole',
  wps: 'ole',
  xlsx: 'xlsx',
  xlsm: 'xlsx',
  xltx: 'xlsx',
  xls: 'ole',
  xlt: 'ole',
  et: 'ole',
  pptx: 'pptx',
  pptm: 'pptx',
  potx: 'pptx',
  ppt: 'ole',
  dps: 'ole',
  csv: 'csv',
  tsv: 'csv',
  json: 'json',
  md: 'markdown',
  markdown: 'markdown',
  txt: 'text',
  log: 'text',
  ini: 'text',
  conf: 'text',
  yaml: 'text',
  yml: 'text',
  xml: 'text',
  toml: 'text',
  sql: 'text',
  py: 'text',
  js: 'text',
  mjs: 'text',
  cjs: 'text',
  ts: 'text',
  java: 'text',
  c: 'text',
  h: 'text',
  cpp: 'text',
  cs: 'text',
  go: 'text',
  rs: 'text',
  php: 'text',
  rb: 'text',
  sh: 'text',
  bat: 'text',
  ps1: 'text',
  css: 'text',
  scss: 'text',
  less: 'text',
  html: 'html',
  htm: 'html',
  svg: 'svg',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  bmp: 'image',
  avif: 'image',
  ico: 'image',
  mp4: 'video',
  m4v: 'video',
  webm: 'video',
  ogv: 'video',
  mov: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  oga: 'audio',
  m4a: 'audio',
  aac: 'audio',
  flac: 'audio',
  zip: 'archive',
  rar: 'archive',
  '7z': 'archive',
  gz: 'archive',
  tar: 'archive'
}

const MIME_MAP = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/msword': 'ole',
  'application/vnd.ms-excel': 'ole',
  'application/vnd.ms-powerpoint': 'ole',
  'text/csv': 'csv',
  'application/json': 'json',
  'text/markdown': 'markdown',
  'text/html': 'html',
  'image/svg+xml': 'svg'
}

const LABELS = {
  pdf: 'PDF',
  docx: 'Word',
  xlsx: 'Excel',
  ole: '旧版 Office',
  pptx: 'PPT',
  csv: 'CSV',
  json: 'JSON',
  markdown: 'Markdown',
  text: '文本',
  html: 'HTML',
  svg: 'SVG',
  image: '图片',
  video: '视频',
  audio: '音频',
  archive: '压缩包',
  binary: '二进制',
  unknown: '未知'
}

export function extOf(name = '') {
  const clean = String(name).split(/[?#]/)[0]
  const m = clean.match(/\.([a-zA-Z0-9]{1,8})$/)
  return m ? m[1].toLowerCase() : ''
}

function fromMime(contentType = '') {
  const mime = String(contentType).split(';')[0].trim().toLowerCase()
  if (MIME_MAP[mime]) return MIME_MAP[mime]
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('text/')) return 'text'
  return ''
}

function bytesStartWith(bytes, sig, offset = 0) {
  if (bytes.length < offset + sig.length) return false
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false
  }
  return true
}

function asciiAt(bytes, offset, len) {
  let s = ''
  for (let i = offset; i < Math.min(offset + len, bytes.length); i++) {
    s += String.fromCharCode(bytes[i])
  }
  return s
}

/** 通过文件头判断类型。识别不了的返回空字符串。 */
export function sniff(bytes, contentType = '') {
  if (!bytes || bytes.length < 4) return ''

  if (bytesStartWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'pdf' // %PDF
  if (bytesStartWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || bytesStartWith(bytes, [0x50, 0x4b, 0x05, 0x06])) {
    const head = asciiAt(bytes, 0, 4096)
    if (head.includes('word/')) return 'docx'
    if (head.includes('xl/')) return 'xlsx'
    if (head.includes('ppt/')) return 'pptx'
    return 'archive'
  }
  if (bytesStartWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return 'ole'
  if (bytesStartWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image'
  if (bytesStartWith(bytes, [0xff, 0xd8, 0xff])) return 'image'
  if (bytesStartWith(bytes, [0x47, 0x49, 0x46, 0x38])) return 'image'
  if (bytesStartWith(bytes, [0x42, 0x4d])) return 'image'
  if (bytesStartWith(bytes, [0x52, 0x49, 0x46, 0x46])) {
    const tag = asciiAt(bytes, 8, 4)
    if (tag === 'WEBP') return 'image'
    if (tag === 'WAVE') return 'audio'
    if (tag === 'AVI ') return 'video'
    return ''
  }
  if (bytesStartWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    // EBML，webm 与 mkv 共用
    if (contentType.includes('audio')) return 'audio'
    return 'video'
  }
  if (bytesStartWith(bytes, [0x49, 0x44, 0x33])) return 'audio'
  if (bytesStartWith(bytes, [0x4f, 0x67, 0x67, 0x53])) return 'audio'
  if (bytesStartWith(bytes, [0xff, 0xfb]) || bytesStartWith(bytes, [0xff, 0xf3])) return 'audio'
  if (bytesStartWith(bytes, [0x66, 0x74, 0x79, 0x70], 4)) {
    if (contentType.startsWith('audio')) return 'audio'
    return 'video'
  }

  const head = asciiAt(bytes, 0, 1024).replace(/^\uFEFF/, '').trimStart()
  if (head.startsWith('{') || head.startsWith('[')) return 'json'
  if (/^<!doctype html/i.test(head) || /^<html/i.test(head)) return 'html'
  if (head.startsWith('<?xml')) {
    return head.slice(0, 400).includes('<svg') ? 'svg' : 'text'
  }
  if (head.startsWith('<svg')) return 'svg'
  return ''
}

/** 判断字节是否为可解码文本。 */
export function looksLikeText(bytes) {
  const len = Math.min(bytes.length, 64 * 1024)
  let control = 0
  for (let i = 0; i < len; i++) {
    const b = bytes[i]
    if (b === 0) return false
    if (b < 9 || (b > 13 && b < 32)) control++
  }
  return control / Math.max(len, 1) < 0.02
}

/**
 * @param {Uint8Array} bytes 文件字节
 * @param {string} name 文件名
 * @param {string} contentType 响应头中的 Content-Type
 * @returns {{kind: string, label: string}}
 */
export function detectType(bytes, name = '', contentType = '') {
  let kind = EXT_MAP[extOf(name)] || ''
  if (!kind) kind = fromMime(contentType)
  if (!kind) kind = sniff(bytes, contentType)
  if (!kind && bytes) kind = looksLikeText(bytes) ? 'text' : 'binary'
  if (!kind) kind = 'unknown'
  return { kind, label: LABELS[kind] || LABELS.unknown }
}

export function describeKind(kind) {
  return LABELS[kind] || LABELS.unknown
}
