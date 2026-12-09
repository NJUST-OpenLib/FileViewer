<script setup>
import { ref, onMounted, computed } from 'vue'
import { decodeText } from '../lib/fetchFile.js'

const props = defineProps({
  bytes: { type: Object, required: true },
  name: { type: String, default: '' },
  file: { type: Object, default: null }
})

const srcdoc = ref('')
const showSource = ref(false)
const baseHref = computed(() => {
  const source = props.file && props.file.source
  if (!source) return ''
  try {
    return new URL('.', source).href
  } catch {
    return ''
  }
})

onMounted(() => {
  const decoded = decodeText(props.bytes, props.file ? props.file.contentType : '')
  let html = decoded.text
  if (baseHref.value) {
    const base = `<base href="${baseHref.value}">`
    if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, (m) => m + base)
    else html = base + html
  }
  const guard = '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'">'
  html = html.replace(/<head[^>]*>/i, (m) => m + guard)
  srcdoc.value = html
})
</script>

<template>
  <div class="html-view">
    <div class="notice">
      HTML 在沙箱内渲染，脚本已禁用。相对路径资源按原文件地址解析，跨域时可能加载失败。
      <button type="button" @click="showSource = !showSource">{{ showSource ? '显示渲染结果' : '查看源码' }}</button>
    </div>
    <pre v-if="showSource" class="source">{{ srcdoc }}</pre>
    <iframe
      v-else
      class="frame"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerpolicy="no-referrer"
      :srcdoc="srcdoc"
      title="HTML 预览"
    ></iframe>
  </div>
</template>

<style scoped>
.html-view {
  height: 100%;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg-elevated);
}

.notice {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 6px 14px;
  font-size: 12px;
  color: var(--text-dim);
  background: var(--bg-sunken);
  border-bottom: 1px solid var(--border);
}

.notice button {
  font-size: 12px;
  color: var(--accent);
  padding: 2px 8px;
  border-color: var(--border);
  background: var(--bg-elevated);
}

.frame {
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 0;
  background: #fff;
}

.source {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin: 0;
  padding: 16px;
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--text);
}
</style>
