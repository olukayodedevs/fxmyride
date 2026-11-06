import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manager=read('public/business-manager.js');
const css=read('public/business-manager.css');
const pages=read('src/pages.mjs');
const open=manager.slice(manager.indexOf('async function open(ctx)'),manager.indexOf("window.addEventListener('beforeunload'",manager.indexOf('async function open(ctx)')));

test('Business Controls keeps Operations and Management artwork while both tool menus are closed initially',()=>{
 assert.match(open,/class="bm-category-menu"/);
 assert.match(open,/class="bm-category-switch" role="group"/);
 assert.match(open,/data-bm-category="operations" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false"/);
 assert.match(open,/data-bm-category="management" aria-controls="bm-tool-nav" aria-expanded="false" aria-pressed="false"/);
 assert.match(open,/icon\('wrench'\)/);
 assert.match(open,/icon\('settings'\)/);
 assert.match(open,/class="bm-navigation" id="bm-tool-nav" aria-label="Tools in selected workspace" hidden/);
 assert.match(css,/\.bm-workspace \.bm-navigation\[hidden\]\{display:none!important\}/);
});

test('Search is a closed native disclosure, with accessible results and no extra first-screen instructions',()=>{
 assert.match(open,/<details class="bm-finder bm-finder-disclosure" id="bm-finder">/);
 assert.match(open,/<summary><span class="bm-finder-title">/);
 assert.match(open,/role="search"/);
 assert.match(open,/id="bm-search" type="search"/);
 assert.match(open,/id="bm-results" role="status" aria-live="polite"/);
 assert.doesNotMatch(open,/bm-search-help/);
 assert.match(open,/finderPanel\.addEventListener\('toggle'/);
 assert.match(open,/finderPanel\.open=false;finder\.value='';results\.replaceChildren\(\)/);
});

test('Touch users can toggle either workspace; selecting an option closes menus and shows content',()=>{
 assert.match(open,/let expandedGroup=null/);
 assert.match(open,/expandedGroup=group;setGroup\(group\);navigation\.hidden=false/);
 assert.match(open,/expandedGroup=null;navigation\.hidden=true/);
 assert.match(open,/if\(hoverAvailable\.matches\)\{openToolMenu\(group\);\}else if\(expandedGroup===group\)\{closeToolMenu\(\);\}else\{openToolMenu\(group\);\}/);
 assert.match(open,/function selectTool\(key\)/);
 assert.match(open,/closeToolMenu\(\);finderPanel\.open=false;finder\.value='';results\.replaceChildren\(\)/);
 assert.match(open,/void show\(key,\{scroll:true\}\)/);
 assert.match(open,/b\.onclick=\(\)=>selectTool\(key\)/);
 assert.match(open,/\[data-bm-section\]'\)\.forEach\(b=>b\.onclick=\(\)=>selectTool\(b\.dataset\.bmSection\)\)/);
 assert.doesNotMatch(open,/if\(first&&groupFor\(active\)!==group\)show\(/);
 assert.match(open,/if\(first&&first\[0\]!=='job-checklists'\)await show\(first\[0\],\{force:true,scroll:false\}\)/);
});

test('Desktop hover safely spans both cards and tool list without hiding them between pointer movements',()=>{
 assert.match(open,/window\.matchMedia\('\(hover: hover\) and \(pointer: fine\)'\)/);
 assert.match(open,/categoryRegion\.addEventListener\('pointerleave'/);
 assert.match(open,/categoryRegion\.addEventListener\('focusout'/);
 assert.match(open,/button\.addEventListener\('pointerenter'/);
 assert.match(open,/e\.pointerType==='mouse'&&hoverAvailable\.matches/);
 assert.match(open,/navigation\.addEventListener\('keydown'/);
 assert.match(open,/if\(e\.key==='Escape'\)/);
 assert.match(css,/\.bm-workspace \.bm-category-menu\{display:grid/);
});

test('Mobile prioritizes selected tool and preserves approved icon/tile design',()=>{
 assert.match(css,/\.admin-app \.admin-main:has\(\.bm-workspace\) \.admin-section-kicker/);
 assert.match(css,/\.admin-app \.admin-main:has\(\.bm-workspace\) #admin-section-description\{display:none\}/);
 assert.match(css,/\.bm-workspace \.bm-category-switch button\{min-height:78px/);
 assert.match(css,/\.bm-workspace \.bm-category-switch button>small\{display:none\}/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/focus-visible/);
 assert.match(manager,/class="bm-tool-name"/);
 assert.match(manager,/aria-current/);
 assert.match(open,/const allowed=modules\.filter/);
 assert.ok(pages.includes('/business-manager.js?v=20261106-mobile-workspace'));
 assert.ok(pages.includes('/business-manager.css?v=20261106-mobile-workspace'));
 assert.doesNotThrow(()=>new Function(manager));
});
