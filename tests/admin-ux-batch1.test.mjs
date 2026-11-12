import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const admin=file('public/admin.js'),styles=file('public/operations.css'),page=file('src/pages.mjs');
const between=(start,end)=>admin.slice(admin.indexOf(start),admin.indexOf(end,admin.indexOf(start)));

test('admin navigation starts on Overview without hiding specialist tools',()=>{
 const start=admin.slice(admin.indexOf('const tabs=['),admin.indexOf('const navIcons='));
 assert.ok(start.startsWith("const tabs=[['overview','Overview'"));
 assert.match(start,/\['manager','Business controls',null\]/);
 assert.match(admin,/await load\(tabs\[0\]\[0\]\)/);
});

test('main-menu, search and logout warn about unsaved edits',()=>{
 assert.doesNotThrow(()=>new Function(admin),'the browser script must parse');
 assert.match(admin,/function confirmAdminLeave\(\)/);
 assert.match(admin,/adminFormSnapshots=new WeakMap\(\)/);
 assert.match(admin,/adminEditorSnapshots=new WeakMap\(\)/);
 assert.match(admin,/adminCustomDirty\(\)/);
 assert.match(admin,/\[data-tab\].*confirmAdminLeave/);
 assert.match(admin,/async function activate\(item\)\{if\(!\(await confirmAdminLeave\(\)\)\)return/);
 assert.match(admin,/\$\('#logout'\).*confirmAdminLeave/);
 assert.match(admin,/window\.addEventListener\('beforeunload'/);
 assert.match(styles,/\.admin-unsaved-dialog::backdrop/);
});

test('calendar keeps an upcoming agenda and a collapsed, accessible date-based calendar',()=>{
 const calendar=between("else if(name==='bookings')","else if(name==='posts')");
 assert.match(calendar,/const openRecord=id=>/);
 assert.match(calendar,/data-calendar-edit/);
 assert.match(calendar,/id="calendar-month-details"/);
 assert.match(calendar,/data-calendar-day/);
 assert.match(calendar,/id="calendar-day-list"/);
 assert.match(calendar,/type="button" class="calendar-agenda-item"/);
 assert.match(calendar,/r.status==='cancelled'\\|\\|\\(r.end_at<now&&r.status!=='confirmed'\\)/);
 assert.match(styles,/\.calendar-day-button:focus-visible/);
});

test('apartment edits survive add and removal before saving',()=>{
 const apartments=between("else if(name==='apartment-events')","else if(name==='services')");
 assert.match(apartments,/const capture=\(\)=>/);
 assert.match(apartments,/capture\(\);events\.push\(/);
 assert.match(apartments,/capture\(\);const i=Number/);
 assert.match(apartments,/eventEditsPending=true/);
 assert.match(apartments,/adminCustomDirty=\(\)=>eventEditsPending/);
 assert.match(apartments,/serviceDate:'',deadline:''/);
 assert.doesNotMatch(apartments,/serviceDate:'2026-/);
 assert.match(apartments,/if\(!confirm\('Remove this service day/);
 assert.match(apartments,/await api\('admin\/apartment-events',\{events:next\},'PATCH'\)/);
});

test('redundant table explorer controls do not overwhelm existing workflows',()=>{
 assert.match(admin,/Dedicated screens already provide filters/);
 assert.match(admin,/table\.tBodies\[0\]\.rows\.length<12/);
 assert.match(page,/\/admin\.js\?v=20261112-priced-services/);
 assert.match(page,/\/operations\.css\?v=20261112-earnings-calendar/);
});
