/**
 * 运行时配置。所有项都可以在构建前直接修改。
 */
export const CONFIG = {
  // 单文件大小上限，单位字节。超过后不下载，直接提示。
  maxFileSize: 200 * 1024 * 1024,

  // 下载超时，单位毫秒。
  timeoutMs: 120000,

  // PDF 最大渲染页数。超过只渲染前 N 页。
  maxPdfPages: 300,

  // CORS 代理前缀。纯前端无法绕过同源策略，目标文件必须允许跨域访问。
  // 当直接请求失败时才使用这里的代理。格式为前缀，实际请求地址为 prefix + encodeURIComponent(url)。
  // 也可以在使用时通过 ?proxy= 参数临时指定，例如 ?proxy=https://your-proxy/?url=
  proxies: [],

  // 缓存条数。仅保存在当前标签页的内存中。
  cacheEntries: 6
}
