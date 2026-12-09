<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import hljs from 'highlight.js/lib/common'
import 'highlight.js/styles/github-dark.css'
import { decodeText } from '../lib/fetchFile.js'
import { humanSize } from '../lib/format.js'
import { extOf } from '../lib/detect.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  name: { type: String, default: '' },
  kind: { type: String, default: 'text' },
  file: { type: Object, default: null }
})

const LIMIT = 4 * 1024 * 1024

const LANGUAGE = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  css: 'css',
  scss: 'scss',
  less: 'less',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  svg: 'xml',
  vue: 'xml',
  md: 'markdown',
  py: 'python',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  java: 'java',
  kt: 'kotlin',
  go: 'go',
  rs: 'rust',
  rb: 'ruby',
  php: 'php',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  ps1: 'powershell',
  bat: 'dos',
  sql: 'sql',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  conf: 'ini',
  cfg: 'ini',
  dockerfile: 'dockerfile',
  cmake: 'cmake',
  gradle: 'groovy',
  diff: 'diff',
  patch: 'diff',
  lua: 'lua',
  pl: 'perl',
  swift: 'swift',
  r: 'r',
  m: 'objectivec'
}

const codeEl = ref(null)
const encoding = ref('utf-8')
const text = ref('')
const lines = ref(0)
const truncated = ref(false)
const wrap = ref(false)
const size = ref(13)
const copied = ref(false)
const language = ref('')

const guessed = computed(() => {
  const ext = extOf(props.name)
  return LANGUAGE[ext] || ''
})

onMounted(async () => {
  const limited = props.bytes.length > LIMIT ? props.bytes.subarray(0, LIMIT) : props.bytes
  truncated.value = props.bytes.length > LIMIT
  const decoded = decodeText(limited, props.file ? props.file.contentType : '')
  encoding.value = decoded.encoding

  let source = decoded.text
  if (props.kind === 'json') {
    try {
      source = JSON.stringify(JSON.parse(source), null, 2)
    } catch {
      /* 非法 JSON 按原文显示 */
    }
  }
  text.value = source
  lines.value = source.split('\n').length

  const target = language.value || guessed.value
  let html = ''
  try {
    html = target && hljs.getLanguage(target)
      ? hljs.highlight(source, { language: target }).value
      : target === '' && props.kind === 'json'
        ? hljs.highlight(source, { language: 'json' }).value
        : hljs.highlightAuto(source).value
    language.value = target || 'auto'
  } catch {
    language.value = 'plain'
  }
  if (codeEl.value) {
    if (html) codeEl.value.innerHTML = html
    else codeEl.value.textContent = source
    codeEl.value.classList.add('hljs')
    await applyLineNumbers()
  }
})

async function applyLineNumbers() {
  if (!codeEl.value) return
  try {
    // 插件以全局 hljs 为宿主，先挂载再加载
    window.hljs = hljs
    await import('highlightjs-line-numbers.js')
    if (typeof hljs.lineNumbersBlock === 'function') hljs.lineNumbersBlock(codeEl.value)
  } catch {
    /* 行号不可用时保持纯代码 */
  }
}

async function copyAll() {
  try {
    await navigator.clipboard.writeText(text.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    copied.value = false
  }
}

onBeforeUnmount(() => {
  if (codeEl.value) codeEl.value.innerHTML = ''
})
</script>

<template>
  <div class="code-view">
    <div v-if="truncated" class="notice">
      文件超过 {{ humanSize(LIMIT) }}，仅显示前 {{ humanSize(LIMIT) }} 内容。
    </div>
    <div class="scroller">
      <pre class="code-pre" :class="{ wrap }" :style="{ fontSize: size + 'px' }"><code ref="codeEl"></code></pre>
    </div>
    <div class="tools">
      <span class="value info">{{ encoding.toUpperCase() }} / {{ lines }} 行 / {{ language }}</span>
      <span class="sep"></span>
      <button type="button" :class="{ active: wrap }" @click="wrap = !wrap">自动换行</button>
      <button type="button" @click="size = Math.max(10, size - 1)">-</button>
      <span class="value">{{ size }}</span>
      <button type="button" @click="size = Math.min(22, size + 1)">+</button>
      <span class="sep"></span>
      <button type="button" @click="copyAll">{{ copied ? '已复制' : '复制' }}</button>
    </div>
  </div>
</template>

<style scoped>
.code-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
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
  background: #0d1117;
  scrollbar-width: thin;
}

.code-pre {
  margin: 0;
  padding: 16px 18px 72px;
  font-family: var(--mono);
  line-height: 1.65;
  tab-size: 4;
  white-space: pre;
  color: #c9d1d9;
}

.code-pre.wrap {
  white-space: pre-wrap;
  word-break: break-word;
}

.code-pre :deep(.hljs) {
  background: transparent;
  padding: 0;
  display: block;
  overflow: visible;
}

.tools .info {
  font-family: var(--sans);
  min-width: auto;
  padding: 0 6px;
}

.tools button.active {
  color: var(--accent);
  background: var(--accent-soft);
}
</style>
