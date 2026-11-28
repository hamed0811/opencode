'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
function safeName(value,ext){const name=String(value||'document').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,100)||'document';return name.endsWith(ext)?name:name+ext;}
async function writeXlsx({outputDir,name,sheets=[]}){
 const ExcelJS=require('exceljs');await fs.mkdir(outputDir,{recursive:true});const book=new ExcelJS.Workbook();
 for(const spec of sheets){const sheet=book.addWorksheet(String(spec.name||'Sheet').slice(0,31));if(Array.isArray(spec.columns))sheet.columns=spec.columns;
  if(Array.isArray(spec.rows))for(const row of spec.rows)sheet.addRow(row);
  if(Array.isArray(spec.data))sheet.addRows(spec.data);
  if(spec.autoFilter&&sheet.rowCount)sheet.autoFilter={from:'A1',to:sheet.getRow(1).getCell(sheet.columnCount).address};
 }
 const file=path.join(outputDir,safeName(name,'.xlsx'));await book.xlsx.writeFile(file);return{file,format:'xlsx'};
}
async function writeDocx({outputDir,name,title='',paragraphs=[],tables=[]}){
 const docx=require('docx');await fs.mkdir(outputDir,{recursive:true});const children=[];
 if(title)children.push(new docx.Paragraph({text:String(title),heading:docx.HeadingLevel.TITLE}));
 for(const p of paragraphs)children.push(new docx.Paragraph({text:String(p)}));
 for(const t of tables){const rows=(t.rows||[]).map(row=>new docx.TableRow({children:row.map(cell=>new docx.TableCell({children:[new docx.Paragraph(String(cell))]}))}));children.push(new docx.Table({rows}));}
 const doc=new docx.Document({sections:[{children}]});const file=path.join(outputDir,safeName(name,'.docx'));await fs.writeFile(file,await docx.Packer.toBuffer(doc));return{file,format:'docx'};
}
async function findRtlFont(preferredPath) {
 const candidates = [
  preferredPath,
  process.env.COUNCIL_PDF_FONT,
  process.platform === 'win32' ? path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'tahoma.ttf') : '',
  process.platform === 'win32' ? path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts', 'arial.ttf') : '',
  process.platform === 'linux' ? '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf' : '',
  process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental/Arial.ttf' : ''
 ].filter(Boolean);
 for (const candidate of candidates) {
  try { await fs.access(candidate); return candidate; } catch {}
 }
 return null;
}
async function writePdf({outputDir,name,title='',paragraphs=[],fontPath}) {
 const PDFDocument=require('pdfkit');
 const { textBidi } = require('bidi-shaper/pdfkit');
 await fs.mkdir(outputDir,{recursive:true});
 const file=path.join(outputDir,safeName(name,'.pdf'));
 const content=[title,...paragraphs].filter(Boolean).join('\n');
 const hasRtl=/[\\u0590-\\u08FF\\uFB1D-\\uFEFF]/u.test(content);
 const rtlFont=hasRtl?await findRtlFont(fontPath):null;
 if(hasRtl&&!rtlFont)throw new Error('pdf_rtl_font_not_found_set_COUNCIL_PDF_FONT');
 await new Promise((resolve,reject)=>{
  const doc=new PDFDocument({margin:50});
  const stream=require('node:fs').createWriteStream(file);
  stream.on('finish',resolve);stream.on('error',reject);doc.on('error',reject);doc.pipe(stream);
  if(rtlFont)doc.font(rtlFont);else doc.font('Helvetica');
  if(title){
   if(/[\\u0590-\\u08FF\\uFB1D-\\uFEFF]/u.test(title))textBidi(doc,title,{align:'right',width:495});
   else doc.fontSize(20).text(title);
   doc.moveDown();
  }
  for(const paragraph of paragraphs){
   const text=String(paragraph);
   if(/[\\u0590-\\u08FF\\uFB1D-\\uFEFF]/u.test(text))textBidi(doc,text,{align:'right',width:495});
   else doc.text(text,{width:495,align:'left'});
   doc.moveDown();
  }
  doc.end();
 });
 return{file,format:'pdf',rtl:Boolean(rtlFont)};
}
module.exports={writeXlsx,writeDocx,writePdf,safeName};
