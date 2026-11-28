'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {safeName}=require('../artifacts/file-generator.cjs');
test('artifact filenames strip path and invalid characters',()=>{assert.equal(safeName('../bad:name','.pdf'),'..-bad-name.pdf');assert.equal(safeName('report.pdf','.pdf'),'report.pdf');});
