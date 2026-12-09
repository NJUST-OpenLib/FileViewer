/** 单元格数值与样式转换。仅覆盖常见 Excel 表达方式。 */

export function colToNumber(letters) {
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

export function numberToCol(n) {
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/** "A1:C3" 转成 {top,left,bottom,right}，行列从 1 开始。 */
export function parseRange(range) {
  const m = String(range).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
  if (!m) return null
  return {
    left: colToNumber(m[1]),
    top: Number(m[2]),
    right: colToNumber(m[3]),
    bottom: Number(m[4])
  }
}

function pad(v, len = 2) {
  return String(v).padStart(len, '0')
}

export function formatDate(date) {
  const y = date.getFullYear()
  const mo = pad(date.getMonth() + 1)
  const d = pad(date.getDate())
  const h = date.getHours()
  const mi = date.getMinutes()
  const s = date.getSeconds()
  if (h || mi || s) return `${y}-${mo}-${d} ${pad(h)}:${pad(mi)}:${pad(s)}`
  return `${y}-${mo}-${d}`
}

export function formatNumber(value, numFmt = '') {
  if (!Number.isFinite(value)) return String(value)
  const fmt = String(numFmt)
  if (fmt.includes('%')) {
    const decimals = (fmt.split('.')[1] || '').replace(/[^0]/g, '').length
    return (value * 100).toFixed(decimals) + '%'
  }
  const decMatch = fmt.match(/\.(0+)/)
  if (decMatch) return value.toFixed(decMatch[1].length)
  if (Number.isInteger(value)) return String(value)
  return String(Math.round(value * 1e6) / 1e6)
}

/** 单元格显示文本。 */
export function cellText(cell) {
  if (!cell) return ''
  const v = cell.value
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return formatDate(v)
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text || '').join('')
    if (v.text !== undefined && typeof v.text !== 'object') return String(v.text)
    if (v.result !== undefined) return cellText({ value: v.result, numFmt: cell.numFmt })
    if (v.error) return v.error
    if (v.formula || v.sharedFormula) return cellText({ value: v.result, numFmt: cell.numFmt })
    if (v.hyperlink) return String(v.hyperlink)
    return ''
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'
  if (typeof v === 'number') return formatNumber(v, cell.numFmt)
  return String(v)
}

function argbToHex(argb) {
  if (!argb || typeof argb !== 'string') return ''
  const hex = argb.length === 8 ? argb.slice(2) : argb
  if (hex.length !== 6) return ''
  return '#' + hex.toUpperCase()
}

/** 单元格内联样式。 */
export function cellStyle(cell) {
  if (!cell) return null
  const style = {}
  const font = cell.font || {}
  if (font.bold) style.fontWeight = '600'
  if (font.italic) style.fontStyle = 'italic'
  if (font.underline) style.textDecoration = 'underline'
  if (font.size) style.fontSize = Math.min(24, Math.max(8, font.size)) + 'px'
  const fontColor = argbToHex(font.color && font.color.argb)
  if (fontColor) style.color = fontColor
  if (font.name) style.fontFamily = `"${font.name}", var(--sans)`

  const fill = cell.fill
  if (fill && fill.type === 'pattern' && fill.pattern !== 'none') {
    const bg = argbToHex(fill.fgColor && fill.fgColor.argb)
    if (bg) style.background = bg
  }

  const align = cell.alignment || {}
  if (align.horizontal) {
    style.textAlign = align.horizontal === 'centerContinuous' ? 'center' : align.horizontal
  }
  if (align.vertical) style.verticalAlign = align.vertical
  if (align.wrapText) {
    style.whiteSpace = 'pre-wrap'
    style.wordBreak = 'break-word'
  }

  const b = cell.border
  if (b && (b.top || b.left || b.bottom || b.right)) style.borderWidth = '1px'
  return Object.keys(style).length ? style : null
}
