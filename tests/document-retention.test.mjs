import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

const owner={id:'owner',username:'owner',name:'Owner',is_owner:1,permissions:'[]',active:1};
const staff={id:'staff',username:'staff',name:'Staff',is_owner:0,permissions:'[]',active:1};
function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),'fx-documents-'));
 const db=openDatabase(dir);
 try {
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner','test',1,1)").run();
  const call=(user,method='GET',data={})=>adminAPI(db,user,'business-preferences',method,data,new URLSearchParams(),{});
  return fn({db,call});
 } finally {db.close();rmSync(dir,{recursive:true,force:true});}
}
test('document retention defaults to 30 days and persists allowed values',()=>{
 fixture(({call})=>{
  assert.equal(call(owner).preferences.documents.invoice_pdf_cache_days,30);
  call(owner,'POST',{group:'documents',values:{invoice_pdf_cache_days:7}});
  assert.equal(call(owner).preferences.documents.invoice_pdf_cache_days,7);
 });
});
test('document cache policy rejects unsupported values and unprivileged changes',()=>{
 fixture(({call})=>{
  assert.throws(()=>call(owner,'POST',{group:'documents',values:{invoice_pdf_cache_days:0}}),{status:400});
  assert.throws(()=>call(owner,'POST',{group:'documents',values:{invoice_pdf_cache_days:3650}}),{status:400});
  assert.throws(()=>call(staff,'POST',{group:'documents',values:{invoice_pdf_cache_days:7}}),{status:403});
 });
});
