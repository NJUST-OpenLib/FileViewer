/** CSV 与 TSV 解析。支持引号包裹、引号转义与字段内换行。 */

const CANDIDATES = [',', ';', '\t', '|']

export function detectDelimiter(text) {
  const head = text.slice(0, 8000)
  const counts = CANDIDATES.map((d) => ({ d, n: 0 }))
  let inQuotes = false
  for (let i = 0; i < head.length; i++) {
    const ch = head[i]
    if (ch === '"') {
      if (inQuotes && head[i + 1] === '"') i++
      else inQuotes = !inQuotes
      continue
    }
    if (inQuotes) continue
    for (const item of counts) {
      if (ch === item.d) item.n++
    }
  }
  counts.sort((a, b) => b.n - a.n)
  return counts[0].n > 0 ? counts[0].d : ','
}

export function parseCsv(input, delimiter = ',') {
  const text = input.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      field = ''
      rows.push(row)
      row = []
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}
