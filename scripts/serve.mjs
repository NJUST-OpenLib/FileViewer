// 本地静态服务：托管 dist（构建产物）与 samples（测试文件），并返回 CORS 头。
// 用法：node scripts/serve.mjs [端口]
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'

const port = Number(process.argv[2] || 8899)
const root = path.resolve('dist')
const sampleRoot = path.resolve('samples')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg'
}

async function readFileSafe(file) {
  try {
    const stat = await fs.stat(file)
    if (stat.isDirectory()) return null
    return await fs.readFile(file)
  } catch {
    return null
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`)
  const pathname = decodeURIComponent(url.pathname)

  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Expose-Headers', 'Content-Type, Content-Length, Accept-Ranges, Content-Range')

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': '*' })
    res.end()
    return
  }

  const resolved = pathname.endsWith('/') ? pathname + 'index.html' : pathname
  const target = resolved.startsWith('/samples/')
    ? path.join(sampleRoot, resolved.slice('/samples/'.length))
    : path.join(root, resolved)

  const body = await readFileSafe(target)
  if (!body) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Not found: ' + pathname)
    return
  }

  res.writeHead(200, {
    'Content-Type': MIME[path.extname(target)] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  })
  res.end(body)
})

server.listen(port, () => {
  console.log(`服务已启动 http://localhost:${port}`)
  console.log(`预览入口 http://localhost:${port}/autoview.html?url=`)
})
