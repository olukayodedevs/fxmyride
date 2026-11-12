import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDatabase} from '../src/db.mjs';
import {getInvoiceDocument} from '../src/financial-documents.mjs';

test('legacy issued invoices get an optional branded copy without rewriting financial evidence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'fx-invoice-logo-copy-'));
 const db=openDatabase(dir);
 try{
  const id=randomUUID(),cid=randomUUID(),jobId=randomUUID(),now=Date.now();
  db.prepare("INSERT INTO users(id,username,name,password_hash,is_owner,created_at) VALUES('owner','owner','Owner','unused',1,?)").run(now);
  db.prepare('INSERT INTO customers(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(cid,'Sample Customer',now,now);
  db.prepare('INSERT INTO work_orders(id,customer_id,title,created_at,updated_at) VALUES(?,?,?,?,?)').run(jobId,cid,'Oil Change',now,now);
  const invoice={id,invoice_number:'FX-2026-000001',status:'sent',created_at:now,issued_at:now,
   lines_json:JSON.stringify([{description:'Essential Oil Change',quantity:1,unit_cents:6999}]),
   subtotal_cents:6999,tax_cents:910,total_cents:7909};
  db.prepare('INSERT INTO invoices(id,work_order_id,customer_id,status,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at,invoice_number,issued_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
   .run(id,jobId,cid,'sent',invoice.lines_json,invoice.subtotal_cents,invoice.tax_cents,invoice.total_cents,now,now,invoice.invoice_number,now);
  const snapshot={schema_version:1,invoice,customer:{name:'Sample Customer'},job:{title:'Oil Change'},
   business:{name:'FxMyRide',email:'info@fxmyride.ca',phone:'548-577-5223'},payments:[]};
  const json=JSON.stringify(snapshot),sha=createHash('sha256').update(json).digest('hex');
  db.prepare('INSERT INTO financial_invoice_snapshots(invoice_id,invoice_number,snapshot_json,snapshot_sha256,issued_at,issued_by,origin) VALUES(?,?,?,?,?,?,?)')
   .run(id,invoice.invoice_number,json,sha,now,'owner','legacy_import');
  // Simulate an old cached PDF created before the logo renderer update.
  const stale=Buffer.from('%PDF-old-version');
  db.prepare('INSERT INTO invoice_pdf_cache(invoice_id,pdf,created_at,expires_at,pdf_sha256,snapshot_sha256) VALUES(?,?,?,?,?,?)')
   .run(id,stale,now,now+86400000,createHash('sha256').update(stale).digest('hex'),sha);
  const original=getInvoiceDocument(db,id,{userId:'owner',original:true});
  assert.equal(original.regenerated,true,'Outdated branding cache must be refreshed');
  assert.notDeepEqual(original.pdf,stale);
  assert.match(original.pdf.toString('latin1'),/MOBILE AUTOMOTIVE SERVICES/);
  assert.match(original.pdf.toString('latin1'),/548-577-5223/);
  const originalCache=Buffer.from(db.prepare('SELECT pdf FROM invoice_pdf_cache WHERE invoice_id=?').get(id).pdf);
  const normal=getInvoiceDocument(db,id,{userId:'owner'});
  assert.equal(normal.brandedCopy,true,'Normal legacy invoice preview should now show the website logo');
  assert.match(normal.pdf.toString('latin1'),/Mobile Tire & Auto Services/);
  assert.match(normal.filename,/BRANDED_COPY.pdf$/);
  assert.deepEqual(Buffer.from(db.prepare('SELECT pdf FROM invoice_pdf_cache WHERE invoice_id=?').get(id).pdf),originalCache,
   'Default branded preview must not alter the signed original invoice artifact');
  const copy=getInvoiceDocument(db,id,{brandCopy:true,userId:'owner',download:true});
  const raw=copy.pdf.toString('latin1');
  assert.equal(copy.brandedCopy,true);
  assert.match(raw,/Mobile Tire & Auto Services/);
  assert.match(raw,/INVOICE COPY/);
  assert.doesNotMatch(raw,/548-577-5223/,'Do not repeat the old unverified phone number');
  assert.match(copy.filename,/BRANDED_COPY.pdf$/);
  assert.equal(db.prepare('SELECT snapshot_sha256 FROM financial_invoice_snapshots WHERE invoice_id=?').get(id).snapshot_sha256,sha);
  assert.equal(db.prepare('SELECT snapshot_json FROM financial_invoice_snapshots WHERE invoice_id=?').get(id).snapshot_json,json);
  assert.deepEqual(Buffer.from(db.prepare('SELECT pdf FROM invoice_pdf_cache WHERE invoice_id=?').get(id).pdf),originalCache,'Original issued PDF cache remains unchanged');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM financial_document_events WHERE invoice_id=? AND action='document.branded_copy.downloaded'").get(id).n,1);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
