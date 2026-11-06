import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const admin=read('public/admin.js'),css=read('public/admin-batch3.css'),pages=read('src/pages.mjs');
const staff=admin.slice(admin.indexOf("else if(name==='users'){"),admin.indexOf("else if(name==='audit'){"));

test('Staff editor starts with both long option sections collapsed and compact summaries',()=>{
 assert.ok(staff.includes('<details class="fx3-role-presets fx3-access-disclosure" id="fx3-role-presets"><summary>'));
 assert.ok(staff.includes('<details class="fx3-permissions fx3-access-disclosure" id="fx3-permissions"><summary>'));
 assert.ok(staff.includes('fx3-preset-compact'));
 assert.ok(staff.includes('fx3-staff-count'));
 assert.ok(staff.includes('Customize individual permissions'));
 assert.ok(staff.includes('Choose role presets instead'));
 assert.ok(staff.includes('Open either section whenever you need it.'));
});

test('Opening one details section closes the other without resetting checkboxes',()=>{
 assert.match(staff,/const presetPanel=formEl\.querySelector\('#fx3-role-presets'\),permissionPanel=formEl\.querySelector\('#fx3-permissions'\)/);
 assert.match(staff,/other\.open=false;panel\.open=true/);
 assert.match(staff,/panel\.addEventListener\('toggle'/);
 assert.match(staff,/if\(panel\.open\)/);
 assert.match(staff,/formEl\.querySelector\('#fx3-go-manual'\)\.onclick/);
 assert.match(staff,/formEl\.querySelector\('#fx3-go-presets'\)\.onclick/);
});

test('Selection totals and saved permissions still derive from actual checked values',()=>{
 assert.match(staff,/\[data-staff-preset\]:checked/);
 assert.match(staff,/fx3-preset-compact/);
 assert.match(staff,/activeChecks\(\)\.length\+' of '\+checks\.length\+' selected'/);
 assert.match(staff,/selected\.flatMap\(item=>item\[2\]\)/);
 assert.match(staff,/checks\.forEach\(c=>\{c\.checked=combined\.has\(c\.name\);\}\)/);
 assert.match(staff,/const granted=activeChecks\(\)\.map\(c=>c\.name\)/);
 assert.match(staff,/permissions:granted/);
 const panelNavigation=staff.slice(staff.indexOf('const openAccessPanel='),staff.indexOf("[presetPanel,permissionPanel].forEach"));
 assert.doesNotMatch(panelNavigation,/\.checked\s*=|\.reset\s*\(|replaceChildren\s*\(/);
});

test('Mobile summaries have touch-safe dimensions, visible controls and versioned CSS',()=>{
 assert.match(css,/details\.fx3-access-disclosure>summary/);
 assert.match(css,/min-height:52px/);
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.ok(pages.includes('/admin-batch3.css?v=20261106-batch3-collapse'));
 assert.doesNotThrow(()=>new Function(admin));
});
