import test from 'node:test';
import assert from 'node:assert/strict';
import {invoicePdf} from '../src/invoice-pdf.mjs';
import {invoiceLogoPdf} from '../src/invoice-logo.mjs';
import {readFileSync} from 'node:fs';

test('new invoice draws the real header logo and uses the updated subtitle',()=>{
 const invoice={id:'12345678-0000-4000-8000-000000000001',created_at:Date.now(),lines_json:JSON.stringify([{description:'Essential Oil Change',quantity:1,unit_cents:6999}]),subtotal_cents:6999,tax_cents:910,total_cents:7909};
 const pdf=invoicePdf({invoice,job:{title:'Essential Oil Change'},business:{name:'FxMyRide',phone:'',email:'info@fxmyride.ca'},logoBranding:true});
 assert.ok(pdf.subarray(0,8).toString().startsWith('%PDF-1.'));
 const raw=pdf.toString('latin1');
 assert.match(raw,/Mobile Tire & Auto Services/);
 assert.doesNotMatch(raw,/MOBILE AUTOMOTIVE SERVICES/);
 assert.match(raw,/0\.\d+ 0 0 -0\.\d+/,'Logo should use vector drawing commands');
 const artwork=invoiceLogoPdf(43,27,265,841.89);
 assert.ok(artwork.includes('W n'),'The original logo SVG clipping should be preserved');
 assert.ok((artwork.match(/\nf/g)||[]).length>=7,'Exact brand art must have visible filled shapes');
 assert.equal(raw.includes('548-577-5223'),false,'Never insert a screenshot demo phone number');
 const original=invoicePdf({invoice,logoBranding:false}).toString('latin1');
 assert.match(original,/MOBILE AUTOMOTIVE SERVICES/,'Legacy issued PDF identity must remain renderable');
});
test('the invoice logo is loaded from the same SVG used by website navigation',()=>{
 const svg=readFileSync(new URL('../public/logo-black.svg',import.meta.url),'utf8');
 const code=readFileSync(new URL('../src/invoice-logo.mjs',import.meta.url),'utf8');
 assert.match(svg,/viewBox="44 56 515 57"/);
 assert.match(code,/public\/logo-black\.svg/);
});
