# 架构

## 目录

```
autoview.html              预览入口，挂载同一个应用
index.html                 使用说明首页
src/main.js                应用挂载
src/App.vue                入口判定与页面切换
src/components/HomeView.vue      首页：地址输入、格式说明
src/components/PreviewView.vue   预览外壳：读取、进度、错误、下载、工具条
src/renderers/             每种格式一个组件，全部异步加载
src/lib/detect.js          类型识别
src/lib/fetchFile.js       下载、进度、代理回退、缓存、文本解码
src/lib/cellFormat.js      Excel 单元格取值与样式转换
src/lib/csv.js             CSV 解析
src/lib/config.js          运行时配置
src/lib/bridge.js          iframe 通信协议
```

## 入口判定

`App.vue` 读取 `location.pathname`：

1. 以 `autoview.html` 结尾时进入预览模式，解析 `url`、`name`、`proxy` 参数。
2. 其余路径进入首页。

不使用前端路由，因此静态托管不需要任何路径重写规则。

## PDF 渲染结构

每一页由三层组成：

1. canvas：按 devicePixelRatio 渲染位图，最多 2 倍。
2. 文本层：读取 `getTextContent` 的文字项，按变换矩阵定位透明 span，用于选中与复制。
3. 高亮层：搜索结果用 CSS Highlight API 建立 Range，不修改 DOM 结构。

页面按需渲染，缩放时作废渲染令牌并重渲染可见页，避免把结果画进已被重置的 canvas。

## 嵌入通信

`src/lib/bridge.js` 收拢所有 postMessage 逻辑：预览页在就绪与状态变化时向父页面广播，父页面通过 `command` 消息控制视图。预览页只接受 `window.parent` 发来的消息，且动作必须在白名单内。协议细节见 [embed.md](embed.md)。

## 数据流

```
读取参数 → 下载字节（带进度） → 识别类型 → 选择渲染器 → 渲染
```

1. `PreviewView` 调用 `loadFile`，通过 `ReadableStream` 统计已下载字节。
2. 下载完成后取 `Content-Type`、`Content-Disposition` 与文件名，交给 `detectType`。
3. 依据返回的 `kind` 选择异步组件，组件接收 `bytes`、`name`、`kind`。
4. 渲染器内部负责懒加载所需依赖，例如 PDF 才引入 pdf.js，Excel 才引入 exceljs。

PDF、图片、音视频以外的格式都走「先下载再渲染」，因此需要目标服务器允许跨域。图片与音视频直接引用原始地址，不读取字节。

## 渲染器接口

所有渲染器接收同一组 props：

| prop | 类型 | 说明 |
| --- | --- | --- |
| bytes | Uint8Array | 文件字节 |
| name | string | 文件名 |
| kind | string | 识别出的类型 |
| file | object | 完整信息：大小、Content-Type、最终地址、来源地址 |

约定：

1. 渲染器自行创建滚动容器与右下角工具条，工具条使用 `styles/tools.css` 中的 `.tools` 样式。
2. 渲染器不负责下载与错误提示，由外壳统一处理。
3. 需要在卸载时释放资源：PDF 关闭文档、媒体释放 blob URL、PPT 调用 destroy。

## 新增一种格式

1. 在 `src/lib/detect.js` 的 `EXT_MAP` 中登记扩展名到 kind 的映射。
2. 在 `src/renderers/` 下新增组件，接收上述 props。
3. 在 `PreviewView.vue` 中用 `defineAsyncComponent` 引入，并加入 `COMPONENTS` 映射表。
4. 如需第三方库，在组件内部 `import`，构建时会自动拆成独立分块，不会影响其他格式的首屏体积。
5. 在 `docs/formats.md` 中补充说明与限制。

## 依赖分块策略

| 分块 | 触发条件 | 体积（gzip） |
| --- | --- | --- |
| main | 首屏 | 约 40 KB |
| PdfViewer | 打开 PDF | 约 108 KB，另有 worker |
| DocxViewer | 打开 Word | 约 22 KB，jszip 另计 |
| SheetViewer | 打开 Excel | 约 273 KB |
| PptxViewer | 打开 PPT | 约 403 KB |
| CodeViewer | 打开代码或文本 | 约 56 KB |
| MarkdownViewer | 打开 Markdown | 约 25 KB |

首屏只加载外壳，其他格式按需加载。PDF worker 由 Vite 以独立文件输出，首次打开 PDF 时会额外请求约 1 MB。

## 安全边界

1. Markdown 渲染结果经 DOMPurify 消毒，脚本、事件属性、危险协议被移除。
2. HTML 在 `sandbox` iframe 中渲染，未授予 `allow-scripts` 与 `allow-same-origin`。
3. 代码与文本通过 `textContent` 写入，不解析 HTML。
4. 文件名、类型等展示字段一律按文本插入，不拼接 HTML。
