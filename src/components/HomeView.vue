<script setup>
import { ref } from 'vue'
import { normalizeUrl } from '../lib/fetchFile.js'

const emit = defineEmits(['open'])

const input = ref('')
const error = ref('')

const formats = [
  { tag: 'PDF', desc: 'pdf.js 渲染，支持翻页与缩放' },
  { tag: 'Word', desc: 'docx-preview，保留分页与样式' },
  { tag: 'Excel', desc: 'exceljs，多工作表与合并单元格' },
  { tag: 'PPT', desc: 'pptx-preview，逐页渲染' },
  { tag: 'CSV', desc: '解析为表格' },
  { tag: 'Markdown', desc: '渲染预览，可切换源码' },
  { tag: '文本', desc: 'TXT, CSS, JSON, 代码, 配置' },
  { tag: '图片', desc: 'PNG, JPEG, GIF, WebP, SVG' },
  { tag: '音视频', desc: 'MP4, WebM, MP3, WAV' },
  { tag: 'HTML', desc: '沙箱内渲染，禁用脚本' }
]

const example = 'https://cdn.jsdelivr.net/gh/mozilla/pdf.js@master/test/pdfs/basicapi.pdf'

function submit() {
  const url = normalizeUrl(input.value)
  if (!url) {
    error.value = '请输入有效的 http 或 https 地址'
    return
  }
  error.value = ''
  emit('open', url)
}

function useExample() {
  input.value = example
  submit()
}
</script>

<template>
  <div class="home">
    <main class="panel">
      <header class="brand">
        <svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="var(--accent)" />
          <path d="M11 8h7l5 5v11a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z" fill="#fff" />
          <path d="M18 8l5 5h-5z" fill="#bcd0ff" />
          <rect x="12" y="17" width="8" height="1.6" rx="0.8" fill="var(--accent)" />
          <rect x="12" y="20" width="6" height="1.6" rx="0.8" fill="var(--accent)" />
        </svg>
        <div class="titles">
          <h1>文件预览</h1>
          <p>浏览器内直接渲染，文件不经过服务器</p>
        </div>
      </header>

      <form class="form" @submit.prevent="submit">
        <label class="sr-only" for="file-url">文件地址</label>
        <input
          id="file-url"
          v-model="input"
          type="url"
          inputmode="url"
          autocomplete="off"
          spellcheck="false"
          placeholder="粘贴文件地址，例如 https://example.com/report.pdf"
        />
        <button class="primary" type="submit">预览</button>
      </form>
      <p v-if="error" class="error">{{ error }}</p>

      <div class="formats">
        <div v-for="f in formats" :key="f.tag" class="format">
          <span class="tag">{{ f.tag }}</span>
          <span class="desc">{{ f.desc }}</span>
        </div>
      </div>

      <section class="usage">
        <h2>链接用法</h2>
        <pre><code>https://example.com/autoview.html?url=https%3A%2F%2Fexample.com%2Freport.docx</code></pre>
        <p class="note">
          <code>url</code> 参数为文件地址，必须做 URL 编码。文件类型由扩展名、响应头 Content-Type 与文件头字节依次判断，与链接路径无关。
        </p>
        <p class="note">
          可选参数：<code>name</code> 指定显示的文件名，<code>proxy</code> 指定本次请求使用的代理前缀。
        </p>
        <button class="example" type="button" @click="useExample">用公开示例 PDF 试一下</button>
      </section>

      <details class="cors">
        <summary>跨域限制说明</summary>
        <p>
          本站为纯前端静态页面，浏览器直接请求目标文件。目标服务器必须返回 Access-Control-Allow-Origin，
          否则请求会被同源策略拦截。遇到该情况需要在 <code>src/lib/config.js</code> 中配置代理前缀，
          或通过 <code>?proxy=</code> 参数指定代理。
        </p>
      </details>
    </main>
    <footer class="foot">纯前端实现，无后端、无上传、无日志</footer>
  </div>
</template>

<style scoped>
.home {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px 24px;
}

.panel {
  width: 100%;
  max-width: 720px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: var(--shadow);
  padding: 32px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 26px;
}

.mark {
  width: 40px;
  height: 40px;
  flex: none;
}

.titles h1 {
  font-size: 20px;
  font-weight: 600;
  margin: 0;
  letter-spacing: -0.01em;
}

.titles p {
  margin: 2px 0 0;
  color: var(--text-dim);
  font-size: 13px;
}

.form {
  display: flex;
  gap: 8px;
}

.form input {
  flex: 1;
  min-width: 0;
}

.form button {
  padding: 9px 20px;
  flex: none;
}

.error {
  margin: 8px 0 0;
  color: var(--danger);
  font-size: 13px;
}

.formats {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 8px 20px;
  margin: 26px 0 0;
  padding: 18px 0 0;
  border-top: 1px solid var(--border);
}

.format {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.tag {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
  flex: none;
  min-width: 42px;
}

.desc {
  font-size: 12px;
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.usage {
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid var(--border);
}

.usage h2 {
  font-size: 13px;
  font-weight: 600;
  margin: 0 0 10px;
  color: var(--text-dim);
}

pre {
  margin: 0 0 12px;
  padding: 12px;
  background: var(--bg-sunken);
  border: 1px solid var(--border);
  border-radius: 8px;
  overflow-x: auto;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.6;
}

.note {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text-faint);
  line-height: 1.7;
}

code {
  font-family: var(--mono);
  font-size: 0.94em;
  background: var(--bg-sunken);
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--text-dim);
}

pre code {
  background: none;
  padding: 0;
  color: var(--text);
}

.example {
  margin-top: 10px;
  font-size: 12px;
  color: var(--accent);
  border-color: var(--border);
  background: var(--bg-elevated);
}

.cors {
  margin-top: 18px;
  font-size: 12px;
  color: var(--text-faint);
}

.cors summary {
  cursor: pointer;
  color: var(--text-dim);
  list-style: none;
}

.cors summary::-webkit-details-marker {
  display: none;
}

.cors summary::before {
  content: "+";
  display: inline-block;
  width: 14px;
  color: var(--text-faint);
}

.cors[open] summary::before {
  content: "-";
}

.cors p {
  margin: 8px 0 0 14px;
  line-height: 1.7;
}

.foot {
  margin-top: 18px;
  font-size: 12px;
  color: var(--text-faint);
}

@media (max-width: 560px) {
  .panel {
    padding: 24px 18px;
    border-radius: 14px;
  }

  .form {
    flex-direction: column;
  }

  .form button {
    width: 100%;
  }
}
</style>
