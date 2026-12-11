<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import * as pdfjsLib from 'pdfjs-dist/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import { CONFIG } from '../lib/config.js'
import { onCommand, notifyState } from '../lib/bridge.js'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const props = defineProps({
  bytes: { type: Object, required: true },
  file: { type: Object, default: null }
})

const root = ref(null)
const scroller = ref(null)
const pagesEl = ref(null)
const searchInput = ref(null)

const scale = ref(1)
const baseWidth = ref(595)
const numPages = ref(0)
const totalPages = ref(0)
const current = ref(1)
const status = ref('loading')
const failure = ref('')
const zoomMode = ref('fit')
const narrow = ref(false)
const sidebar = ref('')
const searchOpen = ref(false)
const query = ref('')
const results = ref([])
const activeIndex = ref(-1)
const searching = ref(false)
const searchProgress = ref(0)
const outline = ref([])
const activeOutline = ref(0)

const HIGHLIGHT_SUPPORTED = typeof CSS !== 'undefined' && !!CSS.highlights && typeof window.Highlight === 'function'
const SEARCH_LIMIT = 200

const capped = computed(() => totalPages.value > numPages.value)
const zoomLabel = computed(() => Math.round(scale.value * 100) + '%')
const searchLabel = computed(() => {
  if (!query.value.trim()) return ''
  if (searching.value) return `搜索中 ${searchProgress.value}/${numPages.value}`
  if (!results.value.length) return '无结果'
  return `${activeIndex.value + 1} / ${results.value.length}`
})

let pdf = null
let observer = null
let destroyed = false
const records = []
let rendering = 0
const queue = []

/* ---------------- 尺寸与缩放 ---------------- */

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms))
  ])
}

function fitWidth() {
  const el = scroller.value
  const measured = el ? el.clientWidth : 0
  const available = measured > 200 ? measured : window.innerWidth || 800
  return Math.max(240, Math.round(available - 40))
}

function cssWidth() {
  return Math.max(120, Math.round(baseWidth.value * scale.value))
}

function clearRendered() {
  for (const rec of records) {
    rec.rendered = false
    rec.token = (rec.token || 0) + 1
    if (rec.textLayer) {
      rec.textLayer.remove()
      rec.textLayer = null
    }
  }
  clearHighlights()
}

function applyZoom(next, mode = 'manual') {
  const clamped = Math.min(2, Math.max(0.25, next))
  if (Math.abs(clamped - scale.value) < 0.001) return
  const anchorPage = current.value
  const changed = Math.abs(clamped - scale.value) >= 0.001
  scale.value = clamped
  zoomMode.value = mode
  if (changed) clearRendered()
  for (const rec of records) {
    rec.fitWidth = mode === 'fit'
    const width = Math.round(mode === 'fit' ? fitWidth() : cssWidth())
    rec.el.style.width = width + 'px'
    rec.el.style.height = Math.round(width * rec.aspect) + 'px'
  }
  if (changed) {
    const target = records[anchorPage - 1]
    if (target && scroller.value) scroller.value.scrollTop = Math.max(0, target.el.offsetTop - 12)
    renderPage(anchorPage, true)
    observeVisible()
  }
}

let lastFitWidth = 0
function applyFit(force = false) {
  const width = fitWidth()
  if (!force && lastFitWidth && Math.abs(width - lastFitWidth) < 24) return
  lastFitWidth = width
  const next = Math.min(2, Math.max(0.25, width / baseWidth.value))
  applyZoom(next, 'fit')
}

function zoomIn() {
  applyZoom(scale.value * 1.2)
}

function zoomOut() {
  applyZoom(scale.value / 1.2)
}

/* ---------------- 页面渲染 ---------------- */

async function renderPage(num, force = false) {
  const rec = records[num - 1]
  if (!rec || destroyed) return
  if (rec.rendered && !force) return
  if (rec.rendering) {
    if (force) rec.pending = true
    return
  }
  if (rendering >= 2) {
    if (!queue.includes(num)) queue.push(num)
    return
  }
  rec.rendering = true
  rendering++
  const token = rec.token || 0
  try {
    const page = await pdf.getPage(num)
    if (rec.token !== token) {
      if (!destroyed) setTimeout(() => renderPage(num, true), 16)
      return
    }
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
    await withTimeout(page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise, 20000, '页面渲染超时')
    if (destroyed) return
    if (rec.token !== token) {
      if (!destroyed) setTimeout(() => renderPage(num, true), 16)
      return
    }
    rec.rendered = true
    if (!window.location.search.includes('notext=1')) {
      await buildTextLayer(rec, page, page.getViewport({ scale: width / base.width }))
    }
    if (searchOpen.value && query.value.trim()) {
      highlightPage(rec)
    }
  } catch (err) {
    if (!destroyed) {
      const message = err && err.message ? err.message : '渲染失败'
      rec.el.dataset.error = message
      let node = rec.el.querySelector('.page-error')
      if (!node) {
        node = document.createElement('div')
        node.className = 'page-error'
        rec.el.append(node)
      }
      node.textContent = '该页渲染失败：' + message
    }
  } finally {
    rec.rendering = false
    rendering--
    if (rec.pending) {
      rec.pending = false
      renderPage(num, true)
    } else if (queue.length) {
      renderPage(queue.shift())
    }
  }
}

async function buildTextLayer(rec, page, viewport) {
  if (rec.textLayer) {
    rec.textLayer.remove()
    rec.textLayer = null
  }
  let content
  try {
    content = await page.getTextContent()
  } catch {
    return
  }
  const layer = document.createElement('div')
  layer.className = 'textLayer'
  layer.style.width = viewport.width + 'px'
  layer.style.height = viewport.height + 'px'
  const spans = []
  for (const item of content.items) {
    if (!item.str) continue
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform)
    const angle = Math.atan2(tx[1], tx[0])
    const fontHeight = Math.hypot(tx[2], tx[3])
    if (!fontHeight) continue
    const span = document.createElement('span')
    span.textContent = item.str
    span.style.left = tx[4] + 'px'
    span.style.top = tx[5] - fontHeight + 'px'
    span.style.fontSize = fontHeight + 'px'
    if (Math.abs(angle) > 0.001) {
      span.style.transform = `rotate(${angle}rad)`
      span.style.transformOrigin = '0 0'
    }
    layer.append(span)
    spans.push(span)
  }
  rec.el.append(layer)
  rec.textLayer = layer
  rec.spans = spans
  rec.text = spans.map((s) => s.textContent).join('')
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
    records.push({
      num: i,
      el: wrap,
      canvas,
      aspect: 1.414,
      rendered: false,
      rendering: false,
      token: 0,
      pending: false,
      fitWidth: zoomMode.value === 'fit',
      textLayer: null,
      spans: [],
      text: ''
    })
    observer.observe(wrap)
  }
  if (records.length) {
    records[0].el.style.marginTop = '16px'
    records[records.length - 1].el.style.marginBottom = '16px'
  }
}

function observeVisible() {
  if (!observer) return
  observer.disconnect()
  for (const rec of records) observer.observe(rec.el)
}

/* ---------------- 导航 ---------------- */

function goTo(num, smooth = false) {
  const page = Math.min(numPages.value, Math.max(1, Math.round(num) || 1))
  const rec = records[page - 1]
  if (!rec || !scroller.value) return
  scroller.value.scrollTo({ top: Math.max(0, rec.el.offsetTop - 12), behavior: smooth ? 'smooth' : 'auto' })
  current.value = page
  renderPage(page)
}

function onScroll() {
  const el = scroller.value
  if (!el || !records.length) return
  const top = el.scrollTop + 80
  let found = 1
  for (let i = 0; i < records.length; i++) {
    if (records[i].el.offsetTop <= top) found = i + 1
    else break
  }
  current.value = found
  updateActiveOutline()
}

let scrollRaf = 0
function scrollHandler() {
  if (scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    onScroll()
  })
}

/* ---------------- 文本搜索 ---------------- */

const pageTextCache = new Map()

async function pageText(num) {
  if (pageTextCache.has(num)) return pageTextCache.get(num)
  const page = await pdf.getPage(num)
  const content = await page.getTextContent()
  const text = content.items.map((item) => item.str || '').join('')
  pageTextCache.set(num, text)
  return text
}

let searchToken = 0

async function runSearch(raw) {
  const text = String(raw || '').trim()
  const token = ++searchToken
  results.value = []
  activeIndex.value = -1
  clearHighlights()
  if (!text || !pdf) {
    searching.value = false
    return
  }
  searching.value = true
  searchProgress.value = 0
  const needle = text.toLowerCase()
  const limit = Math.min(numPages.value, SEARCH_LIMIT)
  const found = []
  for (let num = 1; num <= limit; num++) {
    if (token !== searchToken || destroyed) return
    try {
      const haystack = (await pageText(num)).toLowerCase()
      let index = haystack.indexOf(needle)
      while (index !== -1) {
        found.push({ page: num, offset: index })
        index = haystack.indexOf(needle, index + needle.length)
      }
    } catch {
      /* 单页文本读取失败时跳过 */
    }
    searchProgress.value = num
    if (found.length > 500) break
  }
  if (token !== searchToken) return
  searching.value = false
  results.value = found
  if (found.length) focusResult(0)
}

function focusResult(index) {
  if (!results.value.length) return
  const total = results.value.length
  activeIndex.value = (index + total) % total
  const hit = results.value[activeIndex.value]
  goTo(hit.page)
  scrollToMatch(hit)
}

async function scrollToMatch(hit) {
  const rec = records[hit.page - 1]
  if (!rec) return
  if (!rec.rendered) await renderPage(hit.page, true)
  highlightPage(rec, hit.offset)
  const range = rec.ranges && rec.ranges.find((r) => r.start === hit.offset)
  if (range && range.range) {
    const rect = range.range.getBoundingClientRect()
    const scrollerRect = scroller.value.getBoundingClientRect()
    if (rect.top < scrollerRect.top + 40 || rect.bottom > scrollerRect.bottom - 40) {
      scroller.value.scrollTo({
        top: scroller.value.scrollTop + rect.top - scrollerRect.top - scrollerRect.height / 3,
        behavior: 'smooth'
      })
    }
  }
}

function buildRanges(rec, needle) {
  const spans = rec.spans || []
  if (!spans.length) return []
  const lengths = spans.map((s) => s.textContent.length)
  const ranges = []
  const haystack = rec.text.toLowerCase()
  let index = haystack.indexOf(needle)
  while (index !== -1) {
    const range = createRange(spans, lengths, index, index + needle.length)
    if (range) ranges.push({ start: index, range })
    index = haystack.indexOf(needle, index + needle.length)
  }
  rec.ranges = ranges
  return ranges
}

function createRange(spans, lengths, start, end) {
  let offset = 0
  let startNode = null
  let startOffset = 0
  let endNode = null
  let endOffset = 0
  for (let i = 0; i < spans.length; i++) {
    const len = lengths[i]
    if (!startNode && start < offset + len) {
      startNode = spans[i]
      startOffset = start - offset
    }
    if (end <= offset + len) {
      endNode = spans[i]
      endOffset = end - offset
      break
    }
    offset += len
  }
  if (!startNode || !endNode) return null
  try {
    const range = document.createRange()
    range.setStart(startNode, Math.min(startOffset, startNode.textContent.length))
    range.setEnd(endNode, Math.min(endOffset, endNode.textContent.length))
    return range
  } catch {
    return null
  }
}

function highlightPage(rec, activeStart) {
  if (!HIGHLIGHT_SUPPORTED) return
  const needle = query.value.trim().toLowerCase()
  if (!needle) return
  const ranges = buildRanges(rec, needle)
  clearHighlights()
  if (ranges.length) {
    CSS.highlights.set('fv-search', new Highlight(...ranges.map((r) => r.range)))
  }
  const active = activeStart === undefined
    ? ranges[results.value[activeIndex.value] ? results.value[activeIndex.value].offset : -1]
    : ranges.find((r) => r.start === activeStart)
  if (active) CSS.highlights.set('fv-current', new Highlight(active.range))
}

function clearHighlights() {
  if (!HIGHLIGHT_SUPPORTED) return
  CSS.highlights.delete('fv-search')
  CSS.highlights.delete('fv-current')
}

function step(delta) {
  if (!results.value.length) return
  focusResult(activeIndex.value + delta)
}

function openSearch() {
  searchOpen.value = true
  nextTick(() => {
    if (searchInput.value) {
      searchInput.value.focus()
      searchInput.value.select()
    }
  })
}

function closeSearch() {
  searchOpen.value = false
  query.value = ''
  results.value = []
  activeIndex.value = -1
  searchToken++
  searching.value = false
  clearHighlights()
}

function onQueryInput() {
  if (!query.value.trim()) {
    results.value = []
    activeIndex.value = -1
    clearHighlights()
    return
  }
  clearTimeout(queryTimer)
  queryTimer = setTimeout(() => runSearch(query.value), 320)
}

let queryTimer = 0

/* ---------------- 大纲与缩略图 ---------------- */

async function loadOutline() {
  try {
    const raw = await pdf.getOutline()
    if (!raw || !raw.length) {
      outline.value = []
      return
    }
    const flat = []
    const walk = async (items, depth) => {
      for (const item of items) {
        if (flat.length >= 500) return
        let page = 0
        try {
          const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest
          if (dest && dest[0]) page = (await pdf.getPageIndex(dest[0])) + 1
        } catch {
          page = 0
        }
        flat.push({ title: item.title || '(无标题)', depth, page })
        if (item.items && item.items.length) await walk(item.items, depth + 1)
      }
    }
    await walk(raw, 0)
    outline.value = flat
  } catch {
    outline.value = []
  }
}

function toggleSidebar(name) {
  sidebar.value = sidebar.value === name ? '' : name
  if (sidebar.value === 'thumbs') nextTick(renderThumbs)
}

function updateActiveOutline() {
  if (!outline.value.length) return
  let index = 0
  for (let i = 0; i < outline.value.length; i++) {
    const item = outline.value[i]
    if (item.page && item.page <= current.value) index = i
  }
  activeOutline.value = index
}

let thumbObserver = null

function renderThumbs() {
  const host = root.value ? root.value.querySelector('.thumbs') : null
  if (!host) return
  if (thumbObserver) thumbObserver.disconnect()
  thumbObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const num = Number(entry.target.dataset.page)
        drawThumb(entry.target, num)
        thumbObserver.unobserve(entry.target)
      }
    },
    { root: host, rootMargin: '200px 0px' }
  )
  host.querySelectorAll('.thumb').forEach((node) => thumbObserver.observe(node))
}

async function drawThumb(node, num) {
  if (!pdf || node.dataset.drawn) return
  node.dataset.drawn = '1'
  try {
    const page = await pdf.getPage(num)
    const base = page.getViewport({ scale: 1 })
    const width = 108
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const viewport = page.getViewport({ scale: (width / base.width) * ratio })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(viewport.width)
    canvas.height = Math.floor(viewport.height)
    canvas.style.width = width + 'px'
    canvas.style.height = Math.round(width * (base.height / base.width)) + 'px'
    node.prepend(canvas)
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
  } catch {
    node.dataset.error = '1'
  }
}

/* ---------------- 生命周期与外部事件 ---------------- */

function onKey(e) {
  if (e.target && /input|textarea/i.test(e.target.tagName)) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
    e.preventDefault()
    openSearch()
    return
  }
  if (e.key === 'Escape' && searchOpen.value) {
    closeSearch()
    return
  }
  if (e.key === 'ArrowRight' || e.key === 'PageDown') goTo(current.value + 1)
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') goTo(current.value - 1)
  else if (e.key === '+' || e.key === '=') zoomIn()
  else if (e.key === '-') zoomOut()
}

let resizeTimer = 0
let resizeObs = null
function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (scroller.value) narrow.value = scroller.value.clientWidth < 900
    if (zoomMode.value === 'fit') applyFit()
  }, 120)
}

function emitState() {
  notifyState({
    kind: 'pdf',
    page: current.value,
    pages: numPages.value,
    zoom: Math.round(scale.value * 100) / 100,
    query: query.value,
    matches: results.value.length,
    activeMatch: activeIndex.value,
    pixel: records[current.value - 1] ? records[current.value - 1].pixel || '' : '',
    stage: records[current.value - 1] ? records[current.value - 1].stage || '' : '',
    retries: records[current.value - 1] ? records[current.value - 1].retries || 0 : 0,
    stage: records[current.value - 1] ? records[current.value - 1].stage || '' : ''
  })
}

watch([current, scale], () => emitState())

let offCommand = null

onMounted(async () => {
  const el = scroller.value
  narrow.value = el.clientWidth < 900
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
    requestAnimationFrame(() => applyFit(true))
    setTimeout(() => applyFit(true), 240)
    window.addEventListener('keydown', onKey)
    loadOutline()
    emitState()

    offCommand = onCommand((action, payload) => {
      if (action === 'goto') goTo(Number(payload.page) || 1, true)
      else if (action === 'next') goTo(current.value + 1, true)
      else if (action === 'prev') goTo(current.value - 1, true)
      else if (action === 'zoom') {
        if (typeof payload.zoom === 'number') applyZoom(payload.zoom)
        else applyZoom(scale.value * (Number(payload.delta) > 0 ? 1.2 : 0.83))
      } else if (action === 'fit') applyFit()
      else if (action === 'search') {
        openSearch()
        query.value = String(payload.query || '')
        runSearch(query.value)
      } else if (action === 'clearSearch') closeSearch()
      else if (action === 'toggleOutline') toggleSidebar('outline')
      else if (action === 'getState') emitState()
    })
  } catch (err) {
    status.value = 'error'
    failure.value = err && err.message ? err.message : '无法解析 PDF'
  }
})

onBeforeUnmount(() => {
  destroyed = true
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('resize', onResize)
  clearTimeout(resizeTimer)
  clearTimeout(queryTimer)
  if (offCommand) offCommand()
  if (resizeObs) resizeObs.disconnect()
  resizeObs = null
  if (thumbObserver) thumbObserver.disconnect()
  if (scroller.value) scroller.value.removeEventListener('scroll', scrollHandler)
  if (observer) observer.disconnect()
  clearHighlights()
  if (pdf) pdf.destroy()
  pdf = null
})
</script>

<template>
  <div ref="root" class="pdf">
    <div v-if="status === 'loading'" class="pdf-state">正在解析 PDF</div>
    <div v-else-if="status === 'error'" class="pdf-state error">{{ failure }}</div>
    <div v-else-if="capped" class="pdf-capped">
      文档共 {{ totalPages }} 页，当前仅渲染前 {{ numPages }} 页。完整内容请下载后查看。
    </div>

    <div class="pdf-body">
      <aside v-if="sidebar && status === 'ready'" class="sidebar" :class="{ overlay: narrow }">
        <div class="side-head">
          <button type="button" :class="{ active: sidebar === 'outline' }" @click="sidebar = 'outline'">目录</button>
          <button type="button" :class="{ active: sidebar === 'thumbs' }" @click="sidebar = 'thumbs'">缩略图</button>
          <button type="button" class="close" title="关闭" @click="sidebar = ''">关闭</button>
        </div>
        <div v-if="sidebar === 'outline'" class="outline">
          <p v-if="!outline.length" class="side-empty">该文件没有目录信息</p>
          <button
            v-for="(item, index) in outline"
            :key="index"
            type="button"
            class="outline-item"
            :class="{ active: index === activeOutline, disabled: !item.page }"
            :style="{ paddingLeft: 12 + item.depth * 14 + 'px' }"
            @click="item.page && goTo(item.page, true)"
          >
            <span class="title">{{ item.title }}</span>
            <span v-if="item.page" class="page">{{ item.page }}</span>
          </button>
        </div>
        <div v-else class="thumbs">
          <button
            v-for="n in numPages"
            :key="n"
            type="button"
            class="thumb"
            :class="{ active: n === current }"
            :data-page="n"
            @click="goTo(n, true)"
          >
            <span class="thumb-no">{{ n }}</span>
          </button>
        </div>
        <div v-if="narrow" class="side-backdrop" @click="sidebar = ''"></div>
      </aside>

      <div ref="scroller" class="scroller">
        <div class="searchbar" v-if="searchOpen">
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            placeholder="在文档中搜索"
            aria-label="在文档中搜索"
            @input="onQueryInput"
            @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)"
            @keydown.esc.prevent="closeSearch"
          />
          <span class="count">{{ searchLabel }}</span>
          <button type="button" title="上一个" :disabled="!results.length" @click="step(-1)">上一个</button>
          <button type="button" title="下一个" :disabled="!results.length" @click="step(1)">下一个</button>
          <button type="button" @click="closeSearch">关闭</button>
        </div>
        <div ref="pagesEl" class="pages"></div>
      </div>
    </div>

    <div v-if="status === 'ready'" class="tools">
      <button type="button" :class="{ active: sidebar === 'outline' }" @click="toggleSidebar('outline')">目录</button>
      <button type="button" :class="{ active: sidebar === 'thumbs' }" @click="toggleSidebar('thumbs')">缩略图</button>
      <span class="sep"></span>
      <button type="button" title="上一页" :disabled="current <= 1" @click="goTo(current - 1)">上一页</button>
      <span class="value">{{ current }} / {{ numPages }}</span>
      <button type="button" title="下一页" :disabled="current >= numPages" @click="goTo(current + 1)">下一页</button>
      <span class="sep"></span>
      <button type="button" title="缩小" @click="zoomOut">-</button>
      <span class="value">{{ zoomLabel }}</span>
      <button type="button" title="放大" @click="zoomIn">+</button>
      <button type="button" title="适应宽度" :class="{ active: zoomMode === 'fit' }" @click="applyFit">适应宽度</button>
      <span class="sep"></span>
      <button type="button" :class="{ active: searchOpen }" @click="searchOpen ? closeSearch() : openSearch()">搜索</button>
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

.pdf-body {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
}

.scroller {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  scrollbar-gutter: stable;
  background: var(--bg-sunken);
  scrollbar-width: thin;
  position: relative;
}

.pages {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-bottom: 56px;
}

.pages :deep(.pdf-page) {
  margin: 6px 0;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14), 0 8px 20px rgba(0, 0, 0, 0.08);
  border-radius: 2px;
  overflow: hidden;
  flex: none;
  position: relative;
}

.pages :deep(.pdf-page canvas) {
  display: block;
}

.pages :deep(.page-error) {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  font-size: 12px;
  color: var(--danger);
  text-align: center;
  background: var(--bg-elevated);
}

.pages :deep(.textLayer) {
  position: absolute;
  left: 0;
  top: 0;
  overflow: hidden;
  line-height: 1;
  text-align: initial;
  text-size-adjust: none;
  forced-color-adjust: none;
  transform-origin: 0 0;
  z-index: 2;
}

.pages :deep(.textLayer span) {
  color: transparent;
  position: absolute;
  white-space: pre;
  cursor: text;
  transform-origin: 0 0;
}

.pages :deep(.textLayer span::selection) {
  background: rgba(47, 111, 235, 0.28);
}

.pages :deep(::highlight(fv-search)) {
  background: rgba(255, 205, 0, 0.42);
}

.pages :deep(::highlight(fv-current)) {
  background: rgba(255, 138, 0, 0.62);
}

.sidebar {
  flex: none;
  width: 244px;
  border-right: 1px solid var(--border);
  background: var(--bg-elevated);
  display: flex;
  flex-direction: column;
  min-height: 0;
  position: relative;
  z-index: 6;
}

.sidebar.overlay {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  box-shadow: 12px 0 32px rgba(16, 22, 34, 0.16);
}

.side-head {
  flex: none;
  display: flex;
  gap: 4px;
  padding: 8px;
  border-bottom: 1px solid var(--border);
}

.side-head button {
  flex: 1;
  height: 26px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  font-size: 12px;
  color: var(--text-dim);
  cursor: pointer;
}

.side-head button.active {
  background: var(--accent-soft);
  color: var(--accent);
}

.side-head .close {
  flex: none;
  padding: 0 8px;
}

.outline,
.thumbs {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 6px 0 16px;
  scrollbar-width: thin;
}

.outline-item {
  display: flex;
  width: 100%;
  align-items: baseline;
  gap: 8px;
  border: 0;
  background: transparent;
  text-align: left;
  padding: 5px 12px;
  font-size: 12.5px;
  color: var(--text);
  cursor: pointer;
  line-height: 1.45;
}

.outline-item:hover {
  background: var(--bg-sunken);
}

.outline-item.active {
  color: var(--accent);
  background: var(--accent-soft);
}

.outline-item.disabled {
  color: var(--text-faint);
  cursor: default;
}

.outline-item .title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
}

.outline-item .page {
  flex: none;
  font-size: 11px;
  color: var(--text-faint);
  font-family: var(--mono);
}

.side-empty {
  margin: 16px 12px;
  font-size: 12px;
  color: var(--text-faint);
}

.thumb {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  padding: 8px 12px;
  cursor: pointer;
  position: relative;
}

.thumb canvas {
  display: block;
  margin: 0 auto;
  box-shadow: 0 1px 4px rgba(16, 22, 34, 0.18);
  border-radius: 2px;
  background: #fff;
}

.thumb-no {
  display: block;
  text-align: center;
  font-size: 11px;
  color: var(--text-faint);
  margin-top: 4px;
}

.thumb.active canvas {
  outline: 2px solid var(--accent);
}

.side-backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: rgba(16, 22, 34, 0.28);
}

.searchbar {
  position: sticky;
  top: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}

.searchbar input {
  flex: 1;
  min-width: 120px;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
  font-size: 13px;
}

.searchbar input:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.searchbar .count {
  font-size: 12px;
  color: var(--text-faint);
  font-family: var(--mono);
  min-width: 72px;
  text-align: center;
}

.searchbar button {
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--bg-elevated);
  font-size: 12px;
  color: var(--text-dim);
  cursor: pointer;
}

.searchbar button:disabled {
  opacity: 0.45;
  cursor: default;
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
