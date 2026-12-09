<script setup>
import { ref, computed, onMounted } from 'vue'
import { decodeText } from '../lib/fetchFile.js'
import { detectDelimiter, parseCsv } from '../lib/csv.js'
import { numberToCol } from '../lib/cellFormat.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  name: { type: String, default: '' },
  file: { type: Object, default: null }
})

const MAX_ROWS = 1000
const MAX_COLS = 60

const rows = ref([])
const totalRows = ref(0)
const colCount = ref(0)
const delimiter = ref(',')
const truncated = ref(false)
const zoom = ref(1)
const status = ref('loading')

const colLabels = computed(() => Array.from({ length: colCount.value }, (_, i) => numberToCol(i + 1)))
const zoomLabel = computed(() => Math.round(zoom.value * 100) + '%')
const delimiterLabel = computed(() => {
  if (delimiter.value === '\t') return '制表符'
  if (delimiter.value === ',') return '逗号'
  if (delimiter.value === ';') return '分号'
  return '竖线'
})

onMounted(() => {
  const decoded = decodeText(props.bytes, props.file ? props.file.contentType : '')
  const text = decoded.text
  const d = detectDelimiter(text)
  delimiter.value = d
  const all = parseCsv(text, d)
  totalRows.value = all.length
  const head = all.slice(0, MAX_ROWS)
  colCount.value = Math.min(MAX_COLS, head.reduce((m, r) => Math.max(m, r.length), 0))
  rows.value = head.map((r) => r.slice(0, colCount.value))
  truncated.value = all.length > MAX_ROWS || head.some((r) => r.length > MAX_COLS)
  status.value = 'ready'
})

function zoomIn() {
  zoom.value = Math.min(2.5, zoom.value + 0.1)
}

function zoomOut() {
  zoom.value = Math.max(0.4, zoom.value - 0.1)
}
</script>

<template>
  <div class="csv-view">
    <div v-if="status === 'loading'" class="state">正在解析表格</div>
    <template v-else>
      <div v-if="truncated" class="notice">
        表格较大，当前仅显示前 {{ rows.length }} 行、前 {{ colCount }} 列（共 {{ totalRows }} 行）。
      </div>
      <div class="scroller">
        <div class="canvas" :style="{ zoom: zoom }">
          <table class="grid">
            <thead>
              <tr>
                <th class="corner"></th>
                <th v-for="label in colLabels" :key="label" class="colhead">{{ label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in rows" :key="i">
                <th class="rownum">{{ i + 1 }}</th>
                <td v-for="(cell, j) in row" :key="j">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="tools">
        <span class="value info">{{ totalRows }} 行 / {{ colCount }} 列 / {{ delimiterLabel }}</span>
        <span class="sep"></span>
        <button type="button" title="缩小" @click="zoomOut">-</button>
        <span class="value">{{ zoomLabel }}</span>
        <button type="button" title="放大" @click="zoomIn">+</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.csv-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

.state {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 13px;
  color: var(--text-faint);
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
  padding-bottom: 64px;
}

.grid {
  border-collapse: separate;
  border-spacing: 0;
  font-size: 12.5px;
  color: var(--text);
}

.grid th,
.grid td {
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  padding: 4px 8px;
  text-align: left;
  vertical-align: top;
  min-width: 80px;
  max-width: 420px;
  white-space: pre-wrap;
  word-break: break-word;
  box-sizing: border-box;
  font-weight: 400;
}

.colhead,
.rownum,
.corner {
  background: var(--bg-sunken);
  color: var(--text-faint);
  font-size: 11px;
  text-align: center;
  position: sticky;
  z-index: 3;
  white-space: nowrap;
}

.colhead {
  top: 0;
  border-bottom: 1px solid var(--border-strong);
}

.rownum {
  left: 0;
  width: 44px;
  border-right: 1px solid var(--border-strong);
}

.corner {
  top: 0;
  left: 0;
  z-index: 4;
  width: 44px;
}

.tools .info {
  font-family: var(--sans);
  min-width: auto;
  padding: 0 6px;
}
</style>
