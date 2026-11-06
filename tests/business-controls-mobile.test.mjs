import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=file('public/business-manager.js'),css=file('public/business-manager.css'),app=file('src/app.mjs'),page=file('src/pages.mjs');
test('backup actions have specific labels and cannot create archives without a key',()=>{
 assert.match(js,/submitLabel:'Create & verify backup'/);
 assert.match(js,/button\.disabled=true/);
 assert.match(js,/configured\?'Creates an encrypted archive/);
 assert.match(js,/Restore verification is not ready/);
 assert.match(js,/submitLabel:'Verify restore'/);
 assert.match(js,/Schedule encrypted backups/);
});
test('provider screen identifies incomplete integrations instead of claiming success',()=>{
 assert.match(js,/Square · Tap to Pay/);
 assert.match(js,/cdn\.simpleicons\.org/);
 assert.match(js,/logo\.onerror/);
 assert.match(js,/Payments off by default/);
 assert.match(js,/This does not prove the provider is connected/);
 assert.match(js,/aria-pressed/);
 assert.match(app,/img-src 'self' data: blob: https:\/\/cdn\.simpleicons\.org/);
});
test('mobile tables use labeled records and navigation remains compact',()=>{
 assert.match(js,/class="bm-data-table"/);
 assert.match(js,/data-label/);
 assert.match(js,/bm-nav-bar/);
 assert.match(css,/\.bm-data-table td::before/);
 assert.match(css,/\.bm-navigation\{display:flex;flex-wrap:nowrap/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(page,/business-manager\.js\?v=20261106-mobile-workspace/);
});
test('workspace tabs use the icon-led connected style from the approved reference',()=>{
 assert.match(js,/data-bm-category="operations" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false"/);
 assert.match(js,/data-bm-category="management" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false"/);
 assert.match(js,/icon\('wrench'\)/);
 assert.match(js,/icon\('settings'\)/);
 assert.match(js,/Run the business/);
 assert.match(js,/Manage the business/);
 assert.match(css,/\.bm-category-switch\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:0/);
 assert.match(css,/\.bm-category-switch button\[aria-pressed=true\]/);
 assert.match(css,/\.bm-category-switch button:focus-visible/);
 assert.match(page,/business-manager\.css\?v=20261106-mobile-workspace/);
 assert.match(page,/business-manager\.js\?v=20261106-mobile-workspace/);
});
test('all allowed business tools appear as accessible full-width icon rows',()=>{
 assert.match(js,/class="bm-tool-row"/);
 assert.match(js,/class="bm-tool-icon"/);
 assert.match(js,/icon\(toolMeta\[key\]\?\.\[1\]\)/);
 assert.match(js,/class="bm-tool-chevron"/);
 for(const item of ['Appointments & Events','Jobs & Checklists','Technicians & Availability','Invoices & Documents','Media Library','Integration Centre'])assert.ok(js.includes(item));
 assert.match(css,/\.bm-navigation \.bm-tool-row\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.bm-tool-name\{/);
 assert.match(css,/\.bm-navigation \.bm-tool-row\[aria-current=true\]/);
});
test('tool navigation scrolls after content render, including repeat clicks and job checklists',()=>{
 const show=js.slice(js.indexOf('async function show('),js.indexOf('async function render('));
 assert.ok(show.indexOf('await render(name,host)')<show.lastIndexOf('if(scroll)revealBusinessContent(host)'));
 assert.match(show,/if\(active===name&&!force\)\{if\(scroll\)revealBusinessContent\(host\);return;\}/);
 assert.match(show,/if\(navigating\)\{pendingTool=\{name,force,scroll\};return;\}/);
 assert.match(show,/if\(pending\)void show\(pending.name,pending\)/);
 assert.doesNotMatch(show,/host\.scrollIntoView/);
 assert.match(show,/host\.style\.minHeight=previousHeight\+'px'/);
 assert.match(show,/finally\{host\.style\.minHeight=''/);
 assert.match(js,/requestAnimationFrame\(\(\)=>requestAnimationFrame\(jump\)\)/);
 assert.match(js,/scrollIntoView\(\{behavior:reduced\?'auto':'smooth',block:'start',inline:'nearest'\}\)/);
 assert.match(js,/if\(name==='job-checklists'\)/);
 assert.match(js,/addSectionHeader\(host,'job-checklists'\)/);
 assert.match(js,/window\.FxBusinessExperience\?\.enhance\?\.\('job-checklists',host\)/);
 assert.match(js,/revealBusinessContent\(host\)/);
 assert.match(css,/#bm-content\{scroll-margin-top:22px/);
});
test('system health reports observed environment without claiming production acceptance',()=>{
 assert.match(js,/A healthy development database does not prove/);
 assert.match(js,/No recorded errors in the last 24 hours/);
});
