import {createHash, randomUUID} from 'node:crypto';
import {requirePermission} from './permissions.mjs';
import {settings} from './settings.mjs';
import {invoicePdf} from './invoice-pdf.mjs';
import {assertSensitiveAction} from './governance.mjs';
import {quoteService} from './commercial-events.mjs';

const fail = (message, status = 400) => { throw Object.assign(Error(message), {status}); };
const hash = value => createHash('sha256').update(value).digest('hex');
const money = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000;
const parse = (value, fallback = {}) => { try { return JSON.parse(value); } catch { return fallback; } };
const transaction = (db, fn) => {
 db.exec('SAVEPOINT financial_write');
 try { const result = fn(); db.exec('RELEASE financial_write'); return result; }
 catch (error) { db.exec('ROLLBACK TO financial_write; RELEASE financial_write'); throw error; }
};
const recordEvent = (db, userId, invoiceId, action, metadata = {}) => db.prepare(
 'INSERT INTO financial_document_events(id,invoice_id,user_id,action,metadata_json,created_at) VALUES(?,?,?,?,?,?)'
).run(randomUUID(), invoiceId, userId || 'system', action, JSON.stringify(metadata), Date.now());

export function migrateFinancialDocuments(db) {
 const columns = db.prepare('PRAGMA table_info(invoices)').all().map(c => c.name);
 if (!columns.includes('invoice_number')) db.exec("ALTER TABLE invoices ADD COLUMN invoice_number TEXT NOT NULL DEFAULT ''");
 if (!columns.includes('issued_at')) db.exec('ALTER TABLE invoices ADD COLUMN issued_at INTEGER');
 const cacheColumns = db.prepare('PRAGMA table_info(invoice_pdf_cache)').all().map(c => c.name);
 if (!cacheColumns.includes('pdf_sha256')) db.exec("ALTER TABLE invoice_pdf_cache ADD COLUMN pdf_sha256 TEXT NOT NULL DEFAULT ''");
 if (!cacheColumns.includes('snapshot_sha256')) db.exec("ALTER TABLE invoice_pdf_cache ADD COLUMN snapshot_sha256 TEXT NOT NULL DEFAULT ''");
 db.exec(`
  CREATE TABLE IF NOT EXISTS invoice_work_orders(
   invoice_id TEXT NOT NULL REFERENCES invoices(id),work_order_id TEXT NOT NULL REFERENCES work_orders(id),
   PRIMARY KEY(invoice_id,work_order_id)
  );
  CREATE INDEX IF NOT EXISTS idx_invoice_work_orders_job ON invoice_work_orders(work_order_id,invoice_id);
  CREATE TABLE IF NOT EXISTS financial_number_sequences(year INTEGER PRIMARY KEY,next_number INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS financial_invoice_snapshots(
   invoice_id TEXT PRIMARY KEY REFERENCES invoices(id),invoice_number TEXT NOT NULL UNIQUE,
   snapshot_json TEXT NOT NULL,snapshot_sha256 TEXT NOT NULL,issued_at INTEGER NOT NULL,
   issued_by TEXT NOT NULL,origin TEXT NOT NULL DEFAULT 'issued'
  );
  CREATE TABLE IF NOT EXISTS financial_credit_notes(
   id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),number TEXT NOT NULL UNIQUE,
   subtotal_cents INTEGER NOT NULL CHECK(subtotal_cents>=0),tax_cents INTEGER NOT NULL CHECK(tax_cents>=0),
   total_cents INTEGER NOT NULL CHECK(total_cents>0),reason TEXT NOT NULL,snapshot_json TEXT NOT NULL,
   created_by TEXT NOT NULL,created_at INTEGER NOT NULL,idempotency_key TEXT UNIQUE
  );
  CREATE INDEX IF NOT EXISTS idx_financial_credits_invoice ON financial_credit_notes(invoice_id);
  CREATE TABLE IF NOT EXISTS financial_invoice_corrections(
   id TEXT PRIMARY KEY,original_invoice_id TEXT NOT NULL REFERENCES invoices(id),
   replacement_invoice_id TEXT NOT NULL REFERENCES invoices(id),credit_note_id TEXT NOT NULL REFERENCES financial_credit_notes(id),
   reason TEXT NOT NULL,created_by TEXT NOT NULL,created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS financial_legal_holds(
   id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),reason TEXT NOT NULL,
   active INTEGER NOT NULL DEFAULT 1,created_by TEXT NOT NULL,created_at INTEGER NOT NULL,
   released_by TEXT NOT NULL DEFAULT '',released_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_financial_holds_invoice ON financial_legal_holds(invoice_id,active);
  CREATE TABLE IF NOT EXISTS financial_document_events(
   id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL REFERENCES invoices(id),user_id TEXT NOT NULL,
   action TEXT NOT NULL,metadata_json TEXT NOT NULL DEFAULT '{}',created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_financial_events_invoice ON financial_document_events(invoice_id,created_at);
  CREATE TABLE IF NOT EXISTS financial_period_locks(
   period TEXT PRIMARY KEY,locked_at INTEGER NOT NULL,locked_by TEXT NOT NULL,reason TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS financial_payment_keys(
   key TEXT PRIMARY KEY,payment_id TEXT NOT NULL REFERENCES payment_records(id),invoice_id TEXT NOT NULL REFERENCES invoices(id)
  );
  CREATE TRIGGER IF NOT EXISTS immutable_invoice_snapshot_update BEFORE UPDATE ON financial_invoice_snapshots
   BEGIN SELECT RAISE(ABORT,'Issued invoice snapshots are immutable'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_invoice_snapshot_delete BEFORE DELETE ON financial_invoice_snapshots
   BEGIN SELECT RAISE(ABORT,'Issued invoice snapshots are retained'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_issued_invoice_financials BEFORE UPDATE ON invoices
   WHEN EXISTS(SELECT 1 FROM financial_invoice_snapshots WHERE invoice_id=OLD.id)
   AND (NEW.id IS NOT OLD.id OR NEW.estimate_id IS NOT OLD.estimate_id OR NEW.customer_id IS NOT OLD.customer_id
    OR NEW.work_order_id IS NOT OLD.work_order_id OR NEW.currency IS NOT OLD.currency OR NEW.lines_json IS NOT OLD.lines_json
    OR NEW.subtotal_cents IS NOT OLD.subtotal_cents OR NEW.tax_cents IS NOT OLD.tax_cents
    OR NEW.total_cents IS NOT OLD.total_cents OR NEW.created_at IS NOT OLD.created_at
    OR NEW.invoice_number IS NOT OLD.invoice_number OR NEW.issued_at IS NOT OLD.issued_at)
   BEGIN SELECT RAISE(ABORT,'Issued financial fields are immutable; use a credit note'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_issued_invoice_draft BEFORE UPDATE OF status ON invoices
   WHEN NEW.status='draft' AND EXISTS(SELECT 1 FROM financial_invoice_snapshots WHERE invoice_id=OLD.id)
   BEGIN SELECT RAISE(ABORT,'Issued invoices cannot return to draft'); END;
  CREATE TRIGGER IF NOT EXISTS protect_invoice_delete BEFORE DELETE ON invoices
   WHEN EXISTS(SELECT 1 FROM financial_invoice_snapshots WHERE invoice_id=OLD.id)
    OR EXISTS(SELECT 1 FROM financial_legal_holds WHERE invoice_id=OLD.id AND active=1)
   BEGIN SELECT RAISE(ABORT,'Financial documents and legal holds must be retained'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_credit_update BEFORE UPDATE ON financial_credit_notes
   BEGIN SELECT RAISE(ABORT,'Issued credit notes are immutable'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_credit_delete BEFORE DELETE ON financial_credit_notes
   BEGIN SELECT RAISE(ABORT,'Issued credit notes are retained'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_document_event_update BEFORE UPDATE ON financial_document_events
   BEGIN SELECT RAISE(ABORT,'Document history is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS immutable_document_event_delete BEFORE DELETE ON financial_document_events
   BEGIN SELECT RAISE(ABORT,'Document history is append-only'); END;
 `);
 // Additive, repeatable backfill: existing PDFs keep their primary work order.
 db.exec(`INSERT OR IGNORE INTO invoice_work_orders(invoice_id,work_order_id)
  SELECT id,work_order_id FROM invoices WHERE work_order_id IS NOT NULL AND work_order_id!=''`);
 // Preserve existing issued records before any subsequent customer/brand edits.
 // The origin distinguishes a preserved legacy state from a historical original.
 if (!db.prepare('SELECT name FROM migrations WHERE name=?').get('financial-documents-v1')) {
  transaction(db, () => {
   const legacy = db.prepare(`SELECT i.* FROM invoices i WHERE i.status IN ('sent','issued','paid','void')
    OR EXISTS(SELECT 1 FROM payment_records p WHERE p.invoice_id=i.id AND p.status='received')`).all();
   for (const invoice of legacy) issueInvoice(db, invoice.id, 'migration', 'legacy_import', true);
   db.prepare('INSERT INTO migrations(name) VALUES(?)').run('financial-documents-v1');
  });
 }
}

export function invoiceCacheDays(db) {
 const n = parse(db.prepare("SELECT value FROM settings WHERE key='business_preferences.documents'").get()?.value).invoice_pdf_cache_days;
 return [1, 7, 30, 90].includes(n) ? n : 30;
}

export function pruneInvoiceDocumentCache(db, now = Date.now()) {
 const result = db.prepare('DELETE FROM invoice_pdf_cache WHERE expires_at<=? OR created_at<=?').run(now, now - invoiceCacheDays(db) * 86400000);
 return {pruned: Number(result.changes), financial_records_deleted: 0};
}

function totalsFor(db, data) {
 let lines = data.lines;
 if (data.catalogue_services !== undefined) {
  if (!Array.isArray(data.catalogue_services) || !data.catalogue_services.length || data.catalogue_services.length > 40) fail('Choose between 1 and 40 catalogue services.');
  lines = data.catalogue_services.flatMap(input => quoteService(db, input).items);
 }
 if (!Array.isArray(lines) || !lines.length || lines.length > 40) fail('Check financial line items.');
 const defaultRate = data.tax_rate === undefined ? 0.13 : Number(data.tax_rate);
 const bps = Math.round(defaultRate * 10000);
 if (!Number.isFinite(defaultRate) || defaultRate < 0 || defaultRate > 0.3 || Math.abs(bps / 10000 - defaultRate) > 1e-9) fail('Use a valid tax rate with at most four decimal places.');
 let subtotal = 0, tax = 0;
 const items = lines.map(line => {
  if (typeof line.description !== 'string' || !line.description.trim() || line.description.length > 250
   || !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 10000 || !money(line.unit_cents)) fail('Check financial line items.');
  const rate = data.catalogue_services !== undefined ? line.tax_rate_bps : bps;
  if (!Number.isInteger(rate) || rate < 0 || rate > 3000) fail('Check the line tax rate.');
  const amount = line.quantity * line.unit_cents;
  subtotal += amount;
  // Each line has a fixed integer rate. Rounding once per line is reproducible.
  tax += Math.round(amount * rate / 10000);
  const item = {description: line.description.trim(), quantity: line.quantity, unit_cents: line.unit_cents, tax_rate_bps: rate};
  if (data.catalogue_services !== undefined) {
   item.service_id = line.service_id; item.price_id = line.price_id;
   if (Number.isSafeInteger(line.cost_cents)) item.cost_cents = line.cost_cents;
  }
  return item;
 });
 // Preserve the established rounding rule for manually entered estimates.
 if (data.catalogue_services === undefined) tax = Math.round(subtotal * bps / 10000);
 if (!money(subtotal) || !money(tax) || !money(subtotal + tax)) fail('Financial total is too large.');
 return {lines_json: JSON.stringify({items, tax_rate: bps / 10000, tax_rounding: data.catalogue_services === undefined ? 'document' : 'line'}), subtotal_cents: subtotal, tax_cents: tax, total_cents: subtotal + tax};
}

function selectInvoice(db, id) {
 const invoice = db.prepare('SELECT * FROM invoices WHERE id=?').get(String(id || ''));
 if (!invoice) fail('Invoice not found.', 404);
 return invoice;
}
function linkedJobs(db, invoice) {
 const ids=db.prepare('SELECT work_order_id FROM invoice_work_orders WHERE invoice_id=? ORDER BY rowid').all(invoice.id).map(row=>row.work_order_id);
 return ids.length?ids:[invoice.work_order_id];
}
function validatedJobIds(db,data,primary) {
 const values=data.work_order_ids===undefined?[primary.id]:data.work_order_ids;
 if(!Array.isArray(values)||!values.length||values.length>20||values.some(id=>typeof id!=='string'||!id))fail('Select between 1 and 20 jobs for the invoice.');
 const ids=[...new Set(values)];
 if(!ids.includes(primary.id))fail('The current job must be included on the invoice.');
 for(const id of ids){const job=selectJob(db,id);if(job.customer_id!==primary.customer_id)fail('All invoice jobs must belong to this customer.',409);}
 return ids;
}
function linkInvoiceJobs(db,invoiceId,ids){
 const insert=db.prepare('INSERT OR IGNORE INTO invoice_work_orders(invoice_id,work_order_id) VALUES(?,?)');
 for(const id of ids)insert.run(invoiceId,id);
}
function selectJob(db, id) {
 const job = db.prepare('SELECT * FROM work_orders WHERE id=?').get(String(id || ''));
 if (!job || job.deleted_at) fail('Choose an active work order.');
 const customer = db.prepare('SELECT * FROM customers WHERE id=?').get(job.customer_id);
 if (!customer) fail('The work order needs a valid customer.');
 if (job.vehicle_id) {
  const vehicle = db.prepare('SELECT customer_id FROM vehicles WHERE id=?').get(job.vehicle_id);
  if (vehicle?.customer_id !== job.customer_id) fail('Vehicle and customer do not match.');
 }
 return job;
}
function periodOpen(db, timestamp) {
 const period = new Date(timestamp).toISOString().slice(0, 7);
 if (db.prepare('SELECT period FROM financial_period_locks WHERE period=?').get(period)) fail('This accounting period is locked.', 409);
}
function reasonText(value) {
 if (typeof value !== 'string' || value.trim().length < 5 || value.length > 1000) fail('Enter a reason between 5 and 1000 characters.');
 return value.trim();
}
function nextInvoiceNumber(db, year) {
 const sequence = db.prepare('SELECT next_number FROM financial_number_sequences WHERE year=?').get(year)?.next_number || 1;
 db.prepare('INSERT INTO financial_number_sequences(year,next_number) VALUES(?,?) ON CONFLICT(year) DO UPDATE SET next_number=excluded.next_number').run(year, sequence + 1);
 return 'FX-' + year + '-' + String(sequence).padStart(6, '0');
}
function snapshotParts(db, invoice) {
 const current = settings(db);
 const identity = parse(db.prepare("SELECT value FROM settings WHERE key='business_preferences.business'").get()?.value);
 const customer = db.prepare('SELECT * FROM customers WHERE id=?').get(invoice.customer_id);
 const job = db.prepare('SELECT * FROM work_orders WHERE id=?').get(invoice.work_order_id);
 const vehicle = job?.vehicle_id ? db.prepare('SELECT * FROM vehicles WHERE id=?').get(job.vehicle_id) : null;
 const jobs=linkedJobs(db,invoice).map(id=>db.prepare('SELECT id,title,vehicle_id FROM work_orders WHERE id=?').get(id)).filter(Boolean);
 const keep = (value, keys) => value ? Object.fromEntries(keys.map(key => [key, value[key] ?? ''])) : null;
 return {
  schema_version: 3, invoice: {...invoice},
  customer: keep(customer, ['id', 'name', 'email', 'phone', 'address', 'city', 'postal_code']),
  job: keep(job, ['id', 'title', 'vehicle_id']), jobs:jobs.map(row=>keep(row,['id','title','vehicle_id'])),
  vehicle: keep(vehicle, ['id', 'year', 'make', 'model', 'plate']),
  business: {name: identity.legal_name || 'FxMyRide', address: identity.address || '', tax_registration: identity.tax_registration || '', email: current.email, phone: current.phoneLive?current.phone:'', service_areas: current.areas, website: 'fxmyride.ca'},
  // The original invoice is reproducible. Later receipts/credits are separate records.
  payments: []
 };
}
function issueInvoice(db, id, userId, origin = 'issued', legacy = false) {
 const invoice = selectInvoice(db, id);
 const prior = db.prepare('SELECT * FROM financial_invoice_snapshots WHERE invoice_id=?').get(invoice.id);
 if (prior) return {invoice, snapshot: parse(prior.snapshot_json), existing: true};
 if (!legacy && ['void','deleted'].includes(invoice.status)) fail('A void or deleted invoice cannot be issued.', 409);
 if (!legacy) { selectJob(db, invoice.work_order_id); periodOpen(db, Date.now()); periodOpen(db, invoice.created_at); }
 const now = Date.now();
 const invoice_number = invoice.invoice_number || nextInvoiceNumber(db, new Date(now).getUTCFullYear());
 const status = legacy ? invoice.status : 'sent';
 db.prepare('UPDATE invoices SET invoice_number=?,issued_at=?,status=?,updated_at=? WHERE id=?').run(invoice_number, now, status, now, id);
 const updated = selectInvoice(db, id), snapshot = snapshotParts(db, updated);
 const snapshot_json = JSON.stringify(snapshot);
 db.prepare('INSERT INTO financial_invoice_snapshots(invoice_id,invoice_number,snapshot_json,snapshot_sha256,issued_at,issued_by,origin) VALUES(?,?,?,?,?,?,?)').run(id, invoice_number, snapshot_json, hash(snapshot_json), now, userId, origin);
 db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(id);
 recordEvent(db, userId, id, origin === 'legacy_import' ? 'invoice.legacy_preserved' : 'invoice.issued', {invoice_number});
 return {invoice: updated, snapshot, existing: false};
}
function invoiceBalance(db, invoice) {
 const paid = db.prepare("SELECT COALESCE(SUM(amount_cents),0) total FROM payment_records WHERE invoice_id=? AND status='received'").get(invoice.id).total;
 const credits = db.prepare('SELECT COALESCE(SUM(total_cents),0) total FROM financial_credit_notes WHERE invoice_id=?').get(invoice.id).total;
 return {paid_cents: paid, credited_cents: credits, balance_cents: Math.max(0, invoice.total_cents - credits - paid), customer_credit_cents: Math.max(0, paid + credits - invoice.total_cents)};
}

export function getInvoiceDocument(db, id, options = {}) {
 const invoice = selectInvoice(db, id), now = options.now ?? Date.now();
 if(invoice.status==='deleted')fail('This draft invoice was deleted.',404);
 pruneInvoiceDocumentCache(db, now);
 const record = db.prepare('SELECT * FROM financial_invoice_snapshots WHERE invoice_id=?').get(id);
 let snapshot;
 if (record) {
  if (hash(record.snapshot_json) !== record.snapshot_sha256) fail('Invoice snapshot integrity check failed.', 409);
  snapshot = parse(record.snapshot_json, null);
  if (!snapshot?.invoice || snapshot.invoice.id !== id) fail('Invoice snapshot is invalid.', 409);
 } else snapshot = snapshotParts(db, invoice);
 // Older issued invoices intentionally retained pre-logo PDF snapshots.
 // The normal VIEW now uses a clearly labelled branding-only copy with the
 // current website logo. original=1 exposes the legally exact old artifact.
 // Neither path changes historical invoice amounts, snapshots or original PDF cache.
 if (record && !(Number(snapshot.schema_version)>=2) && !options.original) {
  const live = settings(db);
  const copy = {
   ...snapshot,
   business: {...snapshot.business, phone:live.phoneLive?live.phone:'', website:'fxmyride.ca'}
  };
  const pdf = invoicePdf({
   ...copy, draft:false, logoBranding:true, documentTitle:'INVOICE COPY',
   note:'Branded copy with current logo and contact details. The original issued invoice and its financial amounts are unchanged.'
  });
  if(options.userId) recordEvent(db,options.userId,id,options.download?'document.branded_copy.downloaded':'document.branded_copy.viewed',{original_snapshot:record.snapshot_sha256});
  const customerName=String(snapshot.customer?.name||'Customer').normalize('NFKD').replace(/[^a-zA-Z0-9 -]/g,'').trim().replace(/\s+/g,'_').slice(0,70)||'Customer';
  const number=snapshot.invoice.invoice_number||'FX-'+id.slice(0,8).toUpperCase();
  return {pdf,invoice:snapshot.invoice,customer:snapshot.customer,snapshot,filename:customerName+'_'+number+'_BRANDED_COPY.pdf',regenerated:true,issued:true,brandedCopy:true};
 }
 // Rendering changes must invalidate stale pre-logo cached PDFs even when the
 // legally immutable invoice snapshot has not changed.
 const fingerprint = hash('fxmyride-invoice-render-v3-logo-black-svg|' + (record?.snapshot_sha256 || hash(JSON.stringify(snapshot))));
 const candidate = db.prepare('SELECT pdf,pdf_sha256,snapshot_sha256 FROM invoice_pdf_cache WHERE invoice_id=?').get(id);
 const cached = candidate && candidate.snapshot_sha256 === fingerprint && candidate.pdf_sha256 === hash(candidate.pdf) ? candidate : null;
 let pdf = cached ? Buffer.from(cached.pdf) : null;
 if (!pdf) {
  pdf = invoicePdf({...snapshot, draft: !record, logoBranding:snapshot.schema_version>=2});
  db.prepare('INSERT OR REPLACE INTO invoice_pdf_cache(invoice_id,pdf,created_at,expires_at,pdf_sha256,snapshot_sha256) VALUES(?,?,?,?,?,?)').run(id, pdf, now, now + invoiceCacheDays(db) * 86400000, hash(pdf), fingerprint);
  recordEvent(db, options.userId, id, 'document.generated', {issued: !!record});
 }
 if (options.userId) recordEvent(db, options.userId, id, options.download ? 'document.downloaded' : 'document.viewed', {cached: !!cached});
 const customerName = String(snapshot.customer?.name || 'Customer').normalize('NFKD').replace(/[^a-zA-Z0-9 -]/g, '').trim().replace(/\s+/g, '_').slice(0, 70) || 'Customer';
 const number = snapshot.invoice.invoice_number || 'FX-' + id.slice(0, 8).toUpperCase();
 return {pdf, invoice: snapshot.invoice, customer: snapshot.customer, snapshot, filename: customerName + '_' + number + '.pdf', regenerated: !cached, issued: !!record};
}

export function getCreditNoteDocument(db, id, options = {}) {
 const credit = db.prepare('SELECT * FROM financial_credit_notes WHERE id=?').get(String(id || ''));
 if (!credit) fail('Credit note not found.', 404);
 const original = db.prepare('SELECT * FROM financial_invoice_snapshots WHERE invoice_id=?').get(credit.invoice_id);
 if (!original || hash(original.snapshot_json) !== original.snapshot_sha256) fail('Invoice snapshot integrity check failed.', 409);
 const source = parse(original.snapshot_json), invoice = {
  id: credit.id, invoice_number: credit.number, created_at: credit.created_at, issued_at: credit.created_at,
  lines_json: JSON.stringify([{description: 'Credit against ' + original.invoice_number + ': ' + credit.reason, quantity: 1, unit_cents: credit.subtotal_cents}]),
  subtotal_cents: credit.subtotal_cents, tax_cents: credit.tax_cents, total_cents: credit.total_cents
 };
 const pdf = invoicePdf({...source, invoice, payments: [], documentTitle: 'CREDIT NOTE', logoBranding:source.schema_version>=2, note: 'This credit adjusts ' + original.invoice_number + '. Accounting record only. No external refund was processed.'});
 if (options.userId) recordEvent(db, options.userId, credit.invoice_id, options.download ? 'credit_note.downloaded' : 'credit_note.viewed', {credit_note_id: id});
 return {pdf, invoice, customer: source.customer, filename: credit.number + '.pdf', issued: true, regenerated: true};
}

function creditNote(db, user, data, audit) {
 const invoice = selectInvoice(db, data.invoice_id || data.id);
 if (invoice.status === 'void') fail('Choose an active issued invoice.');
 const issued = db.prepare('SELECT * FROM financial_invoice_snapshots WHERE invoice_id=?').get(invoice.id);
 if (!issued) fail('Issue the invoice before recording a credit note.', 409);
 periodOpen(db, Date.now());
 const reason = reasonText(data.reason);
 const total = data.amount_cents;
 if (!money(total) || total === 0) fail('Enter a positive credit amount in cents.');
 const key = data.idempotency_key === undefined ? null : String(data.idempotency_key);
 if (key !== null && (!key || key.length > 150)) fail('Invalid idempotency key.');
 if (key) {
  const prior = db.prepare('SELECT * FROM financial_credit_notes WHERE idempotency_key=?').get(key);
  if (prior) {
   if (prior.invoice_id !== invoice.id || prior.total_cents !== total || prior.reason !== reason) fail('Idempotency key was used for another credit.', 409);
   return {ok: true, id: prior.id, existing: true};
  }
 }
 const balance = invoiceBalance(db, invoice);
 if (total > invoice.total_cents - balance.credited_cents) fail('Credit exceeds the remaining invoice value.', 409);
 const remainingTotal = invoice.total_cents - balance.credited_cents;
 const remainingTax = invoice.tax_cents - db.prepare('SELECT COALESCE(SUM(tax_cents),0) total FROM financial_credit_notes WHERE invoice_id=?').get(invoice.id).total;
 const tax = total === remainingTotal ? remainingTax : Math.min(remainingTax, Math.round(total * invoice.tax_cents / Math.max(1, invoice.total_cents)));
 const subtotal = total - tax, id = randomUUID(), now = Date.now();
 const n = db.prepare('SELECT COUNT(*) n FROM financial_credit_notes WHERE invoice_id=?').get(invoice.id).n + 1;
 const number = issued.invoice_number + '-CN' + String(n).padStart(2, '0');
 const snapshot = {schema_version: 1, number, invoice_number: issued.invoice_number, source_snapshot_sha256: issued.snapshot_sha256, subtotal_cents: subtotal, tax_cents: tax, total_cents: total, reason, created_at: now};
 db.prepare('INSERT INTO financial_credit_notes(id,invoice_id,number,subtotal_cents,tax_cents,total_cents,reason,snapshot_json,created_by,created_at,idempotency_key) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id, invoice.id, number, subtotal, tax, total, reason, JSON.stringify(snapshot), user.id, now, key);
 recordEvent(db, user.id, invoice.id, 'credit_note.issued', {credit_note_id: id, amount_cents: total});
 audit('credit_note.issued', id);
 return {ok: true, id, number, accounting_record_only: true, external_refund_processed: false, ...invoiceBalance(db, invoice)};
}

export function handleFinancialDocumentsAPI({db, user, route, method, data = {}, query = new URLSearchParams(), config = {}, audit = () => {}}) {
 if (route !== 'finance' && route !== 'documents') return undefined;
 if (route === 'documents') {
  requirePermission(user, 'documents.view');
  if (method === 'GET') {
   const id = query.get('id');
   const retention = {invoice_pdf_cache_days: invoiceCacheDays(db), finalized_policy: 'Retained indefinitely until a separately authorized review; no automatic financial deletion.', financial_records_auto_delete: false, compliance_verified: false};
   if (id) {
    const invoice = selectInvoice(db, id);
    return {retention, invoice: {...invoice, ...invoiceBalance(db, invoice)}, snapshot: db.prepare('SELECT invoice_number,snapshot_sha256,issued_at,issued_by,origin FROM financial_invoice_snapshots WHERE invoice_id=?').get(id) || null, holds: db.prepare('SELECT * FROM financial_legal_holds WHERE invoice_id=? ORDER BY created_at DESC').all(id), events: db.prepare('SELECT * FROM financial_document_events WHERE invoice_id=? ORDER BY created_at DESC LIMIT 500').all(id), credit_notes: db.prepare('SELECT * FROM financial_credit_notes WHERE invoice_id=? ORDER BY created_at DESC').all(id)};
   }
   return {retention, documents: db.prepare(`SELECT i.id,i.invoice_number,i.status,i.total_cents,i.created_at,i.issued_at,
     customer.name customer_name,s.snapshot_sha256,s.origin,c.created_at cache_created_at,c.expires_at cache_expires_at,
     (SELECT COUNT(*) FROM financial_legal_holds h WHERE h.invoice_id=i.id AND h.active=1) legal_holds
     FROM invoices i LEFT JOIN customers customer ON customer.id=i.customer_id
     LEFT JOIN financial_invoice_snapshots s ON s.invoice_id=i.id LEFT JOIN invoice_pdf_cache c ON c.invoice_id=i.id
     WHERE i.status!='deleted' ORDER BY i.created_at DESC LIMIT 2000`).all(), holds: db.prepare('SELECT * FROM financial_legal_holds ORDER BY created_at DESC LIMIT 500').all(), events: db.prepare('SELECT * FROM financial_document_events ORDER BY created_at DESC LIMIT 500').all()};
  }
  if (method !== 'POST') fail('Method not allowed.', 405);
  requirePermission(user, 'documents.manage');
  if (data.action === 'cache_prune') {
   const result = pruneInvoiceDocumentCache(db); audit('documents.cache_pruned', String(result.pruned)); return {ok: true, ...result};
  }
  if (data.action === 'purge_preview') {
   return {cache_entries: db.prepare('SELECT invoice_id,created_at,expires_at FROM invoice_pdf_cache WHERE expires_at<=? OR created_at<=?').all(Date.now(), Date.now() - invoiceCacheDays(db) * 86400000), financial_records_eligible: 0, financial_records_deleted: 0};
  }
  if (data.action === 'legal_hold') {
   requirePermission(user, 'documents.hold');
   const invoice = selectInvoice(db, data.invoice_id), reason = reasonText(data.reason), id = randomUUID();
   return transaction(db, () => {
    db.prepare('INSERT INTO financial_legal_holds(id,invoice_id,reason,created_by,created_at) VALUES(?,?,?,?,?)').run(id, invoice.id, reason, user.id, Date.now());
    recordEvent(db, user.id, invoice.id, 'legal_hold.created', {hold_id: id}); audit('documents.hold_created', id); return {ok: true, id};
   });
  }
  if (data.action === 'release_hold') {
   requirePermission(user, 'documents.hold');
   assertSensitiveAction(db, user, data, 'documents.release_hold');
   const hold = db.prepare('SELECT * FROM financial_legal_holds WHERE id=? AND active=1').get(String(data.id || ''));
   if (!hold) fail('Active legal hold not found.', 404);
   reasonText(data.reason);
   return transaction(db, () => {
    db.prepare('UPDATE financial_legal_holds SET active=0,released_by=?,released_at=? WHERE id=?').run(user.id, Date.now(), hold.id);
    recordEvent(db, user.id, hold.invoice_id, 'legal_hold.released', {hold_id: hold.id, reason: data.reason}); audit('documents.hold_released', hold.id); return {ok: true};
   });
  }
  fail('Unknown document action.');
 }
 requirePermission(user, 'finance.view');
 if (method === 'GET') return {
  estimates: db.prepare('SELECT * FROM estimates ORDER BY created_at DESC LIMIT 2000').all(),
  invoices: db.prepare("SELECT * FROM invoices WHERE status!='deleted' ORDER BY created_at DESC LIMIT 2000").all().map(i => ({...i, ...invoiceBalance(db, i), work_order_ids: linkedJobs(db,i)})),
  payments: db.prepare('SELECT * FROM payment_records ORDER BY created_at DESC LIMIT 3000').all(),
  credit_notes: db.prepare('SELECT * FROM financial_credit_notes ORDER BY created_at DESC LIMIT 2000').all(),
  corrections: db.prepare('SELECT * FROM financial_invoice_corrections ORDER BY created_at DESC LIMIT 1000').all(),
  period_locks: db.prepare('SELECT * FROM financial_period_locks ORDER BY period DESC').all()
 };
 if (method !== 'POST') fail('Method not allowed.', 405);
 requirePermission(user, 'finance.manage');
 const now = Date.now(), action = String(data.action || '');
 if(action==='invoice_from_booking'){
  // Explicit one-tap draft. Reuse saved quoted prices rather than retyping each line.
  // Never silently create a second invoice for work that has already been billed.
  const primary=selectJob(db,data.work_order_id);
  if(primary.status==='cancelled')fail('Cancelled jobs cannot be invoiced from a booking.',409);
  const group=primary.booking_group_id||primary.id;
  const jobs=db.prepare(`SELECT w.id,w.title,w.customer_id,w.status,p.unit_cents
   FROM work_orders w LEFT JOIN work_order_pricing p ON p.work_order_id=w.id
   WHERE (w.booking_group_id=? OR w.id=?) AND w.deleted_at IS NULL AND w.status!='cancelled'
   ORDER BY p.sort_order,w.created_at,w.id`).all(group,group);
  if(!jobs.length||jobs.length>20||jobs.some(j=>j.customer_id!==primary.customer_id))
   fail('This booking has no invoiceable jobs.',409);
  const missing=jobs.filter(j=>j.unit_cents===null||j.unit_cents===undefined);
  if(missing.length)fail('Set a price for every service in Modify booking before creating its invoice.',409);
  const totals=totalsFor(db,{lines:jobs.map(job=>({
   description:job.title.split(' — ')[0].slice(0,250),quantity:1,unit_cents:job.unit_cents
  })),tax_rate:data.tax_rate===undefined?0.13:data.tax_rate});
  periodOpen(db,now);
  return transaction(db,()=>{
   const ids=jobs.map(j=>j.id),marks=ids.map(()=>'?').join(',');
   const prior=db.prepare(`SELECT DISTINCT i.id FROM invoices i
     LEFT JOIN invoice_work_orders link ON link.invoice_id=i.id
     WHERE i.status!='deleted' AND (i.work_order_id IN (${marks}) OR link.work_order_id IN (${marks}))
     LIMIT 1`).get(...ids,...ids);
   if(prior)fail('This booking already has an invoice. Open Billing to review or edit it instead of making a duplicate.',409);
   const invoiceId=randomUUID();
   db.prepare(`INSERT INTO invoices(id,work_order_id,customer_id,status,currency,lines_json,
     subtotal_cents,tax_cents,total_cents,created_at,updated_at)
     VALUES(?,?,?,'draft','CAD',?,?,?,?,?,?)`)
    .run(invoiceId,primary.id,primary.customer_id,totals.lines_json,totals.subtotal_cents,
      totals.tax_cents,totals.total_cents,now,now);
   linkInvoiceJobs(db,invoiceId,ids);
   recordEvent(db,user.id,invoiceId,'invoice.created_from_booking',{job_ids:ids});
   audit('invoice.created_from_booking',invoiceId);
   return {ok:true,id:invoiceId,work_order_ids:ids,total_cents:totals.total_cents,existing:false};
  });
 }
 if (action === 'estimate' || action === 'invoice_direct') {
  const job = selectJob(db, data.work_order_id), totals = totalsFor(db, data), id = randomUUID();
  const jobIds=action==='invoice_direct'?validatedJobIds(db,data,job):[job.id];
  periodOpen(db, now);
  const table = action === 'estimate' ? 'estimates' : 'invoices';
  return transaction(db, () => {
   db.prepare(`INSERT INTO ${table}(id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,'draft','CAD',?,?,?,?,?,?)`).run(id, job.id, job.customer_id, totals.lines_json, totals.subtotal_cents, totals.tax_cents, totals.total_cents, now, now);
   if(table==='invoices')linkInvoiceJobs(db,id,jobIds);
   audit(action === 'estimate' ? 'estimate.created' : 'invoice.created', id); return {ok: true, id};
  });
 }
 if (action === 'estimate_status') {
  const estimate = db.prepare('SELECT * FROM estimates WHERE id=?').get(String(data.id || ''));
  if (!estimate) fail('Estimate not found.', 404);
  if (!['draft', 'sent', 'accepted', 'declined'].includes(data.status)) fail('Invalid estimate status.');
  if (db.prepare('SELECT id FROM invoices WHERE estimate_id=?').get(estimate.id)) fail('An invoiced estimate cannot be changed.', 409);
  const transitions = {draft: ['draft', 'sent', 'accepted', 'declined'], sent: ['sent', 'accepted', 'declined'], accepted: ['accepted'], declined: ['declined', 'draft']};
  if (!transitions[estimate.status]?.includes(data.status)) fail('This estimate status transition is not allowed.', 409);
  periodOpen(db, estimate.created_at);
  db.prepare('UPDATE estimates SET status=?,updated_at=? WHERE id=?').run(data.status, now, estimate.id); audit('estimate.status', estimate.id); return {ok: true};
 }
 if (action === 'invoice') {
  return transaction(db, () => {
   const estimate = db.prepare('SELECT * FROM estimates WHERE id=?').get(String(data.estimate_id || ''));
   if (!estimate) fail('Estimate not found.', 404);
   const prior = db.prepare("SELECT id FROM invoices WHERE estimate_id=? AND status!='deleted'").get(estimate.id);
   if (prior) return {ok: true, id: prior.id, existing: true};
   if (estimate.status === 'declined') fail('A declined estimate cannot become an invoice.', 409);
   selectJob(db, estimate.work_order_id); periodOpen(db, now);
   const id = randomUUID();
   db.prepare("INSERT INTO invoices(id,estimate_id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,?,'draft',?,?,?,?,?,?,?)").run(id, estimate.id, estimate.work_order_id, estimate.customer_id, estimate.currency, estimate.lines_json, estimate.subtotal_cents, estimate.tax_cents, estimate.total_cents, now, now);
   linkInvoiceJobs(db,id,[estimate.work_order_id]);
   audit('invoice.created', id); return {ok: true, id};
  });
 }
 if(action==='invoice_edit') {
  // Draft-only replacement, not a new invoice: prevents accidental double billing.
  const totals=totalsFor(db,data);
  return transaction(db,()=>{
   const invoice=selectInvoice(db,data.id);
   if(invoice.status!=='draft'||invoice.issued_at||invoice.invoice_number||
     db.prepare('SELECT 1 FROM financial_invoice_snapshots WHERE invoice_id=?').get(invoice.id))
    fail('Issued or finalized invoices cannot be edited. Use a credit note and corrected invoice.',409);
   if(db.prepare('SELECT 1 FROM payment_records WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_credit_notes WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_legal_holds WHERE invoice_id=? AND active=1').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_invoice_corrections WHERE original_invoice_id=? OR replacement_invoice_id=?').get(invoice.id,invoice.id))
    fail('This invoice has financial history. Use a documented correction.',409);
   periodOpen(db,now);periodOpen(db,invoice.created_at);
   db.prepare('UPDATE invoices SET lines_json=?,subtotal_cents=?,tax_cents=?,total_cents=?,updated_at=? WHERE id=?')
    .run(totals.lines_json,totals.subtotal_cents,totals.tax_cents,totals.total_cents,now,invoice.id);
   db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(invoice.id);
   recordEvent(db,user.id,invoice.id,'invoice.draft_edited',{previous_total_cents:invoice.total_cents,new_total_cents:totals.total_cents});
   audit('invoice.draft_edited',invoice.id);
   return {ok:true,id:invoice.id,...totals};
  });
 }
 if(action==='invoice_delete') {
  // Keep an audit tombstone; issued, paid, credited, corrected and held invoices remain immutable.
  if(!user.is_owner)fail('Only the owner can delete a draft invoice.',403);
  return transaction(db,()=>{
   const invoice=selectInvoice(db,data.id);
   if(invoice.status!=='draft'||invoice.issued_at||invoice.invoice_number)fail('Only unissued draft invoices can be deleted. Void or correct issued invoices instead.',409);
   if(db.prepare('SELECT 1 FROM financial_invoice_snapshots WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM payment_records WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_credit_notes WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_legal_holds WHERE invoice_id=?').get(invoice.id)||
      db.prepare('SELECT 1 FROM financial_invoice_corrections WHERE original_invoice_id=? OR replacement_invoice_id=?').get(invoice.id,invoice.id))
    fail('This invoice has financial history and cannot be deleted.',409);
   periodOpen(db,now);periodOpen(db,invoice.created_at);
   db.prepare("UPDATE invoices SET status='deleted',updated_at=? WHERE id=?").run(now,invoice.id);
   db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(invoice.id);
   recordEvent(db,user.id,invoice.id,'invoice.draft_deleted',{previous_status:'draft'});
   audit('invoice.draft_deleted',invoice.id);
   return {ok:true,id:invoice.id,deleted:true};
  });
 }
 if (action === 'invoice_issue' || action === 'invoice_status') {
  if (action === 'invoice_issue') requirePermission(user, 'finance.approve');
  return transaction(db, () => {
   const invoice = selectInvoice(db, data.id);
   if(invoice.status==='deleted')fail('This draft invoice was deleted.',409);
   const status = action === 'invoice_issue' ? 'sent' : data.status;
   if (!['draft', 'sent', 'void'].includes(status)) fail('Invalid invoice status.');
   if (status === 'sent') {
    requirePermission(user, 'finance.approve');
    const result = issueInvoice(db, invoice.id, user.id); audit('invoice.issued', invoice.id); return {ok: true, id: invoice.id, invoice_number: result.invoice.invoice_number, existing: result.existing};
   }
   const issued = db.prepare('SELECT invoice_id FROM financial_invoice_snapshots WHERE invoice_id=?').get(invoice.id);
   if (issued && status === 'draft') fail('An issued invoice cannot return to draft. Use a correction.', 409);
   const balance = invoiceBalance(db, invoice);
   if (status === 'void' && (balance.paid_cents || balance.credited_cents)) fail('Paid or credited invoices require credit-note records.', 409);
   periodOpen(db, now); periodOpen(db, invoice.created_at);
   db.prepare('UPDATE invoices SET status=?,updated_at=? WHERE id=?').run(status, now, invoice.id);
   db.prepare('DELETE FROM invoice_pdf_cache WHERE invoice_id=?').run(invoice.id);
   recordEvent(db, user.id, invoice.id, 'invoice.status', {status}); audit('invoice.status', invoice.id); return {ok: true};
  });
 }
 if (action === 'payment') {
  return transaction(db, () => {
   const invoice = selectInvoice(db, data.invoice_id);
   if (invoice.status === 'void' || invoice.status==='deleted') fail('Choose an active invoice.');
   if (!money(data.amount_cents) || data.amount_cents === 0) fail('Enter a valid payment amount.');
   const provider = String(data.provider || '').trim(), reference = String(data.provider_reference || '').trim();
   if (!['cash', 'etransfer', 'card', 'cheque', 'other'].includes(provider) || reference.length > 150) fail('Choose a payment method.');
   const key = data.idempotency_key === undefined ? '' : String(data.idempotency_key);
   if (data.idempotency_key !== undefined && (!key || key.length > 150)) fail('Invalid idempotency key.');
   const prior = key ? db.prepare('SELECT p.* FROM financial_payment_keys k JOIN payment_records p ON p.id=k.payment_id WHERE k.key=?').get(key)
    : reference ? db.prepare("SELECT * FROM payment_records WHERE invoice_id=? AND provider=? AND provider_reference=? AND status='received'").get(invoice.id, provider, reference) : null;
   if (prior) {
    if (prior.invoice_id !== invoice.id || prior.amount_cents !== data.amount_cents || prior.provider !== provider || prior.provider_reference !== reference) fail('Payment reference or idempotency key was already used.', 409);
    return {ok: true, id: prior.id, existing: true};
   }
   if (data.amount_cents > invoiceBalance(db, invoice).balance_cents) fail('Payment exceeds the outstanding invoice balance.');
   periodOpen(db, now);
   issueInvoice(db, invoice.id, user.id);
   const id = randomUUID();
   db.prepare("INSERT INTO payment_records(id,invoice_id,provider,provider_reference,status,amount_cents,created_at,updated_at) VALUES(?,?,?,?,'received',?,?,?)").run(id, invoice.id, provider, reference, data.amount_cents, now, now);
   if (key) db.prepare('INSERT INTO financial_payment_keys(key,payment_id,invoice_id) VALUES(?,?,?)').run(key, id, invoice.id);
   const balance = invoiceBalance(db, invoice);
   db.prepare('UPDATE invoices SET status=?,updated_at=? WHERE id=?').run(balance.balance_cents === 0 ? 'paid' : 'sent', now, invoice.id);
   // The issued PDF remains the original document; payment records are separate.
   recordEvent(db, user.id, invoice.id, 'payment.recorded', {payment_id: id, amount_cents: data.amount_cents}); audit('payment.recorded', id);
   return {ok: true, id, ...balance, external_payment_processed: false};
  });
 }
 if (action === 'credit_note') {
  requirePermission(user, 'finance.approve');
  return transaction(db, () => creditNote(db, user, data, audit));
 }
 if (action === 'invoice_correct') {
  requirePermission(user, 'finance.approve');
  const reason = reasonText(data.reason), totals = totalsFor(db, data);
  return transaction(db, () => {
   const original = selectInvoice(db, data.id);
   if(original.status==='deleted')fail('A deleted draft cannot be corrected.',409);
   if (invoiceBalance(db, original).credited_cents) fail('This invoice already has credits. Review them before creating a correction.', 409);
   const credit = creditNote(db, user, {...data, invoice_id: original.id, amount_cents: original.total_cents, reason}, audit);
   const id = randomUUID();
   db.prepare("INSERT INTO invoices(id,work_order_id,customer_id,status,currency,lines_json,subtotal_cents,tax_cents,total_cents,created_at,updated_at) VALUES(?,?,?,'draft',?,?,?,?,?,?,?)").run(id, original.work_order_id, original.customer_id, original.currency, totals.lines_json, totals.subtotal_cents, totals.tax_cents, totals.total_cents, now, now);
   linkInvoiceJobs(db,id,linkedJobs(db,original));
   db.prepare('INSERT INTO financial_invoice_corrections(id,original_invoice_id,replacement_invoice_id,credit_note_id,reason,created_by,created_at) VALUES(?,?,?,?,?,?,?)').run(randomUUID(), original.id, id, credit.id, reason, user.id, now);
   recordEvent(db, user.id, original.id, 'invoice.corrected', {replacement_invoice_id: id, credit_note_id: credit.id}); audit('invoice.corrected', original.id);
   return {ok: true, id, original_invoice_id: original.id, credit_note_id: credit.id, replacement_status: 'draft', external_refund_processed: false};
  });
 }
 if (action === 'period_lock' || action === 'period_unlock') {
  requirePermission(user, 'finance.approve'); assertSensitiveAction(db, user, data, 'finance.' + action);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(data.period || ''))) fail('Choose an accounting period as YYYY-MM.');
  const reason = reasonText(data.reason);
  if (action === 'period_lock') db.prepare('INSERT INTO financial_period_locks(period,locked_at,locked_by,reason) VALUES(?,?,?,?) ON CONFLICT(period) DO UPDATE SET locked_at=excluded.locked_at,locked_by=excluded.locked_by,reason=excluded.reason').run(data.period, now, user.id, reason);
  else db.prepare('DELETE FROM financial_period_locks WHERE period=?').run(data.period);
  audit('finance.' + action, data.period); return {ok: true};
 }
 fail('Unknown finance action.');
}
