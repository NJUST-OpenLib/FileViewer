<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { renderAsync } from 'docx-preview'

const props = defineProps({
  bytes: { type: Object, required: true },
  file: { type: Object, default: null }
})

const scroller = ref(null)
const host = ref(null)
const status = ref('loading')
const failure = ref('')
const zoom = ref(1)
const mode = ref('fit')
const baseWidth = ref(0)
let wrapper = null
let resizeTimer = 0
let resizeObs = null
let destroyed = false

function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (mode.value === 'fit') applyZoom(fitZoom(), 'fit')
  }, 120)
}

const zoomLabel = computed(() => Math.round(zoom.value * 100) + '%')

function fitZoom() {
  const el = scroller.value
  if (!el || !baseWidth.value) return 1
  const measured = el.clientWidth
  const available = measured > 200 ? measured : (window.innerWidth || 800)
  return Math.min(2, Math.max(0.3, (available - 48) / baseWidth.value))
}

function applyZoom(value, nextMode = 'manual') {
  zoom.value = Math.min(2.5, Math.max(0.25, value))
  mode.value = nextMode
  if (wrapper) wrapper.style.zoom = String(zoom.value)
}

function zoomIn() {
  applyZoom(zoom.value + 0.1)
}

function zoomOut() {
  applyZoom(zoom.value - 0.1)
}

function zoomFit() {
  applyZoom(fitZoom(), 'fit')
}

onMounted(async () => {
  try {
    const data = new Blob([props.bytes])
    await renderAsync(data, host.value, null, {
      className: 'docx',
      inWrapper: true,
      breakPages: true,
      ignoreLastRenderedPageBreak: true,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true
    })
    if (destroyed) return
    wrapper = host.value.querySelector('.docx-wrapper')
    if (wrapper) wrapper.style.zoom = String(zoom.value)
    const section = host.value.querySelector('section.docx')
    if (section) {
      baseWidth.value = section.getBoundingClientRect().width
      applyZoom(fitZoom(), 'fit')
    }
    status.value = 'ready'
    window.addEventListener('resize', onResize)
    resizeObs = new ResizeObserver(onResize)
    resizeObs.observe(scroller.value)
  } catch (err) {
    status.value = 'error'
    failure.value = err && err.message ? err.message : '无法解析文档'
  }
})

onBeforeUnmount(() => {
  destroyed = true
  window.removeEventListener('resize', onResize)
  clearTimeout(resizeTimer)
  if (resizeObs) resizeObs.disconnect()
  resizeObs = null
  if (host.value) host.value.innerHTML = ''
})
</script>

<template>
  <div class="docx-view">
    <div v-if="status === 'loading'" class="state">
      <div class="spinner" aria-hidden="true"></div>
      <p>正在排版文档</p>
    </div>
    <div v-else-if="status === 'error'" class="state error">
      <p>无法渲染该文档</p>
      <p class="detail">{{ failure }}</p>
      <p class="detail">文件可能已损坏，或包含 docx-preview 暂不支持的内部结构。可点击右上角下载后在本机打开。</p>
    </div>

    <div ref="scroller" class="scroller">
      <div ref="host" class="host"></div>
    </div>

    <div v-if="status === 'ready'" class="tools">
      <button type="button" title="缩小" @click="zoomOut">-</button>
      <span class="value">{{ zoomLabel }}</span>
      <button type="button" title="放大" @click="zoomIn">+</button>
      <span class="sep"></span>
      <button type="button" :class="{ active: mode === 'fit' }" @click="zoomFit">适应宽度</button>
    </div>
  </div>
</template>

<style scoped>
.docx-view {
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

.host {
  padding: 8px 0 40px;
}

.host :deep(.docx-wrapper) {
  background: transparent;
  padding: 12px 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.host :deep(.docx-wrapper > section.docx) {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14), 0 8px 20px rgba(0, 0, 0, 0.08);
  margin: 0;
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
  max-width: 520px;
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

.tools button.active {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
