import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/db.mjs';

function withDatabase(run) {
  const dir=mkdtempSync(join(tmpdir(),'fxmyride-schema-'));
  let db;
  try { db=openDatabase(dir); return run(db,dir); }
  finally { db?.close(); rmSync(dir,{recursive:true,force:true}); }
}
const tables=['leads','posts','reviews','sessions','limits','migrations','users','settings',
  'revisions','media','bookings','audit','metrics','customers','vehicles','work_orders',
  'job_assignments','estimates','invoices','payment_records','inventory_items',
  'notification_outbox','managed_pages','page_revisions','url_redirects','maintenance_reminders'];
const cols=(db,table)=>db.prepare('PRAGMA table_info('+table+')').all().map(x=>x.name);

test('Business Manager schema creates every expected table and enforces foreign keys',()=>{
  withDatabase(db=>{
    const found=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name));
    for(const table of tables)assert.ok(found.has(table),'missing '+table);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1);
    for(const table of ['customers','leads']){
      assert.ok(cols(db,table).includes('archived_at'));
      assert.ok(cols(db,table).includes('deleted_at'));
    }
    for(const column of ['address','city','postal_code'])assert.ok(cols(db,'customers').includes(column));
  });
});

test('opening the database twice preserves customer records and schema',()=>{
  const dir=mkdtempSync(join(tmpdir(),'fxmyride-reopen-'));
  try {
    let db=openDatabase(dir);
    db.prepare('INSERT INTO customers(id,name,created_at,updated_at) VALUES(?,?,?,?)')
      .run('customer-test','Test Customer',1,1);
    db.close();
    db=openDatabase(dir);
    assert.equal(db.prepare('SELECT name FROM customers WHERE id=?').get('customer-test').name,'Test Customer');
    assert.equal(db.prepare('SELECT count(*) AS n FROM customers').get().n,1);
    db.close();
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('vehicle, work order, and invoice foreign keys reject orphan references',()=>{
  withDatabase(db=>{
    assert.throws(()=>db.prepare('INSERT INTO vehicles(id,customer_id,created_at) VALUES(?,?,?)')
      .run('vehicle-test','missing-customer',1));
    assert.throws(()=>db.prepare('INSERT INTO payment_records(id,invoice_id,provider,created_at,updated_at) VALUES(?,?,?,?,?)')
      .run('payment-test','missing-invoice','manual',1,1));
    assert.throws(()=>db.prepare('INSERT INTO page_revisions(id,page_id,snapshot_json,user_id,created_at) VALUES(?,?,?,?,?)')
      .run('revision-test','missing-page','{}','owner',1));
  });
});

test('customer lifecycle columns support archive, trash, and restoration without data loss',()=>{
  withDatabase(db=>{
    db.prepare('INSERT INTO customers(id,name,created_at,updated_at) VALUES(?,?,?,?)')
      .run('customer-test','Test Customer',1,1);
    db.prepare('UPDATE customers SET archived_at=? WHERE id=?').run(2,'customer-test');
    assert.equal(db.prepare('SELECT archived_at FROM customers WHERE id=?').get('customer-test').archived_at,2);
    db.prepare('UPDATE customers SET deleted_at=? WHERE id=?').run(3,'customer-test');
    db.prepare('UPDATE customers SET archived_at=NULL,deleted_at=NULL WHERE id=?').run('customer-test');
    const row=db.prepare('SELECT name,archived_at,deleted_at FROM customers WHERE id=?').get('customer-test');
    assert.equal(row.name,'Test Customer');
    assert.equal(row.archived_at,null);
    assert.equal(row.deleted_at,null);
  });
});

test('schema initialization remains additive for existing leads and blog content',()=>{
  withDatabase(db=>{
    db.prepare('INSERT INTO leads(id,name,phone,service,created_at) VALUES(?,?,?,?,?)')
      .run('lead-test','Lead Test','5555555555','Tire',1);
    db.prepare('UPDATE leads SET notes=? WHERE id=?').run('Keep this note','lead-test');
    assert.ok(cols(db,'leads').includes('follow_up_at'));
    assert.ok(cols(db,'posts').includes('seo_title'));
    assert.equal(db.prepare('SELECT notes FROM leads WHERE id=?').get('lead-test').notes,'Keep this note');
  });
});
