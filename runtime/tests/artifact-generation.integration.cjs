'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { writeXlsx, writeDocx, writePdf } = require('../artifacts/file-generator.cjs');

test('XLSX, DOCX and PDF exports create non-empty readable files', async t => {
  const outputDir = await fs.mkdtemp(path.join(os.tmpdir(), 'council-artifacts-'));
  t.after(() => fs.rm(outputDir, { recursive: true, force: true }));

  const xlsx = await writeXlsx({
    outputDir,
    name: 'agent-report',
    sheets: [{
      name: 'Reports',
      columns: [{ header: 'Stage', key: 'stage', width: 24 }, { header: 'Result', key: 'result', width: 60 }],
      rows: [{ stage: 'architect', result: 'Plan ready' }]
    }]
  });
  const docx = await writeDocx({
    outputDir,
    name: 'agent-report',
    title: 'Council Room report',
    paragraphs: ['A report produced by the council.'],
    tables: [{ rows: [['Stage', 'Result'], ['architect', 'Plan ready']] }]
  });
  const pdf = await writePdf({
    outputDir,
    name: 'agent-report',
    title: 'Council Room report',
    paragraphs: ['A report produced by the council.']
  });

  const persianPdf = await writePdf({
    outputDir,
    name: 'persian-report',
    title: 'گزارش شورای ایجنت‌ها',
    paragraphs: ['درخواست: بررسی گزارش مالی 2026', 'مبلغ نهایی: 1,234.50']
  });
  assert.equal(persianPdf.rtl, true);
  assert.ok((await fs.stat(persianPdf.file)).size > 200);

  for (const artifact of [xlsx, docx, pdf]) {
    const stat = await fs.stat(artifact.file);
    assert.ok(stat.isFile());
    assert.ok(stat.size > 200);
  }
  assert.equal((await fs.readFile(xlsx.file)).subarray(0, 2).toString(), 'PK');
  assert.equal((await fs.readFile(docx.file)).subarray(0, 2).toString(), 'PK');
  assert.match((await fs.readFile(pdf.file)).subarray(0, 8).toString(), /^%PDF-/);
});
