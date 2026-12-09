<script setup>
import { computed } from 'vue'
import { makeBlobUrl } from '../lib/fetchFile.js'
import { humanSize } from '../lib/format.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  name: { type: String, default: '' },
  kind: { type: String, default: 'unknown' },
  file: { type: Object, default: null }
})

const REASONS = {
  ole: '旧版 Office 二进制格式（doc、xls、ppt）缺少稳定的浏览器端解析方案。请用 Office 另存为 docx 或 xlsx 后重新预览。',
  archive: '压缩包不提供在线预览，避免在浏览器中解压未知内容。',
  binary: '未识别为可预览的文件类型。',
  unknown: '未识别文件类型，可能是文件地址返回了错误页或空内容。'
}

const reason = computed(() => REASONS[props.kind] || REASONS.unknown)

function download() {
  const url = makeBlobUrl(props.bytes, (props.file && props.file.contentType) || 'application/octet-stream')
  const a = document.createElement('a')
  a.href = url
  a.download = props.name || 'download'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
</script>

<template>
  <div class="unsupported">
    <div class="card">
      <svg class="icon" viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M12 6h16l8 8v28a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linejoin="round"
        />
        <path d="M28 6v8h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
        <path d="M17 32h14M17 26h8" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
      <h2>{{ name || '未知文件' }}</h2>
      <p class="meta">{{ kind.toUpperCase() }}<span class="dot"></span>{{ humanSize(bytes.length) }}</p>
      <p class="reason">{{ reason }}</p>
      <button class="primary" type="button" @click="download">下载文件</button>
    </div>
  </div>
</template>

<style scoped>
.unsupported {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg-sunken);
}

.card {
  max-width: 460px;
  text-align: center;
  padding: 36px 32px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
}

.icon {
  width: 44px;
  height: 44px;
  color: var(--text-faint);
  margin-bottom: 12px;
}

h2 {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 6px;
  word-break: break-all;
}

.meta {
  margin: 0 0 14px;
  font-size: 12px;
  color: var(--text-faint);
  font-family: var(--mono);
}

.meta .dot {
  display: inline-block;
  width: 14px;
  height: 1px;
  background: var(--border-strong);
  vertical-align: middle;
  margin: 0 8px;
}

.reason {
  margin: 0 0 20px;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--text-dim);
}

button.primary {
  padding: 8px 18px;
}
</style>
