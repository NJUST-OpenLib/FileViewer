<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import { CONFIG } from '../lib/config.js'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const props = defineProps({
  bytes: { type: Object, required: true },
  file: { type: Object, default: null }
})

const scroller = ref(null)
const pagesEl = ref(null)
const scale = ref(1)
const baseWidth = ref(595)
const numPages = ref(0)
const totalPages = ref(0)
const current = ref(1)
const status = ref('loading')
const failure = ref('')
const zoomMode = ref('fit')

const capped = computed(() => totalPages.value > numPages.value)

let pdf = null
let observer = null
let destroyed = false
const records = []
let rendering = 0
const queue = []

const zoomLabel = computed(() => Math.round(scale.value * 100) + '%')

function cssWidth() {
  return Math.max(120, Math.round(baseWidth.value * scale.value))
}

async function renderPage(num, force = false) {
  const rec = records[num - 1]
  if (!rec || destroyed) return
  if (rec.rendered && !force) return
  if (rec.rendering) return
  if (rendering >= 2) {
    if (!queue.includes(num)) queue.push(num)
    return
  }
  rec.rendering = true
  rendering++
  try {
    const page = await pdf.getPage(num)
    if (destroyed) return
    const base = page.getViewport({ scale: 1 })
    rec.aspect = base.height / base.width
    const width = cssWidth()
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const viewport = page.getViewport({ scale: (width / base.width) * ratio })
    const canvas = rec.canvas
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    canvas.style.width = width + 'px'
    canvas.style.height = Math.round(width * rec.aspect) + 'px'
    rec.el.style.width = width + 'px'
    rec.el.style.height = Math.round(width * rec.aspect) + 'px'
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
    rec.rendered = true
  } catch (err) {
    if (!destroyed) rec.el.dataset.error = err && err.message ? err.message : '渲染失败'
  } finally {
    rec.rendering = false
    rendering--
    if (queue.length) {
      const next = queue.shift()
      renderPage(next)
    }
  }
}

function fitWidth() {
  const el = scroller.value
  const measured = el ? el.clientWidth : 0
  // 首次挂载时容器宽度可能还是 0，退回窗口宽度，避免把页面渲染成最小值
  const available = measured > 200 ? measured : (window.innerWidth || 800)
  return Math.max(240, Math.round(available - 40))
}

function clearRendered() {
  for (const rec of records) {
    rec.rendered = false
    rec.canvas.width = 0
    rec.canvas.height = 0
    rec.el.style.width = ''
    rec.el.style.height = ''
  }
}

function applyZoom(next, mode = 'manual') {
  const clamped = Math.min(2, Math.max(0.25, next))
  if (Math.abs(clamped - scale.value) < 0.001) return
  const el = scroller.value
  const anchorPage = current.value
  scale.value = clamped
  zoomMode.value = mode
  clearRendered()
  for (const rec of records) {
    rec.fitWidth = mode === 'fit'
    const width = Math.round(rec.fitWidth ? fitWidth() : cssWidth())
    rec.el.style.width = width + 'px'
    rec.el.style.height = Math.round(width * rec.aspect) + 'px'
  }
  if (el) {
    const target = records[anchorPage - 1]
    if (target) el.scrollTop = target.el.offsetTop - 12
  }
  renderPage(anchorPage, true)
  observeVisible()
}

function applyFit() {
  const next = Math.min(2, Math.max(0.25, fitWidth() / baseWidth.value))
  applyZoom(next, 'fit')
}

function zoomIn() {
  applyZoom(scale.value * 1.2)
}

function zoomOut() {
  applyZoom(scale.value / 1.2)
}

function zoomFit() {
  applyFit()
}

function goTo(num) {
  const page = Math.min(numPages.value, Math.max(1, num))
  const rec = records[page - 1]
  if (!rec) return
  scroller.value.scrollTop = Math.max(0, rec.el.offsetTop - 12)
  current.value = page
}

function onScroll() {
  const el = scroller.value
  if (!el || !records.length) return
  const top = el.scrollTop + 80
  let found = 1
  for (let i = 0; i < records.length; i++) {
    const rec = records[i]
    if (rec.el.offsetTop <= top) found = i + 1
    else break
  }
  current.value = found
}

let scrollRaf = 0
function scrollHandler() {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    onScroll()
  })
}

function buildPages() {
  const host = pagesEl.value
  host.innerHTML = ''
  records.length = 0
  for (let i = 1; i <= numPages.value; i++) {
    const wrap = document.createElement('div')
    wrap.className = 'pdf-page'
    wrap.dataset.page = String(i)
    const canvas = document.createElement('canvas')
    wrap.appendChild(canvas)
    host.appendChild(wrap)
    const rec = {
      num: i,
      el: wrap,
      canvas,
      aspect: 1.414,
      rendered: false,
      rendering: false,
      fitWidth: zoomMode.value === 'fit'
    }
    records.push(rec)
    observer.observe(wrap)
  }
  if (records.length) {
    const first = records[0]
    first.el.style.marginTop = '16px'
    records[records.length - 1].el.style.marginBottom = '16px'
  }
}

function observeVisible() {
  if (!observer) return
  observer.disconnect()
  for (const rec of records) observer.observe(rec.el)
}

onMounted(async () => {
  const el = scroller.value
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const num = Number(entry.target.dataset.page)
        const rec = records[num - 1]
        if (rec && !rec.rendered) renderPage(num)
      }
    },
    { root: el, rootMargin: '600px 0px', threshold: 0 }
  )

  try {
    const task = pdfjsLib.getDocument({ data: props.bytes.slice(0) })
    pdf = await task.promise
    if (destroyed) return
    numPages.value = Math.min(pdf.numPages, CONFIG.maxPdfPages)
    totalPages.value = pdf.numPages
    const firstPage = await pdf.getPage(1)
    baseWidth.value = firstPage.getViewport({ scale: 1 }).width
    scale.value = Math.min(2, Math.max(0.25, fitWidth() / baseWidth.value))
    zoomMode.value = 'fit'
    buildPages()
    status.value = 'ready'
    el.addEventListener('scroll', scrollHandler, { passive: true })
    window.addEventListener('resize', onResize)
    resizeObs = new ResizeObserver(onResize)
    resizeObs.observe(el)
    renderPage(1)
    requestAnimationFrame(applyFit)
    setTimeout(applyFit, 240)
    window.addEventListener('keydown', onKey)
  } catch (err) {
    status.value = 'error'
    failure.value = err && err.message ? err.message : '无法解析 PDF'
  }
})

function onKey(e) {
  if (e.target && /input|textarea/i.test(e.target.tagName)) return
  if (e.key === 'ArrowRight' || e.key === 'PageDown') {
    goTo(current.value + 1)
  } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
    goTo(current.value - 1)
  }
}

let resizeTimer = 0
let resizeObs = null
function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (zoomMode.value === 'fit') applyFit()
  }, 120)
}

onBeforeUnmount(() => {
  destroyed = true
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  clearTimeout(resizeTimer)
  if (resizeObs) resizeObs.disconnect()
  resizeObs = null
  if (scroller.value) scroller.value.removeEventListener('scroll', scrollHandler)
  if (observer) observer.disconnect()
  if (pdf) pdf.destroy()
  pdf = null
})
</script>

<template>
  <div class="pdf">
    <div v-if="status === 'loading'" class="pdf-state">正在解析 PDF</div>
    <div v-else-if="status === 'error'" class="pdf-state error">{{ failure }}</div>
    <div v-else-if="capped" class="pdf-capped">
      文档共 {{ totalPages }} 页，当前仅渲染前 {{ numPages }} 页。完整内容请下载后查看。
    </div>

    <div ref="scroller" class="scroller">
      <div ref="pagesEl" class="pages"></div>
    </div>

    <div v-if="status === 'ready'" class="tools">
      <button type="button" title="上一页" :disabled="current <= 1" @click="goTo(current - 1)">上一页</button>
      <span class="value">{{ current }} / {{ numPages }}</span>
      <button type="button" title="下一页" :disabled="current >= numPages" @click="goTo(current + 1)">下一页</button>
      <span class="sep"></span>
      <button type="button" title="缩小" @click="zoomOut">-</button>
      <span class="value">{{ zoomLabel }}</span>
      <button type="button" title="放大" @click="zoomIn">+</button>
      <button type="button" title="适应宽度" :class="{ active: zoomMode === 'fit' }" @click="zoomFit">适应宽度</button>
    </div>
  </div>
</template>

<style scoped>
.pdf {
  height: 100%;
  width: 100%;
  min-width: 0;
  position: relative;
  display: flex;
  flex-direction: column;
}

.scroller {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: var(--bg-sunken);
  scrollbar-width: thin;
}

.pages {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-bottom: 40px;
}

.pages :deep(.pdf-page) {
  margin: 6px 0;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14), 0 8px 20px rgba(0, 0, 0, 0.08);
  border-radius: 2px;
  overflow: hidden;
  flex: none;
}

.pages :deep(.pdf-page canvas) {
  display: block;
}

.pdf-state {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 13px;
  color: var(--text-faint);
  background: var(--bg-sunken);
  z-index: 2;
}

.error {
  color: var(--danger);
}

.pdf-capped {
  flex: none;
  padding: 6px 14px;
  font-size: 12px;
  color: #8a5b00;
  background: #fdf3d8;
  border-bottom: 1px solid #f0e0b6;
}

.tools button.active {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
