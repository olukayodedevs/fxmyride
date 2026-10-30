import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';
import {adminAPI} from '../src/admin-api.mjs';

test('operations routes enforce module-specific view and mutation permissions',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-ops-permissions-'));
 const db=openDatabase(dir);
 try{
  const staff=(permissions)=>({id:'staff',username:'staff',name:'Staff',is_owner:0,active:1,permissions:JSON.stringify(permissions)});
  const api=(user,method,view,data={})=>adminAPI(db,user,'operations',method,data,new URLSearchParams({view}),{});
  assert.throws(()=>api(staff(['leads.view']),'GET','communications'),{status:403});
  assert.throws(()=>api(staff(['communications.view']),'GET','inventory'),{status:403});
  assert.throws(()=>api(staff(['communications.view']),'POST','communications',{action:'communication_draft'}),{status:403});
  assert.throws(()=>api(staff(['communications.manage']),'POST','communications',{action:'automation_rule'}),{status:403});
  assert.throws(()=>api(staff(['inventory.view']),'POST','inventory',{action:'inventory_item'}),{status:403});
  assert.throws(()=>api(staff(['reports.view']),'POST','overview',{action:'unknown_action'}),{status:403});
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
