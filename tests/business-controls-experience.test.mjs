import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manager=read('public/business-manager.js'),experience=read('public/business-controls-experience.js'),widgets=read('public/business-controls-widgets.js');
const css=read('public/business-controls-experience.css'),growth=read('src/growth.mjs'),app=read('src/app.mjs'),page=read('src/pages.mjs');

test('new business control scripts parse without third-party dependencies',()=>{
 for(const script of [manager,experience,widgets])assert.doesNotThrow(()=>new Script(script));
});
test('all 17 business workspaces have a plain-language explanation and guided actions',()=>{
 const modules=['governance','documents','catalogue','event-operations','backups','exports','privacy','staff','blog-editorial','media-management','review-requests','automations','integrations','analytics','system-health','staff-availability','job-checklists'];
 for(const key of modules){assert.ok(experience.includes("'"+key+"'")||experience.includes(key+':'),key+' must be described');}
 assert.match(experience,/bm-experience-intro/);
 assert.match(experience,/bm-advanced-section/);
 assert.match(experience,/Preserve current event handlers by moving existing card nodes/);
 assert.match(css,/\.bm-advanced-section>summary/);
});
test('media library has secure real upload, gallery, usage, archive and protected delete',()=>{
 assert.match(experience,/mediaGallery\(rows,\{host,api,has,onInsert,onCover\}=\{\}\)/);
 assert.match(experience,/api\('media',\{data,alt:uploadAlt\.value\.trim\(\),filename:chosen\.name\}\)/);
 assert.match(experience,/createImageBitmap\(chosen\)/);
 assert.match(experience,/isUploadPath\(m\.path\)/);
 for(const item of ["['used','Used']","['unused','Unused']","['archived','Archived']","Where is it used?","Copy image link","Remove archived image"])assert.ok(experience.includes(item),item);
 assert.match(growth,/reference_count:countRefs\.get\(item\.path\)/);
 assert.match(growth,/if \(data\.action === 'delete'\)/);
 assert.match(app,/business-controls-experience\.js/);
 assert.match(page,/business-controls-experience\.js\?v=20261105-event-pages/);
});
test('manager keeps existing safeguards and adds guided previews without direct provider delivery',()=>{
 assert.match(manager,/lineItemEditor\(f\)/);
 assert.match(manager,/bm-invoice-total/);
 assert.match(manager,/Preview privacy impact/);
 assert.match(manager,/Completed customer job/);
 assert.match(manager,/Recommended values loaded\. Review and Save to apply/);
 assert.match(manager,/host\.style\.minHeight/);
 assert.match(manager,/window\.FxBusinessExperience\?\.enhance/);
 assert.match(manager,/Draft text ready to copy into Blog/);
 assert.match(manager,/Download link expires after/);
 assert.match(manager,/bm-checklist-task/);
});
test('automation consent uses a permission-aware customer picker and preserves private fallback',()=>{
 assert.match(manager,/if\(context\.has\('leads\.view'\)\)try\{/);
 assert.match(manager,/customerChoices=options\(\(crm\.customers\|\|\[\]\)/);
 assert.match(manager,/customerChoices\?\.length\?'Choose a customer':'Customer ID'/);
 assert.match(manager,/Customer picker unavailable\. Enter a valid customer ID/);
});
test('all primary business widgets are populated from server records without simulating sends',()=>{
 for(const method of ['editorial','reviewInbox','events','staffWeek','analytics','system','catalogue','staffDirectory','automationCards'])assert.match(widgets,new RegExp('function '+method+'\\('));
 assert.match(widgets,/query\.value='\?from='/);
 assert.match(widgets,/Draft automation overview/);
 assert.match(widgets,/Messages sent',0/);
 assert.match(widgets,/Reviewed|Review inbox/);
 assert.match(page,/business-controls-widgets\.js\?v=20261106-batch1-complete/);
});


test('Blog and Media Library share one real thumbnail gallery with upload and insertion actions',()=>{
 const blog=read('public/admin.js');
 assert.match(blog,/Browse Media Library/);
 assert.match(blog,/Quick upload from your device/);
 assert.match(blog,/window\.FxBusinessExperience\.openMediaLibrary/);
 assert.match(blog,/onInsert:addToArticle/);
 assert.match(blog,/onCover:useCover/);
 assert.match(blog,/id="blog-cover-photo"/);
 assert.match(blog,/id="blog-cover-state"/);
 assert.match(blog,/paintCover\(\)/);
 assert.match(blog,/Advanced cover path and description/);
 assert.match(css,/\.blog-cover-visual/);
 assert.match(blog,/editor\.dispatchEvent\(new Event\('input'/);
 assert.match(blog,/form\.elements\.cover\.dispatchEvent\(new Event\('input'/);
 assert.match(experience,/function mediaGallery\(rows,\{host,api,has,onInsert,onCover\}=\{\}\)/);
 assert.match(experience,/async function openMediaLibrary\(\{api,has,onInsert,onCover\}=\{\}\)/);
 assert.match(experience,/dialog\.showModal\(\)/);
 assert.match(experience,/const rows=await api\('media-management'\)/);
 assert.match(experience,/Insert into article/);
 assert.match(experience,/Use as cover image/);
 assert.match(experience,/Archive image/);
 assert.match(experience,/Restore image/);
 assert.match(experience,/Copy image link/);
 assert.match(experience,/Remove archived image/);
 assert.match(experience,/api\('media',\{data,alt:uploadAlt\.value\.trim\(\),filename:chosen\.name\}\)/);
 assert.match(css,/\.bm-media-dialog::backdrop/);
 assert.match(css,/\.bm-media-dialog \.bm-gallery-grid/);
 assert.match(css,/\.blog-photo-panel/);
 assert.match(page,/business-controls-experience\.css\?v=20261105-event-pages/);
 assert.match(page,/admin\.js\?v=20261106-batch1-complete/);
});
test('gallery controls are permission-aware and images cannot be inserted from arbitrary paths',()=>{
 assert.match(experience,/if\(has\?\.\('media\.upload'\)\)title\.append\(uploadButton\)/);
 assert.match(experience,/if\(has\?\.\('media\.upload'\)\)acts\.append/);
 assert.match(experience,/if\(has\?\.\('media\.delete'\)&&m\.archived_at\)/);
 assert.match(experience,/isUploadPath\(m\.path\)/);
 assert.match(experience,/if\(!m\.archived_at&&isUploadPath\(m\.path\)&&onInsert\)/);
 assert.match(read('public/admin.js'),/image\.archived_at\|\|image\.deleted_at/);
 assert.match(manager,/if\(window\.FxBusinessExperience\?\.mediaGallery\)/);
 assert.match(manager,/return;\s*\}\s*\/\/ Keep the existing forms as a fallback/);
});

test('event tabs show isolated subpages instead of scrolling to unrelated forms',()=>{
 assert.match(widgets,/function finishEvents\(host\)/);
 assert.match(widgets,/board\.classList\.add\('bm-x-event-workspace'\)/);
 assert.match(widgets,/tabs\.setAttribute\('role','tablist'\)/);
 assert.match(widgets,/pane\.setAttribute\('role','tabpanel'\)/);
 assert.match(widgets,/pane\.hidden=!selected/);
 assert.match(widgets,/controls\[key\]\.setAttribute\('aria-selected',String\(selected\)\)/);
 assert.match(widgets,/switchView\('requests',true\)/);
 assert.match(widgets,/eventMemory\.eventId=picker\.value/);
 assert.match(widgets,/filter\(a=>a\.campaign_id===event\.id\)/);
 assert.match(widgets,/No technicians assigned to this service day/);
 assert.match(widgets,/No inventory reserved for this service day/);
 assert.match(widgets,/eventMemory\.tab=id/);
 assert.match(widgets,/schedule:\['Schedule','Schedule an accepted resident/);
 assert.match(widgets,/head\.querySelector\('h2'\)\.textContent=title/);
 assert.match(widgets,/pages\[target\]\|\|pages\.overview/);
 assert.match(widgets,/\['resident requests','event staff assignments','allocated event stock'\]\.includes\(title\)/);
 assert.match(manager,/if\(name==='event-operations'\)window\.FxBusinessWidgets\?\.finishEvents\?\.\(host\)/);
 assert.match(experience,/if\(name==='event-operations'\)return/);
 assert.match(css,/\.bm-x-event-pane\[hidden\]\{display:none!important\}/);
 assert.match(css,/\.bm-x-event-tab\[aria-selected=true\]/);
});

test('blog autosaves and credit idempotency use secure UUID fallback on local HTTP',()=>{
 const admin=read('public/admin.js');
 for(const script of [admin,manager]){
  assert.match(script,/const browserUUID=\(\)=>/);
  assert.match(script,/c\?\.getRandomValues/);
  assert.match(script,/bytes\[6\]=\(bytes\[6\]&15\)\|64/);
 }
 assert.match(admin,/const draftKey=p\.id\|\|browserUUID\(\)/);
 assert.match(manager,/idempotency_key:browserUUID\(\)/);
 assert.doesNotMatch(admin,/p\.id\|\|crypto\.randomUUID\(\)/);
});
