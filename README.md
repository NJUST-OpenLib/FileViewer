# FileViewer

[![GitHub License](https://img.shields.io/github/license/NJUST-OpenLib/FileViewer)](https://github.com/NJUST-OpenLib/FileViewer/blob/main/LICENSE)

纯前端的文件预览工具。文件由浏览器直接下载并渲染，不经过任何后端服务，没有上传、没有存储、没有访问日志。

对外入口只有一个：

```
https://example.com/autoview.html?url=<URL 编码后的文件地址>
```

2.0 版本重写了全部渲染逻辑，但调用方式、参数名与入口路径保持不变，旧的链接和 iframe 嵌入代码可以直接沿用。

## 快速开始

```bash
npm install
npm run dev      # 开发服务器 http://localhost:5173
npm run build    # 构建到 dist/
npm run serve    # 本地静态服务，托管 dist 与 samples，带 CORS 头
npm run samples  # 重新生成 samples/ 下的测试文件
```

本地验证：

```
http://localhost:8899/autoview.html?url=http%3A%2F%2Flocalhost%3A8899%2Fsamples%2Fsample.pdf
```

## 调用方式

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| url | 是 | 文件地址，必须是 http 或 https，需要 URL 编码 |
| name | 否 | 覆盖界面显示的文件名，用于地址不含扩展名的情况 |
| proxy | 否 | 本次请求使用的代理前缀，见 [docs/usage.md](docs/usage.md) |

代码示例：

```javascript
const target = 'https://raw.githubusercontent.com/NJUST-OpenLib/FileViewer/main/README.md'
const src = 'https://example.com/autoview.html?url=' + encodeURIComponent(target)
document.querySelector('#preview').src = src
```

## 支持的格式

| 类型 | 扩展名 | 渲染方式 | 能力 |
| --- | --- | --- | --- |
| PDF | pdf | pdf.js canvas | 分页、缩放、适应宽度、文本选中、页内搜索、目录与缩略图 |
| Word | docx, docm, dotx | docx-preview | 分页、页眉页脚、表格与段落样式 |
| Excel | xlsx, xlsm, xltx | exceljs | 多工作表、合并单元格、字体颜色、数字格式、冻结表头 |
| PPT | pptx, pptm, potx | pptx-preview | 逐页渲染，文本、图片、表格、形状 |
| Markdown | md, markdown | marked + DOMPurify | 渲染预览，可切换源码 |
| CSV | csv, tsv | 内置解析 | 分隔符识别、引号转义、行号列标 |
| 代码与文本 | js, ts, css, html, json, py, java, c, go, sql 等 | highlight.js | 语法高亮、行号、换行与字号切换、编码识别 |
| 图片 | png, jpg, gif, webp, svg 等 | 浏览器原生 | 原始尺寸与缩放 |
| 音频 | mp3, wav, ogg, m4a, flac | 浏览器原生 | 播放控制 |
| 视频 | mp4, webm, mov | 浏览器原生 | 播放控制 |
| HTML | html, htm | 沙箱 iframe | 禁用脚本，可查看源码 |
| 其他 | doc, xls, ppt, zip 等 | 不支持 | 说明原因并提供下载 |

类型识别顺序：扩展名、Content-Type、文件头字节、是否可解码为文本。签名链接与无扩展名地址同样可以识别。

## 与 1.x 的差异

1. 调用方式不变：仍是 `autoview.html?url=...`，参数名不变。
2. PDF 不再套用 pdf.js 自带的 viewer，改为 canvas 直接渲染，去掉了 19 MB 的 `pdfjs/` 目录与其中的跨域校验补丁。
3. 代码高亮从 CDN 加载改为随构建产物打包，离线与内网可用。
4. 修复了 1.x 的问题：Markdown 直接注入 HTML 导致的 XSS、扩展名带 query 时判断失败、HEAD 请求失败导致整体失败、二进制文件按文本渲染。
5. 新增 Excel、PPT、CSV、图片、音视频、HTML 沙箱、JSON 格式化。
6. 部署方式从"拷贝源文件"变为"构建后部署 `dist/`"：Pages 改为 Actions 发布，推送到 main 自动构建并校验产物。

## 嵌入

预览页可以直接 iframe 嵌入，并与父页面双向通信：

```html
<iframe src="https://example.com/autoview.html?embed=1&url=<编码地址>" style="width:100%;height:80vh;border:0"></iframe>
```

父页面可发送翻页、跳页、缩放、搜索等命令，预览页回传页码与搜索结果。协议见 [docs/embed.md](docs/embed.md)，演示页见 `examples/embed.html`。

## 部署

构建产物是纯静态文件，放在任意静态托管即可，不需要路径重写。

| 场景 | 做法 |
| --- | --- |
| GitHub Pages | 推送 main 后由 `.github/workflows/pages.yml` 自动构建发布，Pages 来源需设为 GitHub Actions |
| Nginx 或对象存储 | 上传 `dist/` 目录内容 |
| 子目录 | 无需改配置，构建使用相对路径 |

细节见 [docs/deploy.md](docs/deploy.md)。

## 项目结构

```
autoview.html                预览入口，对外固定调用方式
index.html                   使用说明首页
src/App.vue                  入口判定：autoview.html 进预览，其余进首页
src/components/              预览外壳与首页
src/renderers/               各格式渲染器，按需加载
src/lib/                     类型识别、下载、单元格与 CSV 解析
scripts/serve.mjs            本地静态服务（带 CORS）
scripts/make-samples.mjs     生成测试文件
docs/                        使用、格式、部署、排错、架构文档
```

## 文档索引

- [docs/usage.md](docs/usage.md) 调用方式与界面操作
- [docs/embed.md](docs/embed.md) iframe 嵌入、postMessage 协议、sandbox 配置
- [docs/formats.md](docs/formats.md) 格式矩阵、识别顺序、各渲染器限制
- [docs/deploy.md](docs/deploy.md) 部署与缓存配置
- [docs/troubleshooting.md](docs/troubleshooting.md) 跨域、404、解析失败排查
- [docs/architecture.md](docs/architecture.md) 数据流与新增格式的方法
- [CHANGELOG.md](CHANGELOG.md) 版本变更

## 第三方库

| 库 | 用途 | 许可 |
| --- | --- | --- |
| pdfjs-dist | PDF 渲染 | Apache-2.0 |
| docx-preview | Word 渲染 | Apache-2.0 |
| exceljs | Excel 渲染 | MIT |
| pptx-preview | PPT 渲染 | 包可免费使用，源码需向作者获取 |
| marked | Markdown 解析 | MIT |
| DOMPurify | HTML 消毒 | Apache-2.0 或 MPL-2.0 |
| highlight.js | 语法高亮 | BSD-3-Clause |

## 许可证

[MIT](LICENSE)
