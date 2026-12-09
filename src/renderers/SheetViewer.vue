<script setup>
import { ref, onMounted, onBeforeUnmount, computed, shallowRef } from 'vue'
import ExcelJS from 'exceljs/dist/exceljs.min.js'
import { parseRange, numberToCol, cellText, cellStyle } from '../lib/cellFormat.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  file: { type: Object, default: null }
})

const MAX_ROWS = 500
const MAX_COLS = 40

const scroller = ref(null)
const status = ref('loading')
const failure = ref('')
const sheets = shallowRef([])
const active = ref(0)
const zoom = ref(1)
const colLabels = computed(() => {
  const sheet = sheets.value[active.value]
  if (!sheet) return []
  return sheet.colWidths.map((_, i) => numberToCol(i + 1))
})
const current = computed(() => sheets.value[active.value] || null)
const truncated = computed(() => !!current.value && current.value.truncated)
const zoomLabel = computed(() => Math.round(zoom.value * 100) + '%')

let resizeTimer = 0
let destroyed = false

function buildSheet(ws) {
  const rowCount = Math.min(ws.rowCount || 0, MAX_ROWS)
  const colCount = Math.min(ws.columnCount || 0, MAX_COLS)
  const mergeMap = new Map()
  const covered = new Set()
  const ranges = (ws.model && ws.model.merges) || []
  for (const text of ranges) {
    const rg = parseRange(text)
    if (!rg) continue
    const top = Math.max(1, rg.top)
    const left = Math.max(1, rg.left)
    const bottom = Math.min(rowCount, rg.bottom)
    const right = Math.min(colCount, rg.right)
    if (bottom < top || right < left) continue
    mergeMap.set(top + ':' + left, { rowSpan: bottom - top + 1, colSpan: right - left + 1 })
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        if (r !== top || c !== left) covered.add(r + ':' + c)
      }
    }
  }

  const colWidths = []
  for (let c = 1; c <= colCount; c++) {
    const width = ws.getColumn(c).width
    colWidths.push(Math.round(Math.min(600, Math.max(28, (width || 8.43) * 7.5 + 8))))
  }

  const rows = []
  for (let r = 1; r <= rowCount; r++) {
    const row = ws.getRow(r)
    const cellMap = new Map()
    row.eachCell({ includeEmpty: false }, (cell, c) => {
      if (c <= colCount) cellMap.set(c, cell)
    })
    const cells = []
    for (let c = 1; c <= colCount; c++) {
      const key = r + ':' + c
      if (covered.has(key)) {
        cells.push({ c, skip: true })
        continue
      }
      const cell = cellMap.get(c)
      const span = mergeMap.get(key)
      cells.push({
        c,
        text: cellText(cell),
        style: cellStyle(cell),
        rowSpan: span ? span.rowSpan : undefined,
        colSpan: span ? span.colSpan : undefined,
        num: !!cell && typeof cell.value === 'number'
      })
    }
    const h = row.height ? Math.round(row.height * (4 / 3)) : 21
    rows.push({ index: r, height: Math.min(160, Math.max(18, h)), cells })
  }

  return {
    name: ws.name,
    colWidths,
    rows,
    totalRows: ws.rowCount || 0,
    totalCols: ws.columnCount || 0,
    truncated: (ws.rowCount || 0) > rowCount || (ws.columnCount || 0) > colCount
  }
}

function zoomIn() {
  zoom.value = Math.min(2.5, zoom.value + 0.1)
}

function zoomOut() {
  zoom.value = Math.max(0.3, zoom.value - 0.1)
}

function zoomReset() {
  zoom.value = 1
}

function fitWidth() {
  const sheet = current.value
  const el = scroller.value
  if (!sheet || !el) return
  const total = sheet.colWidths.reduce((a, b) => a + b, 0) + 46
  if (!total) return
  const measured = el.clientWidth
  const available = measured > 200 ? measured : (window.innerWidth || 800)
  zoom.value = Math.min(2, Math.max(0.3, (available - 24) / total))
}

onMounted(async () => {
  try {
    const workbook = new ExcelJS.Workbook()
    const buffer = props.bytes.slice(0).buffer
    await workbook.xlsx.load(buffer)
    if (destroyed) return
    const list = []
    workbook.worksheets.forEach((ws) => {
      if (ws.state === 'veryHidden') return
      list.push(buildSheet(ws))
    })
    if (!list.length) throw new Error('工作簿中没有可显示的工作表')
    sheets.value = list
    status.value = 'ready'
  } catch (err) {
    status.value = 'error'
    failure.value = err && err.message ? err.message : '无法解析工作簿'
  }
})

onBeforeUnmount(() => {
  destroyed = true
  clearTimeout(resizeTimer)
})
</script>

<template>
  <div class="sheet-view">
    <div v-if="status === 'loading'" class="state">
      <div class="spinner" aria-hidden="true"></div>
      <p>正在解析工作簿</p>
    </div>
    <div v-else-if="status === 'error'" class="state error">
      <p>无法渲染该表格</p>
      <p class="detail">{{ failure }}</p>
      <p class="detail">旧版 xls 格式不受支持，请先在 Excel 中另存为 xlsx。</p>
    </div>

    <template v-else>
      <div v-if="truncated" class="notice">
        表格较大，当前仅显示前 {{ current.rows.length }} 行、前 {{ current.colWidths.length }} 列（共
        {{ current.totalRows }} 行、{{ current.totalCols }} 列）。完整内容请下载后查看。
      </div>

      <div ref="scroller" class="scroller">
        <div class="canvas" :style="{ zoom: zoom }">
          <table class="grid">
            <colgroup>
              <col style="width: 46px" />
              <col v-for="(w, i) in current.colWidths" :key="i" :style="{ width: w + 'px' }" />
            </colgroup>
            <thead>
              <tr>
                <th class="corner"></th>
                <th v-for="label in colLabels" :key="label" class="colhead">{{ label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in current.rows" :key="row.index" :style="{ height: row.height + 'px' }">
                <th class="rownum">{{ row.index }}</th>
                <template v-for="cell in row.cells" :key="cell.c">
                  <td
                    v-if="!cell.skip"
                    :rowspan="cell.rowSpan"
                    :colspan="cell.colSpan"
                    :style="cell.style"
                    :class="{ num: cell.num }"
                  >
                    {{ cell.text }}
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="sheets.length > 1" class="tabs">
        <button
          v-for="(sheet, i) in sheets"
          :key="sheet.name"
          type="button"
          :class="{ active: i === active }"
          @click="active = i"
        >
          {{ sheet.name }}
        </button>
      </div>

      <div class="tools" :style="sheets.length > 1 ? { bottom: '58px' } : null">
        <button type="button" title="缩小" @click="zoomOut">-</button>
        <span class="value">{{ zoomLabel }}</span>
        <button type="button" title="放大" @click="zoomIn">+</button>
        <span class="sep"></span>
        <button type="button" @click="fitWidth">适应宽度</button>
        <button type="button" @click="zoomReset">100%</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.sheet-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}

.state {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-faint);
  background: var(--bg-sunken);
  text-align: center;
  padding: 24px;
  z-index: 2;
}

.state p {
  margin: 0;
}

.state.error p:first-child {
  color: var(--danger);
  font-size: 14px;
}

.detail {
  max-width: 560px;
  line-height: 1.7;
  font-size: 12px;
}

.spinner {
  width: 24px;
  height: 24px;
  border: 2.5px solid var(--border-strong);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.notice {
  flex: none;
  padding: 7px 14px;
  font-size: 12px;
  color: #8a5b00;
  background: #fdf3d8;
  border-bottom: 1px solid #f0e0b6;
}

.scroller {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: var(--bg-elevated);
  scrollbar-width: thin;
}

.canvas {
  width: max-content;
  min-width: 100%;
  transform-origin: 0 0;
}

.grid {
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
  font-size: 12.5px;
  color: var(--text);
  background: var(--bg-elevated);
}

.grid th,
.grid td {
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  padding: 3px 6px;
  overflow: hidden;
  text-overflow: clip;
  white-space: nowrap;
  line-height: 1.45;
  vertical-align: bottom;
  font-weight: 400;
  text-align: left;
  box-sizing: border-box;
}

.grid td.num {
  text-align: right;
}

.colhead,
.rownum,
.corner {
  background: var(--bg-sunken);
  color: var(--text-faint);
  font-size: 11px;
  text-align: center;
  font-weight: 500;
  position: sticky;
  z-index: 3;
}

.colhead {
  top: 0;
  border-bottom: 1px solid var(--border-strong);
}

.rownum {
  left: 0;
  border-right: 1px solid var(--border-strong);
}

.corner {
  top: 0;
  left: 0;
  z-index: 4;
}

.tabs {
  flex: none;
  display: flex;
  gap: 2px;
  padding: 0 8px;
  background: var(--bg-elevated);
  border-top: 1px solid var(--border);
  overflow-x: auto;
}

.tabs button {
  border-radius: 0;
  border-bottom: 2px solid transparent;
  padding: 8px 12px;
  font-size: 12.5px;
  color: var(--text-dim);
}

.tabs button.active {
  color: var(--accent);
  border-bottom-color: var(--accent);
  font-weight: 500;
}
</style>
