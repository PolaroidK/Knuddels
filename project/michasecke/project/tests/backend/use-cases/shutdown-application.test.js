'use strict';
const assert=require('assert'),load=require('../support/load-use-case');let synced=0;
const run=load('shutdown-application',{_syncOnlineProfileAttendance:()=>synced++});assert.strictEqual(run(),true);assert.strictEqual(synced,1);
