import test from 'node:test';
import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {invoicePdf} from '../src/invoice-pdf.mjs';
import {invoiceLogoImage} from '../src/invoice-logo-image.mjs';
import {readFileSync} from 'node:fs';

test('Every branded invoice embeds the actual logo as a portable PDF image XObject',()=>{
 const invoice={id:'12345678-0000-4000-8000-000000000001',created_at:Date.now(),lines_json:JSON.stringify([{description:'Essential Oil Change',quantity:1,unit_cents:6999}]),subtotal_cents:6999,tax_cents:910,total_cents:7909};
 const pdf=invoicePdf({invoice,job:{title:'Essential Oil Change'},business:{name:'FxMyRide',phone:'',email:'info@fxmyride.ca'},logoBranding:true});
 assert.ok(pdf.subarray(0,8).toString().startsWith('%PDF-1.'));
 const raw=pdf.toString('latin1');
 assert.match(raw,/Mobile Tire & Auto Services/);
 assert.doesNotMatch(raw,/MOBILE AUTOMOTIVE SERVICES/);
 assert.match(raw,/\/Subtype \/Image/,'PDF should contain a real image, not unsupported SVG path clipping');
 assert.match(raw,/\/ColorSpace \/DeviceRGB/);
 assert.match(raw,/\/BrandLogo Do/);
 assert.match(raw,/\/XObject << \/BrandLogo \d+ 0 R >>/);
 assert.equal(raw.includes('548-577-5223'),false,'Never insert a screenshot demo phone number');
 const original=invoicePdf({invoice,logoBranding:false}).toString('latin1');
 assert.match(original,/MOBILE AUTOMOTIVE SERVICES/,'Legacy issued PDF identity must remain renderable');
 assert.doesNotMatch(original,/\/BrandLogo Do/);
});
test('The exact website SVG is rasterized with visible dark, red and grey artwork',()=>{
 const logo=invoiceLogoImage();
 assert.equal(logo.width,1030);
 assert.equal(logo.height,114);
 assert.strictEqual(invoiceLogoImage(),logo,'Image is safely cached in process memory');
 const rgb=inflateSync(logo.deflated);
 assert.equal(rgb.length,logo.width*logo.height*3);
 let dark=0,red=0,grey=0,white=0;
 for(let offset=0;offset<rgb.length;offset+=3){
  const r=rgb[offset],g=rgb[offset+1],b=rgb[offset+2];
  if(r<100&&g<100&&b<100)dark++;
  else if(r>180&&g<120&&b<120)red++;
  else if(r>120&&r<230&&Math.abs(r-g)<12&&Math.abs(r-b)<12)grey++;
  else if(r===255&&g===255&&b===255)white++;
 }
 assert.ok(dark>300,'The dark wordmark must contain substantial visible pixels');
 assert.ok(red>30,'The original red brand accent must be visible');
 assert.ok(grey>30,'The original grey artwork must be visible');
 assert.ok(white>1000,'White background must be preserved');
});
test('invoice artwork is read directly from the same website asset, with no external request',()=>{
 const svg=readFileSync(new URL('../public/logo-black.svg',import.meta.url),'utf8');
 const code=readFileSync(new URL('../src/invoice-logo-image.mjs',import.meta.url),'utf8');
 const pdfCode=readFileSync(new URL('../src/invoice-pdf.mjs',import.meta.url),'utf8');
 assert.match(svg,/viewBox="44 56 515 57"/);
 assert.match(code,/public\/logo-black\.svg/);
 assert.match(code,/deflateSync/);
 assert.doesNotMatch(code,/fetch\(|https:\/\/|http:\/\//);
 assert.match(pdfCode,/\/BrandLogo Do/);
});
