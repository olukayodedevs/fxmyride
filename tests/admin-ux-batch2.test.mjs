import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const main=read('public/admin.js'),addon=read('public/admin-batch2.js');
const manager=read('public/business-manager.js'),gallery=read('public/business-controls-experience.js');
const css=read('public/admin-batch2.css'),pages=read('src/pages.mjs'),app=read('src/app.mjs');
const between=(text,start,end)=>text.slice(text.indexOf(start),text.indexOf(end,text.indexOf(start)));

test('Batch 2 assets are connected and scripts parse',()=>{
 for(const src of [main,addon,manager,gallery])assert.doesNotThrow(()=>new Function(src));
 assert.match(pages,/\/admin-batch2\.css\?v=20261106-batch2/);
 assert.match(pages,/\/admin-batch2\.js\?v=20261106-batch2/);
 assert.match(pages,/\/admin\.js\?v=20261112-priced-services/);
 assert.match(pages,/\/business-manager\.js\?v=20261106-mobile-workspace/);
 assert.match(pages,/\/business-controls-experience\.js\?v=20261106-batch3/);
 assert.match(app,/['"]\/admin-batch2\.js['"]:\['admin-batch2\.js','application\/javascript'\]/);
 assert.match(app,/['"]\/admin-batch2\.css['"]:\['admin-batch2\.css','text\/css'\]/);
});

test('main Services edits each item while preserving the complete settings payload',()=>{
 const source=between(main,"else if(name==='services')","else if(name==='users')");
 for(const text of ['Website packages','Service pages & SEO','data-service-index','Advanced service catalogue','Preview saved page'])
  assert.ok(source.includes(text),text);
 assert.match(source,/confirm\('Change the public starting price/);
 assert.match(source,/packages:catalogue\.packages\.map/);
 assert.match(source,/services:catalogue\.services\.map/);
 assert.match(source,/admin\/services',next,'PATCH'/);
 assert.match(source,/confirmAdminLeave\(\)/);
 assert.match(source,/adminMarkFormClean/);
});

test('Blog preserves its existing editor, autosaves, history and adds safe grouped editing',()=>{
 assert.match(main,/Publish or schedule this article on the public website/);
 assert.match(main,/const autosaveStatus=document\.createElement/);
 assert.match(main,/Saved revisions/);
 assert.match(main,/window\.FxBusinessExperience\.openMediaLibrary/);
 for(const key of ["function enhanceBlog()","1. Write","2. Images","3. SEO & publishing","body-editor","fx2-editor-actions"])
  assert.ok(addon.includes(key),key);
 assert.match(addon,/form\.addEventListener\('invalid'/);
 assert.match(addon,/form\.elements\.published\.checked=false/);
 assert.match(addon,/window\.fx2RecoveredArticle=null/);
});

test('Manual and verified review workflows remain separate, accessible and permission-safe',()=>{
 assert.match(main,/\['Published',r=>r\.published\?'Yes':'No'\]/);
 assert.match(addon,/function enhanceReviews/);
 assert.match(addon,/review-requests/);
 assert.match(addon,/\['published','Published'\]/);
 assert.match(addon,/\['sample','Sample data'\]/);
 assert.match(manager,/if\(!window\.FxBusinessWidgets\?\.reviewInbox\)/);
 assert.match(main,/Samples cannot be converted into genuine reviews/);
 assert.match(main,/permission:!!d\.permission/);
});

test('Settings are grouped and individually saved with current server settings',()=>{
 for(const name of ['Contact & hours','Brand colours','Homepage','Buttons & labels'])
  assert.ok(addon.includes(name),name);
 assert.match(addon,/const current=await requestSettings\('GET'\)/);
 assert.match(addon,/await requestSettings\('PATCH',current\)/);
 assert.match(addon,/window\.FxAdminUI\?\.markFieldsClean/);
 assert.match(main,/saved\.sort\(\);adminFormSnapshots\.set/);
 assert.match(addon,/Preview only\. Nothing is published/);
 assert.match(manager,/bm-pref-groups/);
 assert.match(manager,/Restore recommended values/);
});

test('Apartment service day picker preserves existing drafts and save authorization',()=>{
 const code=between(main,"else if(name==='apartment-events')","else if(name==='services')");
 assert.match(addon,/function enhanceApartmentEvents/);
 assert.match(addon,/fx2-apartment-picker/);
 assert.match(addon,/list\.forEach\(\(section,n\)=>\{section\.hidden=n!==index/);
 assert.match(code,/capture\(\);events\.push/);
 assert.match(code,/capture\(\);const i/);
 assert.match(code,/adminCustomDirty=\(\)=>eventEditsPending/);
 assert.match(code,/admin\/apartment-events',\{events:next\},'PATCH'/);
});

test('Business Controls preserves tool access, improves catalogue, media and editorial recovery',()=>{
 assert.match(addon,/function enhanceManager/);
 assert.match(manager,/window\.fxRequestedBusinessTool/);
 assert.match(manager,/Edit an existing service/);
 assert.match(manager,/eligibility:original\.eligibility\|\|\{\}/);
 assert.match(manager,/Price history/);
 assert.match(manager,/Open as a new blog draft/);
 assert.match(gallery,/bm-gallery-workspace/);
 assert.match(gallery,/bm-gallery-reference-list/);
 assert.match(gallery,/Remove archived image/);
 assert.match(gallery,/api\('media-management',\{action:'references'/);
});

test('Mobile tables render readable labels and values rather than blank record shells',()=>{
 assert.match(manager,/class="bm-data-label"/);
 assert.match(manager,/class="bm-data-value"/);
 assert.match(manager,/raw===null\|\|raw===undefined\|\|raw===''\?'—'/);
 assert.match(css,/\.bm-data-table td::before\{content:none!important;display:none!important\}/);
 assert.match(css,/\.bm-data-table \.bm-data-value\{display:block!important/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/@media\(max-width:400px\)/);
 assert.match(css,/focus-visible/);
 assert.match(css,/prefers-reduced-motion/);
});
