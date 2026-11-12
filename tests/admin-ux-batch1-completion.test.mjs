import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const admin=read('public/admin.js'),addon=read('public/admin-batch1.js');
const manager=read('public/business-manager.js'),widgets=read('public/business-controls-widgets.js');
const css=read('public/operations.css'),page=read('src/pages.mjs'),app=read('src/app.mjs');

test('Batch 1 front-end scripts parse and the application serves them',()=>{
 for(const script of [admin,addon,manager,widgets])assert.doesNotThrow(()=>new Function(script));
 assert.match(app,/\/admin-batch1\.js/);
 assert.match(page,/admin-batch1\.js\?v=20261106-batch1-complete/);
 assert.match(page,/admin\.js\?v=20261107-customer-dialog/);
 assert.match(page,/business-manager\.js\?v=20261106-mobile-workspace/);
 assert.match(page,/business-controls-widgets\.js\?v=20261106-batch2/);
});

test('all nine daily-operation pages have their required UI paths',()=>{
 for(const name of ['handleRequests','handleJobs','handleCustomer','handleDispatch','handleInventory','handleComposer'])
  assert.ok(addon.includes('function '+name+'('),name);
 assert.match(admin,/const tabs=\[\['overview','Overview'/);
 assert.match(admin,/adminHasUnsavedChanges/);
 assert.match(admin,/adminCustomDirty=\(\)=>eventEditsPending/);
 assert.match(admin,/ops-quick-links/);
 assert.match(admin,/data-calendar-edit/);
 assert.match(admin,/id="calendar-month-details"/);
 assert.match(admin,/id="calendar-day-list"/);
 assert.match(admin,/data-calendar-day/);
 assert.match(admin,/metricGrid\(\[additionalMetrics\[1\],priorityMetrics\[3\]/);
});

test('record dialogs preserve original backend actions and allow safe closing',()=>{
 assert.match(addon,/const manage=button\.onclick/);
 assert.match(addon,/Manage job and billing/);
 assert.match(addon,/Assign or reassign/);
 assert.match(addon,/Discard the unsaved request changes/);
 assert.match(addon,/aria-modal','true'/);
 assert.match(addon,/returnFocus\.focus/);
 assert.match(addon,/Record parts used/);
 assert.match(addon,/\[data-crm-step/);
 assert.doesNotMatch(addon,/fetch\(/);
});

test('communication drafts use three steps with a no-send preview',()=>{
 for(const label of ['1. Customer & template','2. Write message','3. Review & save draft',
                     'No email or SMS will be sent','No invoice linked'])
  assert.ok(addon.includes(label),label);
 assert.match(addon,/form\.replaceChildren\(nav,\.\.\.steps,messageError,navigation\)/);
 assert.match(addon,/missing template details/);
});

test('service-day request actions are linked without automatic conversion',()=>{
 assert.match(widgets,/focusAction\('requests','Update a resident request'\)/);
 assert.match(widgets,/focusAction\('requests','Create draft work order'\)/);
 assert.match(widgets,/focusAction\('schedule','Schedule accepted resident'\)/);
 assert.match(widgets,/has\('events.convert'\)/);
 assert.match(widgets,/has\('bookings.manage'\)/);
 assert.match(widgets,/current\.getDate\(\)\+1/);
});

test('checklist templates preserve existing work and analytics gets focused categories',()=>{
 assert.match(manager,/bm-checklist-templates/);
 assert.match(manager,/Existing tasks are kept; duplicates are skipped/);
 assert.match(manager,/const additions=tasks\.filter/);
 assert.match(manager,/action:'add',work_order_id:id,label,required:true/);
 assert.match(manager,/bm-analytics-tabs/);
 assert.match(manager,/aria-pressed/);
});

test('mobile, drawer, keyboard and reduced-motion styling are provided',()=>{
 for(const pattern of [/fx-batch1-dialog::backdrop/,/#edit\.is-detail-drawer/,
   /\.fx-compose-step\[hidden\]/,/\.calendar-view-controls/,
   /\.bm-checklist-templates/,/\.bm-analytics-tabs/,
   /focus-visible/,/prefers-reduced-motion/,/@media\(max-width:700px\)/])assert.match(css,pattern);
});
