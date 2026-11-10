import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('mobile notification menu is constrained to the actual viewport rather than the bell',()=>{
 const css=read('public/admin-notifications.css');
 const mobile=css.slice(css.lastIndexOf('@media(max-width:520px)'));
 assert.match(mobile,/\.fx-notification-menu\s*\{[^}]*position:\s*fixed\s*;/s);
 assert.match(mobile,/\.fx-notification-menu\s*\{[^}]*left:\s*max\(12px,env\(safe-area-inset-left\)\)/s);
 assert.match(mobile,/\.fx-notification-menu\s*\{[^}]*right:\s*max\(12px,env\(safe-area-inset-right\)\)/s);
 assert.match(mobile,/\.fx-notification-menu\s*\{[^}]*width:\s*auto\s*;/s);
 assert.match(mobile,/\.fx-notification-menu\s*\{[^}]*max-height:\s*min\(520px,calc\(100dvh/s);
 assert.match(mobile,/overflow-y:\s*auto\s*;/);
 assert.match(mobile,/overflow-wrap:\s*anywhere/);
 assert.doesNotMatch(mobile,/right:\s*-80px/,'The old negative offset caused left clipping on iPhones.');
 assert.match(css,/\.fx-notification-menu\{position:absolute;/,'Desktop dropdown should retain its anchored layout.');
});

test('notification bell recalculates mobile menu position while keeping close and read actions',()=>{
 const js=read('public/admin-notifications.js');
 assert.match(js,/const positionMenu=\(\)=>\{/);
 assert.match(js,/toggle\.getBoundingClientRect\(\)\.bottom\+10/);
 assert.match(js,/menu\.style\.setProperty\('--fx-notification-top',top\+'px'\)/);
 assert.match(js,/if\(opened\)\{positionMenu\(\);paint/);
 assert.match(js,/window\.addEventListener\('resize',repositionIfOpen\)/);
 assert.match(js,/window\.addEventListener\('scroll',repositionIfOpen/);
 assert.match(js,/window\.visualViewport\?\.addEventListener\('resize',repositionIfOpen\)/);
 assert.match(js,/mark_all_read/);
 assert.match(js,/mark_read/);
 assert.match(js,/event\.key==='Escape'/);
 assert.match(js,/!shell\.contains\(event\.target\)/);
 assert.match(js,/aria-expanded/);
});
