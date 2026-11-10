import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicPaths} from '../src/pages.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
test('shared vehicle search is loaded on public booking and apartment event pages',()=>{
 const publicHtml=read('src/pages.mjs'),resident=read('src/apartment-events.mjs'),app=read('src/app.mjs');
 for(const source of [publicHtml,resident]){
  assert.match(source,/vehicle-picker\.js/);
  assert.match(source,/vehicle-search\.js\?v=20261105-shared/);
  assert.match(source,/vehicle-search\.css\?v=20261105-shared/);
 }
 assert.match(app,/\'\/vehicle-search\.js\':\['vehicle-search\.js','application\/javascript'\]/);
 assert.match(app,/\'\/vehicle-search\.css\':\['vehicle-search\.css','text\/css'\]/);
 for(const route of ['/booknow','/booknow/tires','/booknow/oil-change','/booknow/battery'])assert.ok(publicPaths.includes(route));
 assert.ok(publicPaths.some(path=>path.startsWith('/services/')));
 const flyer=publicHtml.slice(publicHtml.indexOf('function flyerBookingPage('),publicHtml.indexOf('export function publicPage('));
 assert.match(flyer,/vehicle-picker\.js\?v=20261110-bookjob-catalog/);
 assert.match(flyer,/vehicle-search\.js\?v=20261105-shared/);
 assert.match(flyer,/vehicle-search\.css\?v=20261105-shared/);
});
test('booking vehicle details progressively reveal searchable Make and Model without changing form data',()=>{
 const form=read('content/form.html'),js=read('public/vehicle-search.js'),site=read('public/site.js');
 assert.match(form,/id="vehicle-year" data-vehicle-year name="vehicle-year"/);
 assert.match(form,/data-vehicle-step="make"/);
 assert.match(form,/data-vehicle-step="model"/);
 assert.match(form,/id="vehicle-make" data-vehicle-make name="vehicle-make"/);
 assert.match(form,/id="vehicle-model" data-vehicle-model name="vehicle-model"/);
 assert.match(form,/data-vehicle-other-make/);
 assert.match(form,/data-vehicle-other-model/);
 assert.match(js,/root\.querySelectorAll\('\[data-vehicle-picker\]'\)/);
 assert.match(js,/input\.type='search'/);
 assert.match(js,/input\.setAttribute\('role','combobox'\)/);
 assert.match(js,/e\.key==='ArrowDown'/);
 assert.match(js,/e\.key==='Enter'/);
 assert.match(js,/o\.value==='Other'/);
 assert.match(js,/select\.dispatchEvent\(new Event\('change'/);
 assert.match(js,/makeStep\.hidden=!hasYear/);
 assert.match(js,/modelStep\.hidden=!hasMake/);
 assert.match(site,/window\.refreshFxVehicleSearches\?\.\(\)/);
 const native=read('public/vehicle-picker.js');
 assert.match(native,/previous=model\.value/);
 assert.match(native,/model\.value=items\.includes\(previous\)\|\|previous==='Other'\?previous:''/);
 assert.match(site,/'Seasonal on-rim swap':'Seasonal tire change'/);
 assert.match(site,/'Seasonal off-rim swap':'Seasonal tire change'/);
});
