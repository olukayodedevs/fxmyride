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
 assert.match(page,/business-manager\.js\?v=20261105/);
});
test('system health reports observed environment without claiming production acceptance',()=>{
 assert.match(js,/A healthy development database does not prove/);
 assert.match(js,/No recorded errors in the last 24 hours/);
});
