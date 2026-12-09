# 部署

## 构建

```bash
npm install
npm run build
```

产物在 `dist/`，包含 `index.html`（使用说明）、`autoview.html`（预览入口）、`assets/`（脚本与样式，按格式分块）、`favicon.svg`。

构建使用相对路径，`dist/` 可以放在域名根目录、子目录或任意前缀下，不需要改配置。

## GitHub Pages

仓库自带 `.github/workflows/pages.yml`，推送到 `main` 后自动构建并发布。

首次启用需要进入仓库 Settings，Pages 的来源选择 GitHub Actions。发布地址形如：

```
https://<组织或用户名>.github.io/FileViewer/autoview.html?url=<编码地址>
```

## Nginx

```nginx
server {
    listen 80;
    server_name example.com;
    root /var/www/fileviewer;
    index index.html;

    # 带哈希的静态资源可长期缓存
    location /assets/ {
        try_files $uri =404;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # 入口页面不缓存，便于升级后立即生效
    location = /autoview.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ =404;
    }
}
```

不需要 `try_files ... /index.html` 之类的单页回退，本项目没有前端路由。

## 对象存储静态托管

1. 上传 `dist/` 下所有文件到桶根目录。
2. 索引文档设为 `index.html`，错误文档也设为 `index.html`（可选）。
3. 为 `.js`、`.css`、`.svg` 配置正确的 Content-Type，否则浏览器会拒绝执行模块脚本。

## 子目录部署

无需任何修改。构建产物中的资源引用均为相对路径，放在 `/tools/viewer/` 之类的路径下同样可用。

## 被预览文件所在服务器的配置

预览站点只负责渲染，文件能否读取由文件服务器决定。需要满足以下两点：

1. 返回 `Access-Control-Allow-Origin`。允许本站域名，或使用 `*`。
2. PDF 若希望分片加载，需暴露 `Accept-Ranges`：

```nginx
add_header Access-Control-Allow-Origin "*";
add_header Access-Control-Expose-Headers "Content-Length, Content-Range, Accept-Ranges";
```

对象存储（OSS、COS、S3、R2）在桶的跨域设置中添加规则：来源填预览站点域名，方法允许 GET 与 HEAD，暴露头部填 `ETag, Content-Length, Content-Range, Accept-Ranges`。

## 缓存建议

| 路径 | 策略 |
| --- | --- |
| `/assets/*` | `max-age=31536000, immutable`，文件名带哈希 |
| `/index.html`、`/autoview.html` | `no-cache` |
| `/favicon.svg` | `max-age=86400` |
