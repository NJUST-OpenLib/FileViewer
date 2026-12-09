<script setup>
import { ref, computed, onMounted } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { decodeText } from '../lib/fetchFile.js'
import { humanSize } from '../lib/format.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  name: { type: String, default: '' },
  file: { type: Object, default: null }
})

const LIMIT = 4 * 1024 * 1024

const source = ref('')
const mode = ref('preview')
const truncated = ref(false)
const copied = ref(false)

marked.setOptions({ gfm: true, breaks: false })

const html = computed(() => {
  try {
    return DOMPurify.sanitize(marked.parse(source.value), { FORBID_TAGS: ['style', 'form'] })
  } catch {
    return ''
  }
})

onMounted(() => {
  const slice = props.bytes.length > LIMIT ? props.bytes.subarray(0, LIMIT) : props.bytes
  truncated.value = props.bytes.length > LIMIT
  source.value = decodeText(slice, props.file ? props.file.contentType : '').text
})

async function copyAll() {
  try {
    await navigator.clipboard.writeText(source.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div class="md-view">
    <div v-if="truncated" class="notice">
      文件超过 {{ humanSize(LIMIT) }}，仅显示前 {{ humanSize(LIMIT) }} 内容。
    </div>

    <div class="scroller" :class="mode">
      <article v-if="mode === 'preview'" class="md-body" v-html="html"></article>
      <pre v-else class="md-source">{{ source }}</pre>
    </div>

    <div class="tools">
      <button type="button" :class="{ active: mode === 'preview' }" @click="mode = 'preview'">预览</button>
      <button type="button" :class="{ active: mode === 'source' }" @click="mode = 'source'">源码</button>
      <span class="sep"></span>
      <button type="button" @click="copyAll">{{ copied ? '已复制' : '复制' }}</button>
    </div>
  </div>
</template>

<style scoped>
.md-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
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

.scroller.preview {
  padding: 32px 24px 72px;
}

.md-body {
  max-width: 820px;
  margin: 0 auto;
  font-size: 14.5px;
  line-height: 1.8;
  color: var(--text);
  word-wrap: break-word;
}

.md-body :deep(h1),
.md-body :deep(h2),
.md-body :deep(h3),
.md-body :deep(h4) {
  line-height: 1.35;
  font-weight: 600;
  margin: 1.6em 0 0.6em;
  letter-spacing: -0.01em;
}

.md-body :deep(h1) {
  font-size: 1.7em;
  margin-top: 0;
  padding-bottom: 0.35em;
  border-bottom: 1px solid var(--border);
}

.md-body :deep(h2) {
  font-size: 1.35em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--border);
}

.md-body :deep(h3) {
  font-size: 1.12em;
}

.md-body :deep(p) {
  margin: 0 0 1em;
}

.md-body :deep(a) {
  color: var(--accent);
}

.md-body :deep(ul),
.md-body :deep(ol) {
  margin: 0 0 1em;
  padding-left: 1.6em;
}

.md-body :deep(li) {
  margin: 0.3em 0;
}

.md-body :deep(li > p) {
  margin: 0.2em 0;
}

.md-body :deep(blockquote) {
  margin: 0 0 1em;
  padding: 2px 0 2px 14px;
  border-left: 3px solid var(--border-strong);
  color: var(--text-dim);
}

.md-body :deep(code) {
  font-family: var(--mono);
  font-size: 0.9em;
  background: var(--bg-sunken);
  padding: 2px 5px;
  border-radius: 4px;
}

.md-body :deep(pre) {
  margin: 0 0 1em;
  padding: 14px 16px;
  background: var(--bg-sunken);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow-x: auto;
  line-height: 1.65;
}

.md-body :deep(pre code) {
  background: none;
  padding: 0;
  font-size: 12.5px;
}

.md-body :deep(table) {
  border-collapse: collapse;
  margin: 0 0 1em;
  font-size: 13.5px;
  width: 100%;
  display: table;
  table-layout: auto;
}

.md-body :deep(th),
.md-body :deep(td) {
  border: 1px solid var(--border);
  padding: 6px 12px;
  text-align: left;
}

.md-body :deep(th) {
  background: var(--bg-sunken);
  font-weight: 600;
}

.md-body :deep(img) {
  max-width: 100%;
  height: auto;
}

.md-body :deep(hr) {
  border: 0;
  border-top: 1px solid var(--border);
  margin: 1.8em 0;
}

.md-body :deep(input[type='checkbox']) {
  margin-right: 6px;
}

.md-source {
  margin: 0;
  padding: 20px 24px 80px;
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--text);
}

.tools button.active {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
