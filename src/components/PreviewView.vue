<script setup>
import { ref, computed, shallowRef, defineAsyncComponent, onBeforeUnmount } from 'vue'
import { loadFile, LoadError, normalizeUrl, nameFromUrl, makeBlobUrl } from '../lib/fetchFile.js'
import { detectType } from '../lib/detect.js'
import { humanSize, humanTime } from '../lib/format.js'
import { onCommand, notifyReady, notifyError } from '../lib/bridge.js'

const props = defineProps({
  url: { type: String, default: '' },
  name: { type: String, default: '' },
  proxy: { type: String, default: '' },
  embed: { type: Boolean, default: false }
})

const emit = defineEmits(['home', 'open'])

const PdfViewer = defineAsyncComponent(() => import('../renderers/PdfViewer.vue'))
const DocxViewer = defineAsyncComponent(() => import('../renderers/DocxViewer.vue'))
const SheetViewer = defineAsyncComponent(() => import('../renderers/SheetViewer.vue'))
const PptxViewer = defineAsyncComponent(() => import('../renderers/PptxViewer.vue'))
const MarkdownViewer = defineAsyncComponent(() => import('../renderers/MarkdownViewer.vue'))
const CodeViewer = defineAsyncComponent(() => import('../renderers/CodeViewer.vue'))
const CsvViewer = defineAsyncComponent(() => import('../renderers/CsvViewer.vue'))
const MediaViewer = defineAsyncComponent(() => import('../renderers/MediaViewer.vue'))
const HtmlViewer = defineAsyncComponent(() => import('../renderers/HtmlViewer.vue'))
const UnsupportedView = defineAsyncComponent(() => import('../renderers/UnsupportedView.vue'))

const COMPONENTS = {
  pdf: PdfViewer,
  docx: DocxViewer,
  xlsx: SheetViewer,
  pptx: PptxViewer,
  csv: CsvViewer,
  text: CodeViewer,
  json: CodeViewer,
  markdown: MarkdownViewer,
  image: MediaViewer,
  svg: MediaViewer,
  video: MediaViewer,
  audio: MediaViewer,
  html: HtmlViewer,
  ole: UnsupportedView,
  archive: UnsupportedView,
  binary: UnsupportedView,
  unknown: UnsupportedView
}

const state = ref('idle')
const file = shallowRef(null)
const error = ref(null)
const progress = ref({ loaded: 0, total: 0 })
const input = ref('')
const inputError = ref('')
const toast = ref('')
let controller = null
let toastTimer = 0

const displayName = computed(() => {
  if (file.value && file.value.name) return file.value.name
  const fromQuery = props.name || nameFromUrl(props.url)
  if (fromQuery) return fromQuery
  return '文件预览'
})

const viewer = computed(() => (file.value ? COMPONENTS[file.value.kind] || UnsupportedView : null))

const percent = computed(() => {
  const { loaded, total } = progress.value
  if (!total) return 0
  return Math.min(100, Math.round((loaded / total) * 100))
})

const showBar = computed(() => state.value === 'loading')

function showToast(text) {
  toast.value = text
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), 1800)
}

async function run(url, { useCache = true } = {}) {
  if (!url) {
    state.value = 'error'
    error.value = new LoadError('缺少 url 参数', 'no-url', '')
    return
  }
  if (controller) controller.abort()
  controller = new AbortController()
  state.value = 'loading'
  error.value = null
  file.value = null
  progress.value = { loaded: 0, total: 0 }

  try {
    const res = await loadFile(url, {
      onProgress: (loaded, total) => {
        progress.value = { loaded, total }
      },
      signal: controller.signal,
      proxyPrefix: props.proxy,
      useCache
    })
    const name = props.name || res.filename || nameFromUrl(url) || '未命名文件'
    const type = detectType(res.bytes, name, res.contentType)
    file.value = {
      bytes: res.bytes,
      name,
      kind: type.kind,
      label: type.label,
      size: res.size,
      contentType: res.contentType,
      finalUrl: res.finalUrl,
      viaProxy: res.viaProxy,
      elapsed: res.elapsed,
      source: url
    }
    state.value = 'ready'
    document.title = name + ' - 文件预览'
    notifyReady({ name, kind: type.kind, label: type.label, size: res.size })
  } catch (err) {
    if (err && err.code === 'cancelled') return
    error.value = err instanceof LoadError ? err : new LoadError('读取失败', 'unknown', String(err))
    state.value = 'error'
    notifyError({ message: error.value.message, code: error.value.code })
  }
}

function reload() {
  run(props.url, { useCache: false })
}

function download() {
  if (!file.value) return
  const url = makeBlobUrl(file.value.bytes, file.value.contentType || 'application/octet-stream')
  const a = document.createElement('a')
  a.href = url
  a.download = file.value.name || 'download'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href)
    showToast('链接已复制')
  } catch {
    showToast('复制失败，请手动复制地址栏')
  }
}

function openRaw() {
  if (!file.value) return
  window.open(file.value.finalUrl || props.url, '_blank', 'noopener')
}

function submitInput() {
  const url = normalizeUrl(input.value)
  if (!url) {
    inputError.value = '请输入有效的 http 或 https 地址'
    return
  }
  inputError.value = ''
  emit('open', url)
}

const offCommand = onCommand((action) => {
  if (action === 'download') download()
  else if (action === 'reload') reload()
})

onBeforeUnmount(() => {
  if (controller) controller.abort()
  clearTimeout(toastTimer)
  offCommand()
})

run(props.url)
</script>

<template>
  <div class="preview" :class="{ embed }">
    <header class="bar">
      <button v-if="!embed" class="home-btn" type="button" title="返回首页" @click="emit('home')">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path
            d="M3 9.5 10 3l7 6.5V17a1 1 0 0 1-1 1h-4v-5H10v5H5a1 1 0 0 1-1-1z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
        </svg>
      </button>

      <div class="info">
        <div class="name" :title="displayName">{{ displayName }}</div>
        <div class="meta">
          <span v-if="file" class="badge">{{ file.label }}</span>
          <span v-if="file">{{ humanSize(file.size) }}</span>
          <span v-if="file && file.elapsed">{{ humanTime(file.elapsed) }}</span>
          <span v-if="file && file.viaProxy" class="proxy-tag">代理</span>
          <span v-if="state === 'loading'" class="dim">读取中</span>
        </div>
      </div>

      <div class="actions">
        <template v-if="state === 'ready'">
          <button class="ghost act-more" type="button" @click="reload">重新加载</button>
          <button class="ghost act-more" type="button" @click="copyLink">复制链接</button>
          <button class="ghost act-more" type="button" @click="openRaw">原文件</button>
          <button class="primary" type="button" @click="download">下载</button>
        </template>
      </div>
    </header>

    <div v-if="showBar" class="progress" :class="{ known: percent > 0 }">
      <div class="progress-inner" :style="{ width: percent > 0 ? percent + '%' : '' }"></div>
    </div>

    <section class="stage">
      <div v-if="state === 'loading'" class="center">
        <div class="loading-card">
          <div class="spinner" aria-hidden="true"></div>
          <p class="loading-text">
            {{ progress.total ? percent + '%' : '读取中' }}
          </p>
          <p class="loading-sub">
            {{ progress.loaded ? humanSize(progress.loaded) + (progress.total ? ' / ' + humanSize(progress.total) : '') : '正在建立连接' }}
          </p>
        </div>
      </div>

      <div v-else-if="state === 'error'" class="center">
        <div class="error-card">
          <h2>{{ error && error.code === 'no-url' ? '缺少文件地址' : '读取失败' }}</h2>
          <p class="error-msg">{{ error && error.message }}</p>
          <p v-if="error && error.detail" class="error-detail">{{ error.detail }}</p>

          <form v-if="error && error.code === 'no-url'" class="mini-form" @submit.prevent="submitInput">
            <input v-model="input" type="url" placeholder="https://example.com/report.pdf" />
            <button class="primary" type="submit">预览</button>
          </form>
          <p v-if="inputError" class="error-detail">{{ inputError }}</p>

          <div class="error-actions">
            <button v-if="error && error.code !== 'no-url'" class="ghost" type="button" @click="reload">重试</button>
            <a v-if="url" class="link-btn" :href="url" target="_blank" rel="noopener">打开原文件地址</a>
          </div>

          <details v-if="error && error.code === 'network'" class="hint">
            <summary>为什么会被拦截</summary>
            <p>
              本站是纯前端页面，文件由浏览器直接请求。目标服务器未返回 Access-Control-Allow-Origin 时，
              浏览器会阻止读取响应。解决办法有两种：让文件服务器允许跨域，或在本站配置代理前缀。
            </p>
            <p>
              配置位置：<code>src/lib/config.js</code> 中的 <code>proxies</code> 数组。也可以在地址后追加
              <code>&amp;proxy=</code> 参数临时指定。
            </p>
          </details>
        </div>
      </div>

      <component
        :is="viewer"
        v-else-if="state === 'ready' && file"
        v-bind="{ file, bytes: file.bytes, name: file.name, kind: file.kind }"
      />
    </section>

    <transition name="fade">
      <div v-if="toast" class="toast">{{ toast }}</div>
    </transition>
  </div>
</template>

<style scoped>
.preview {
  height: 100%;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
}

.bar {
  height: var(--bar-h);
  overflow: hidden;
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
}

.home-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  display: grid;
  place-items: center;
  color: var(--text-dim);
  flex: none;
}

.home-btn:hover {
  color: var(--text);
}

.info {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  line-height: 1.35;
}

.name {
  font-size: 13.5px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  color: var(--text-faint);
  margin-top: 1px;
}

.badge {
  color: var(--accent);
  font-weight: 600;
}

.proxy-tag {
  color: #b8860b;
}

.dim {
  color: var(--text-faint);
}

.actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.actions button {
  font-size: 12.5px;
  padding: 5px 11px;
}

.progress {
  height: 2px;
  background: var(--border);
  flex: none;
  overflow: hidden;
}

.progress-inner {
  height: 100%;
  width: 30%;
  background: var(--accent);
  transition: width 0.2s ease;
  animation: slide 1.4s ease-in-out infinite;
}

.progress.known .progress-inner {
  animation: none;
  transition: width 0.25s ease;
}

@keyframes slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(340%);
  }
}

.stage {
  flex: 1;
  min-height: 0;
  min-width: 0;
  width: 100%;
  position: relative;
  overflow: hidden;
}

.center {
  height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
}

.loading-card,
.error-card {
  max-width: 520px;
  width: 100%;
  text-align: center;
  padding: 32px 24px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
}

.loading-card {
  background: none;
  border: none;
  padding: 0;
}

.spinner {
  width: 26px;
  height: 26px;
  margin: 0 auto 14px;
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

.loading-text {
  margin: 0;
  font-size: 15px;
  font-weight: 500;
}

.loading-sub {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-faint);
  font-family: var(--mono);
}

.error-card h2 {
  margin: 0 0 10px;
  font-size: 16px;
  font-weight: 600;
}

.error-msg {
  margin: 0;
  font-size: 13px;
  color: var(--text-dim);
  line-height: 1.7;
}

.error-detail {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--text-faint);
  font-family: var(--mono);
  word-break: break-all;
}

.mini-form {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}

.mini-form input {
  flex: 1;
  min-width: 0;
}

.mini-form button {
  flex: none;
  padding: 9px 16px;
}

.error-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 18px;
}

.link-btn {
  font-size: 13px;
}

.hint {
  margin-top: 16px;
  text-align: left;
  font-size: 12px;
  color: var(--text-faint);
  border-top: 1px solid var(--border);
  padding-top: 12px;
}

.hint summary {
  cursor: pointer;
  color: var(--text-dim);
  list-style: none;
}

.hint summary::-webkit-details-marker {
  display: none;
}

.hint summary::before {
  content: "+ ";
  color: var(--text-faint);
}

.hint[open] summary::before {
  content: "- ";
}

.hint p {
  margin: 8px 0 0;
  line-height: 1.8;
}

code {
  font-family: var(--mono);
  font-size: 0.94em;
  background: var(--bg-sunken);
  padding: 1px 4px;
  border-radius: 4px;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  background: var(--text);
  color: var(--bg-elevated);
  font-size: 12.5px;
  padding: 7px 14px;
  border-radius: 8px;
  z-index: 60;
  box-shadow: var(--shadow);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.embed .bar {
  height: 44px;
}

@media (max-width: 720px) {
  .act-more {
    display: none;
  }

  .bar {
    padding: 0 10px;
    gap: 8px;
  }

  .name {
    font-size: 13px;
  }

  .meta {
    gap: 6px;
    font-size: 11.5px;
  }
}

@media (max-width: 520px) {
  .home-btn {
    display: none;
  }

  .bar {
    height: 42px;
    padding: 0 8px;
  }

  .actions .primary {
    height: 28px;
    padding: 0 10px;
    font-size: 12px;
  }

  .meta .proxy-tag,
  .meta span:nth-child(3) {
    display: none;
  }
}
</style>
