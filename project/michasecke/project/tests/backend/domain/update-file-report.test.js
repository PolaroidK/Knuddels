'use strict';
const assert=require('assert'),load=require('../support/load-app-module'),App={};
load('server/domain/update-file-report.js',App);const files=Array.from({length:194},(_,index)=>'server/datei-'+index+'.js');
const report=App._buildUpdateFileReport({files:files,maxCharacters:180});
assert.strictEqual(report.count,194);assert.strictEqual(report.label,'194 geänderte Dateien');assert(report.names.length<194);assert.match(report.details,/weitere/);
