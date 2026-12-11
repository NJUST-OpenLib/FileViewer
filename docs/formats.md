# 格式支持

## 识别顺序

1. 文件名扩展名。取地址 pathname 的最后一段，去掉 query 与 hash 后判断。
2. 响应头 Content-Type。
3. 文件头字节：`%PDF`、`PK\x03\x04` 后查 `word/` `xl/` `ppt/`、`\xD0\xCF\x11\xE0`（旧版 Office）、图片与音视频魔数。
4. 是否可解码为文本：可解码按文本处理，否则按二进制处理。

任一环节命中即停止，因此签名链接、无扩展名地址、被错误标注 Content-Type 的文件都能得到合理结果。

## 渲染矩阵

| 类型 | 扩展名 | 渲染器 | 数据来源 | 说明 |
| --- | --- | --- | --- | --- |
| PDF | pdf | PdfViewer | 下载字节 | canvas 逐页渲染，文本层可选中复制，页内搜索，目录与缩略图，最多渲染 300 页 |
| Word | docx docm dotx | DocxViewer | 下载字节 | docx-preview 渲染为分页 HTML |
| Excel | xlsx xlsm xltx | SheetViewer | 下载字节 | exceljs 解析，最多显示 500 行 40 列 |
| PPT | pptx pptm potx | PptxViewer | 下载字节 | pptx-preview 逐页渲染 |
| Markdown | md markdown | MarkdownViewer | 下载字节 | marked 解析后经 DOMPurify 消毒 |
| CSV | csv tsv | CsvViewer | 下载字节 | 自动识别 `,` `;` 制表符 `|`，最多 1000 行 60 列 |
| JSON | json | CodeViewer | 下载字节 | 格式化后按 JS 语法高亮 |
| 代码文本 | js ts css html py java c cpp go rs php sql sh yaml 等 | CodeViewer | 下载字节 | highlight.js 高亮，行号，编码回退 UTF-8 到 GBK |
| 图片 | png jpg gif webp bmp avif svg ico | MediaViewer | 直接引用地址 | 不经过 fetch，无跨域限制 |
| 音频 | mp3 wav ogg m4a aac flac | MediaViewer | 直接引用地址 | 浏览器解码能力决定可播放范围 |
| 视频 | mp4 m4v webm ogv mov | MediaViewer | 直接引用地址 | mov 在部分浏览器不可播放 |
| HTML | html htm | HtmlViewer | 下载字节 | 沙箱 iframe，禁用脚本，可查看源码 |
| 旧版 Office | doc xls ppt | UnsupportedView | 下载字节 | 二进制格式，浏览器端无稳定解析方案 |
| 压缩包 | zip rar 7z gz tar | UnsupportedView | 下载字节 | 不在浏览器内解压 |
| 二进制 | 未识别 | UnsupportedView | 下载字节 | 提示下载 |

## 容量上限

| 项目 | 上限 | 超出后的行为 |
| --- | --- | --- |
| 单文件大小 | 200 MB | 停止下载并提示 |
| PDF 页数 | 300 页 | 只渲染前 300 页，顶部提示 |
| 文本长度 | 4 MB | 只显示前 4 MB，顶部提示 |
| Excel | 500 行 40 列 | 只渲染可见范围，顶部提示 |
| CSV | 1000 行 60 列 | 只渲染可见范围，顶部提示 |

上限集中在 `src/lib/config.js` 与各渲染器顶部常量中，可按需调整。

## 各渲染器的限制

### PDF

1. 文本层由 pdf.js 的文字项自行定位，个别 PDF 的选中范围可能与视觉位置有偏差。
2. 页内搜索依赖 CSS Highlight API，Chrome 105、Safari 17.2 及以上支持高亮；不支持时仍可定位到页，但不显示高亮。
3. 搜索最多扫描前 200 页，结果上限 500 处。
4. 页缩略图按需渲染，首屏不会一次性生成全部缩略图。
5. 扫描件按位图渲染，清晰度受原始分辨率限制。

### Word

1. 依赖 docx-preview 的排版能力，浮动图形、艺术字、部分域代码可能显示异常。
2. 字体替换为浏览器可用字体，中文文档字形可能与 Word 中不同。
3. 仅支持 OOXML 格式，`.doc` 不支持。

### Excel

1. 仅支持 xlsx 系列，`.xls` 不支持。
2. 公式按缓存结果展示，不在浏览器内重新计算。
3. 条件格式、数据透视表、图表不还原。

### PPT

1. 动画与切换效果不还原，按静态页渲染。
2. pptx-preview 的解析器对部分工具生成的文件兼容性不足。解析结果为 0 页时页面会直接提示无法渲染并提供下载入口，不会留下空白页。
3. 字体替换为浏览器可用字体。

### Markdown

1. 渲染结果经过 DOMPurify 消毒，`<script>`、事件属性、`javascript:` 链接会被移除。
2. 相对路径的图片与链接按原始文件地址解析，跨域时可能加载失败。

### HTML

1. 在 `sandbox` 属性的 iframe 中渲染，脚本被禁用，表单不可提交。
2. 需要读取文件字节，目标服务器必须允许跨域。
3. 页面自身的相对资源按原文件地址解析。
