# 嵌入与通信

预览页可以被 iframe 直接嵌入，也可以与父页面双向通信。

## 基本嵌入

```html
<iframe
  src="https://example.com/autoview.html?url=https%3A%2F%2Fexample.com%2Freport.pdf"
  style="width: 100%; height: 80vh; border: 0"
  loading="lazy"
  referrerpolicy="no-referrer"
></iframe>
```

紧凑模式在地址后追加 `embed=1`，会隐藏首页入口、缩小顶部栏高度：

```
https://example.com/autoview.html?embed=1&url=<编码地址>
```

预览页没有设置 `X-Frame-Options`，同域与跨域页面都可以嵌入。若嵌入方设置了 CSP，需要把本站加入 `frame-src`。

## sandbox 注意事项

给 iframe 加 `sandbox` 时，至少要包含 `allow-scripts`，否则预览页的脚本不会执行。PDF 依赖 Worker，Worker 脚本需要同源，因此还需要 `allow-same-origin`：

```html
<iframe
  sandbox="allow-scripts allow-same-origin allow-downloads"
  src="https://example.com/autoview.html?embed=1&url=<编码地址>"
></iframe>
```

`allow-downloads` 用于顶部栏的下载按钮。开启 `allow-same-origin` 与 `allow-scripts` 等同于允许同源脚本，仅在你信任预览站点时使用。

## postMessage 协议

所有消息都带 `source: 'fileviewer'`，便于区分其他来源的消息。

### 预览页发往父页面

| type | payload | 时机 |
| --- | --- | --- |
| ready | name、kind、label、size | 文件读取完成、渲染器开始加载 |
| state | kind、page、pages、zoom、query、matches、activeMatch | 页码、缩放、搜索结果变化 |
| error | message、code | 读取或解析失败 |

### 父页面发往预览页

```javascript
const frame = document.querySelector('iframe')

frame.contentWindow.postMessage(
  { source: 'fileviewer', type: 'command', action: 'goto', payload: { page: 3 } },
  // 目标来源请替换成预览站点的实际域名
  'https://example.com'
)
```

| action | payload | 说明 |
| --- | --- | --- |
| goto | page | 跳转到指定页，仅 PDF 与 PPT 有效 |
| next / prev | 无 | 上一页、下一页 |
| zoom | delta（正负 1）或 zoom（0.25 到 2） | 缩放 |
| fit | 无 | 适应宽度 |
| search | query | 在文档内搜索，PDF 支持结果计数与高亮 |
| clearSearch | 无 | 清除搜索 |
| toggleOutline | 无 | 切换 PDF 目录侧栏 |
| download | 无 | 触发下载 |
| reload | 无 | 重新读取文件 |
| getState | 无 | 请求一次 state 回传 |

命令只影响视图，不会回传文件内容。预览页只接受来自 `window.parent` 的消息，并只响应上表中的动作。

## 监听状态

```javascript
window.addEventListener('message', (event) => {
  if (event.origin !== 'https://example.com') return
  const data = event.data
  if (!data || data.source !== 'fileviewer') return

  if (data.type === 'state') {
    console.log('第', data.payload.page, '页，共', data.payload.pages, '页')
  }
  if (data.type === 'ready') {
    console.log('已就绪：', data.payload.name)
  }
})
```

## 响应式

预览页按宽度自适应，常见的三档表现：

| 宽度 | 顶部栏 | 工具条 | PDF 侧栏 |
| --- | --- | --- | --- |
| 大于 720 px | 全部按钮 | 单行 | 内嵌在左侧 |
| 480 到 720 px | 隐藏次要按钮，保留下载 | 单行紧凑 | 浮层抽屉 |
| 小于 480 px | 只保留文件名与下载 | 换行两行 | 浮层抽屉 |

拖拽 iframe 宽度或旋转屏幕时会自动重新适应宽度，不需要父页面干预。

## 示例

仓库内置演示页 `examples/embed.html`，用三个不同宽度的 iframe 展示同一份文件，并提供按钮演示全部命令。部署后访问：

```
https://<域名>/examples/embed.html
```
