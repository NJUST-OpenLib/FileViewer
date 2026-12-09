# 变更记录

## 2.0.0

### 调用方式

1. 入口保持 `autoview.html?url=...`，参数名不变，旧链接与 iframe 嵌入代码可直接沿用。
2. 新增可选参数 `name`（覆盖显示文件名）与 `proxy`（临时指定代理前缀）。
3. PDF 不再跳转 `pdfjs/web/viewer.html`，`file` 参数不再使用。

### 渲染

1. PDF 改为 pdf.js canvas 直接渲染，支持分页、缩放、适应宽度、按需渲染与键盘翻页。
2. Word 由 mammoth 改为 docx-preview，保留分页、页眉页脚与表格样式。
3. 新增 Excel（exceljs）、PPT（pptx-preview）、CSV、图片、音频、视频、HTML 沙箱与 JSON 格式化。
4. 代码高亮由 CDN 引入改为随构建产物打包，新增行号、字号与换行切换。
5. Markdown 渲染结果增加 DOMPurify 消毒。

### 修复

1. Markdown 直接 `innerHTML` 注入导致的 XSS 风险。
2. 扩展名带 query 或 hash 时类型判断失败。
3. HEAD 请求失败导致整体不可用，改为直接读取并识别。
4. 二进制文件（zip、xls、图片）被当作文本渲染成乱码。
5. 顶部信息区直接拼接文件名与地址导致的 HTML 注入。
6. 未提供 `url` 时无法直接补录地址，现提供输入框。

### 工程

1. 移除仓库内 19 MB 的 `pdfjs/` 目录与其跨域校验补丁。
2. 引入 Vite 构建，产物使用相对路径，可部署在任意子目录。
3. 新增 GitHub Pages 自动发布工作流。
4. 新增本地静态服务与测试文件生成脚本。
5. 补齐使用、格式、部署、排错、架构文档。

## 1.x

1. 单文件 `autoview.html`，支持 PDF（内嵌 pdf.js viewer）、DOCX（mammoth）、Markdown（marked）与代码高亮。
2. 第三方库通过 CDN 加载。
