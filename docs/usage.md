# 使用说明

## 入口

预览页固定为 `autoview.html`，参数只有一个 `url`（必填），其余为可选：

```
https://example.com/autoview.html?url=https%3A%2F%2Fexample.com%2Freport.docx
```

`url` 必须是完整的 http 或 https 地址，并且经过 `encodeURIComponent` 编码。直接把原始地址拼在 `?url=` 后面时，地址中的 `&`、`#`、`?` 会被当作本页面的参数或片段，导致读取到错误的文件。

`name` 用于指定界面显示的文件名，主要解决签名链接没有扩展名、类型无法从扩展名判断的情况：

```
autoview.html?url=https%3A%2F%2Fcdn.example.com%2Fdownload%3Fid%3D123&name=年报.pdf
```

`proxy` 用于给本次请求指定代理前缀，格式为「前缀 + encodeURIComponent(文件地址)」：

```
autoview.html?url=<编码地址>&proxy=https%3A%2F%2Fproxy.example.com%2F%3Furl%3D
```

代理只在直接请求失败时使用，且需要返回文件原始字节与 `Access-Control-Allow-Origin` 响应头。默认代理列表在 `src/lib/config.js` 的 `proxies` 中配置。

## 在网页中嵌入

```html
<iframe
  src="https://example.com/autoview.html?url=https%3A%2F%2Fexample.com%2Freport.pdf"
  style="width: 100%; height: 80vh; border: 0"
  referrerpolicy="no-referrer"
></iframe>
```

弹窗形式：

```html
<button id="open">预览</button>
<div id="dialog" hidden>
  <iframe id="frame" style="width: 90vw; height: 85vh; border: 0"></iframe>
</div>
<script>
  const target = 'https://example.com/report.pdf'
  document.querySelector('#open').addEventListener('click', () => {
    document.querySelector('#frame').src = '/autoview.html?url=' + encodeURIComponent(target)
    document.querySelector('#dialog').hidden = false
  })
</script>
```

页面没有设置 `X-Frame-Options`，可以被同域或跨域页面嵌入。若目标网站自身的 `Content-Security-Policy` 限制 `frame-src`，嵌入方需要放行本站域名。

## 与旧版本的兼容性

1. 入口路径 `autoview.html` 不变。
2. 参数名 `url` 不变，`name` 与 `proxy` 为新增的可选参数，不影响旧链接。
3. PDF 不再跳转 `pdfjs/web/viewer.html`，因此旧链接中若手工拼过 `file=` 参数，需要改为使用 `url`。正常的对外链接不受影响。
4. 页面标题在文件读取成功后变为「文件名 - 文件预览」，读取前为「文件预览」。

## 界面操作

1. 顶部栏显示文件名、类型、大小、读取耗时，右侧提供重新加载、复制链接、打开原文件、下载。
2. PDF 支持缩放、适应宽度、上一页/下一页、方向键翻页、目录侧栏、页缩略图、页内搜索（Ctrl+F），文本可选中复制。
3. Word 与 Excel 支持缩放与适应宽度，Excel 支持工作表切换。
4. CSV 支持缩放，代码支持换行与字号切换。
5. Markdown 支持预览与源码切换。
6. 读取失败时展示错误原因、重试按钮与跨域排查说明。

嵌入到其他页面、用脚本控制翻页与搜索，见 [embed.md](embed.md)。
