// 生成用于本地验证的示例文件，输出到 samples/ 目录。
// 运行：node scripts/make-samples.mjs
import fs from 'node:fs/promises'
import path from 'node:path'
import http from 'node:http'
import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import PptxGenJS from 'pptxgenjs'

const outDir = path.resolve('samples')
await fs.mkdir(outDir, { recursive: true })

// ---------- DOCX ----------
const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/></w:pPr>
      <w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>文件预览服务测试文档</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>docx-preview 负责把 OOXML 转换为 HTML，保留下面的段落缩进、字体加粗与表格边框。</w:t></w:r></w:p>
    <w:p>
      <w:pPr><w:ind w:firstLine="480"/></w:pPr>
      <w:r><w:rPr><w:i/></w:rPr><w:t>这一段使用首行缩进与斜体，用于检查样式是否被正确应用。</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tblPr>
        <w:tblBorders>
          <w:top w:val="single" w:sz="8" w:color="999999"/>
          <w:left w:val="single" w:sz="8" w:color="999999"/>
          <w:bottom w:val="single" w:sz="8" w:color="999999"/>
          <w:right w:val="single" w:sz="8" w:color="999999"/>
          <w:insideH w:val="single" w:sz="8" w:color="999999"/>
          <w:insideV w:val="single" w:sz="8" w:color="999999"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="2000"/></w:tblGrid>
      <w:tr>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EEF2F8"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>格式</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EEF2F8"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>渲染库</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EEF2F8"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>状态</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>PDF</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>pdf.js</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>可用</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Word</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>docx-preview</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>可用</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Excel</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>exceljs</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>可用</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t xml:space="preserve"> </w:t></w:r></w:p>
    <w:p><w:r><w:t>若表格边框、首行缩进与斜体均正确显示，说明文档样式解析正常。</w:t></w:r></w:p>
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`

const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

const zip = new JSZip()
zip.file('[Content_Types].xml', contentTypes)
zip.folder('_rels').file('.rels', rels)
zip.folder('word').file('document.xml', documentXml)
const docxBuffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
await fs.writeFile(path.join(outDir, 'sample.docx'), docxBuffer)

// ---------- XLSX ----------
const wb = new ExcelJS.Workbook()
const ws1 = wb.addWorksheet('销售明细')
ws1.columns = [
  { width: 16 },
  { width: 14 },
  { width: 12 },
  { width: 14 },
  { width: 12 }
]
ws1.mergeCells('A1:E1')
const title = ws1.getCell('A1')
title.value = '2026 年第四季度销售明细'
title.font = { size: 16, bold: true }
title.alignment = { horizontal: 'center', vertical: 'middle' }
ws1.getRow(1).height = 32

ws1.getRow(2).values = ['产品名称', '区域', '数量', '单价', '金额']
ws1.getRow(2).eachCell((cell) => {
  cell.font = { bold: true, color: { argb: 'FF1B1E24' } }
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8EFFD' } }
  cell.alignment = { horizontal: 'center' }
  cell.border = { bottom: { style: 'thin', color: { argb: 'FFC8CED9' } } }
})

const data = [
  ['笔记本电脑', '华东', 128, 6299, 128 * 6299],
  ['显示器', '华南', 210, 1899, 210 * 1899],
  ['机械键盘', '华北', 480, 499, 480 * 499],
  ['扩展坞', '华东', 156, 359, 156 * 359],
  ['摄像头', '西南', 92, 429, 92 * 429]
]
data.forEach((row, i) => {
  const r = ws1.getRow(3 + i)
  r.values = row
  r.getCell(4).numFmt = '#,##0.00'
  r.getCell(5).numFmt = '#,##0.00'
  r.getCell(3).alignment = { horizontal: 'right' }
})

const totalRow = ws1.getRow(9)
totalRow.values = ['合计', '', '', '', data.reduce((s, r) => s + r[4], 0)]
totalRow.font = { bold: true }
totalRow.getCell(5).numFmt = '#,##0.00'
totalRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F6F8' } }

const ws2 = wb.addWorksheet('完成率')
ws2.columns = [{ width: 20 }, { width: 16 }]
ws2.getRow(1).values = ['目标', 500000]
ws2.getRow(2).values = ['实际', 412300]
ws2.getRow(3).values = ['完成率', 0.8246]
ws2.getCell('B3').numFmt = '0.00%'
ws2.getCell('A1').font = { bold: true }
ws2.getCell('A2').font = { bold: true }
ws2.getCell('A3').font = { bold: true }

const xlsxBuffer = await wb.xlsx.writeBuffer()
await fs.writeFile(path.join(outDir, 'sample.xlsx'), Buffer.from(xlsxBuffer))

// ---------- PDF ----------
function buildPdf() {
  const lines = [
    { size: 26, y: 760, text: 'Preview Test PDF' },
    { size: 12, y: 720, text: 'Rendered by pdf.js inside the browser.' },
    { size: 12, y: 700, text: 'Page navigation, zoom and fit-width are on the floating toolbar.' },
    { size: 12, y: 660, text: 'Supported: PDF, DOCX, XLSX, CSV, text, JSON, images, audio, video, HTML.' }
  ]
  const content = []
  for (const line of lines) {
    content.push(`BT /F1 ${line.size} Tf 72 ${line.y} Td (${line.text}) Tj ET`)
  }
  const stream = content.join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf))
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xrefStart = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (const off of offsets) {
    pdf += String(off).padStart(10, '0') + ' 00000 n \n'
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}
await fs.writeFile(path.join(outDir, 'sample.pdf'), buildPdf())

// ---------- PPTX ----------
const pptx = new PptxGenJS()
pptx.layout = 'LAYOUT_16x9'

const cover = pptx.addSlide()
cover.background = { color: '1B1E24' }
cover.addText('文件预览服务', {
  x: 0.6,
  y: 2.0,
  w: 8.8,
  h: 1.2,
  fontSize: 44,
  bold: true,
  color: 'FFFFFF'
})
cover.addText('纯前端渲染 PDF、Word、Excel、PPT 与文本', {
  x: 0.6,
  y: 3.1,
  w: 8.8,
  h: 0.6,
  fontSize: 18,
  color: 'A8B0BD'
})

const pptxBuffer = await pptx.write({ outputType: 'nodebuffer' })
await fs.writeFile(path.join(outDir, 'sample.pptx'), Buffer.from(pptxBuffer))

// ---------- 其他 ----------
await fs.writeFile(
  path.join(outDir, 'sample.csv'),
  '产品,区域,数量,单价,金额\n笔记本电脑,华东,128,6299,806272\n显示器,华南,210,1899,398790\n机械键盘,华北,480,499,239520\n'
)
await fs.writeFile(
  path.join(outDir, 'sample.json'),
  JSON.stringify({
    service: '纯前端文件预览',
    renderers: ['pdf.js', 'docx-preview', 'exceljs'],
    cors: 'required',
    limits: { maxSize: '200MB', maxPdfPages: 300 }
  }, null, 2)
)
await fs.writeFile(
  path.join(outDir, 'sample.md'),
  `# 文件预览服务

纯前端渲染，文件不经过服务器。

## 支持的格式

| 格式 | 渲染库 |
| --- | --- |
| PDF | pdf.js |
| Word | docx-preview |
| Excel | exceljs |
| PPT | pptx-preview |

## 使用

1. 打开首页
2. 粘贴文件地址
3. 点击预览

\`\`\`bash
npm install
npm run dev
\`\`\`

> 跨域限制由目标服务器决定，前端无法绕过。

- [x] PDF 分页与缩放
- [x] Excel 多工作表
- [ ] 文本层选中
`
)

await fs.writeFile(
  path.join(outDir, 'sample.html'),
  `<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>HTML 预览</title>
<style>body{font-family:system-ui;padding:32px;color:#1b1e24}code{background:#f0f2f5;padding:2px 6px;border-radius:4px}</style>
</head>
<body>
<h1>HTML 沙箱预览</h1>
<p>此文件在 <code>sandbox</code> 属性的 iframe 中渲染，脚本被禁用。</p>
<script>document.body.insertAdjacentHTML('beforeend','<p>脚本被执行</p>')</script>
</body>
</html>
`
)

console.log('示例文件已生成：' + outDir)
