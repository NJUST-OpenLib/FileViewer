<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { init } from 'pptx-preview'

const props = defineProps({
  bytes: { type: Object, required: true },
  file: { type: Object, default: null }
})

const scroller = ref(null)
const host = ref(null)
const status = ref('loading')
const failure = ref('')
const slides = ref(0)

let previewer = null
let width = 0
let destroyed = false
let resizeTimer = 0
let resizeObs = null

function measure() {
  const el = scroller.value
  if (!el) return { w: 960, h: 540 }
  const w = Math.min(1280, Math.max(320, el.clientWidth - 48))
  return { w, h: Math.round((w * 9) / 16) }
}

async function render(force = false) {
  const size = measure()
  if (!force && width && Math.abs(size.w - width) < 80) return
  width = size.w
  try {
    if (previewer) {
      previewer.destroy()
      previewer = null
    }
    if (host.value) host.value.innerHTML = ''
    previewer = init(host.value, { width: size.w, height: size.h, mode: 'list' })
    await previewer.preview(props.bytes.slice(0).buffer)
    if (destroyed) return
    slides.value = previewer.slideCount || 0
    if (!slides.value) {
      throw new Error('幻灯页数为 0，文件结构未被解析器识别')
    }
    status.value = 'ready'
  } catch (err) {
    status.value = 'error'
    failure.value = err && err.message ? err.message : '无法解析演示文稿'
  }
}

function onResize() {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    if (status.value === 'ready') render(false)
  }, 300)
}

onMounted(() => {
  render(true)
  resizeObs = new ResizeObserver(onResize)
  if (scroller.value) resizeObs.observe(scroller.value)
})

onBeforeUnmount(() => {
  destroyed = true
  clearTimeout(resizeTimer)
  if (resizeObs) resizeObs.disconnect()
  resizeObs = null
  if (previewer) {
    previewer.destroy()
    previewer = null
  }
  if (host.value) host.value.innerHTML = ''
})
</script>

<template>
  <div class="pptx-view">
    <div v-if="status === 'loading'" class="state">
      <div class="spinner" aria-hidden="true"></div>
      <p>正在解析幻灯片</p>
    </div>
    <div v-else-if="status === 'error'" class="state error">
      <p>无法渲染该演示文稿</p>
      <p class="detail">{{ failure }}</p>
      <p class="detail">文件可能已损坏，或使用了暂不支持的形状与动画。可点击右上角下载后在本机打开。</p>
    </div>

    <div ref="scroller" class="scroller">
      <div ref="host" class="host"></div>
    </div>

    <div v-if="status === 'ready'" class="tools">
      <span class="value info">共 {{ slides }} 页</span>
      <span class="sep"></span>
      <button type="button" @click="render(true)">适应宽度</button>
    </div>
  </div>
</template>

<style scoped>
.pptx-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
}

.scroller {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  background: var(--bg-sunken);
  scrollbar-width: thin;
}

.host {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 16px 0 48px;
}

.host :deep(.pptx-preview-wrapper) {
  background: transparent;
  overflow: hidden;
}

.host :deep(.pptx-preview-slide-wrapper) {
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16), 0 8px 24px rgba(0, 0, 0, 0.1);
  background: #fff;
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
  max-width: 540px;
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

.tools .info {
  font-family: var(--sans);
  min-width: auto;
  padding: 0 6px;
}
</style>
