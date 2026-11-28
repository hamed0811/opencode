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
async function writePdf({outputDir,name,title='',paragraphs=[]}){
 const PDFDocument=require('pdfkit');await fs.mkdir(outputDir,{recursive:true});const file=path.join(outputDir,safeName(name,'.pdf'));
 await new Promise((resolve,reject)=>{const doc=new PDFDocument({margin:50});const stream=require('node:fs').createWriteStream(file);stream.on('finish',resolve);stream.on('error',reject);doc.pipe(stream);if(title)doc.fontSize(20).text(title);doc.moveDown();for(const p of paragraphs){doc.fontSize(12).text(String(p),{paragraphGap:10});doc.moveDown();}doc.end();});return{file,format:'pdf'};
}
module.exports={writeXlsx,writeDocx,writePdf,safeName};
