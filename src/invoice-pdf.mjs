import {invoiceLogoImage} from './invoice-logo-image.mjs';
// Native, dependency-free server-side invoice PDF renderer. A4, vector text and shapes.
const W=595.28,H=841.89;
const safe=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,c=>({'\u2013':'-','\u2014':'-','\u2019':"'",'\u2022':'*','\u00a0':' '}[c]||'?'));
const esc=s=>safe(s).replaceAll('\\','\\\\').replaceAll('(','\\(').replaceAll(')','\\)');
const dollars=n=>'$'+(Number(n||0)/100).toFixed(2);
const split=(value,max=78)=>{const words=safe(value).split(/\s+/),out=[];let line='';for(const word of words){if((line+' '+word).trim().length>max&&line){out.push(line);line='';}if(word.length>max){if(line){out.push(line);line='';}for(let k=0;k<word.length;k+=max)out.push(word.slice(k,k+max));}else line+=(line?' ':'')+word;}if(line)out.push(line);return out.length?out:[''];};
export function invoicePdf({invoice,customer,vehicle,job,jobs=[],payments=[],business={},draft=false,documentTitle='INVOICE',note='',logoBranding=true}){
 const lines=JSON.parse(invoice.lines_json||'[]');const items=Array.isArray(lines)?lines:lines.items||[];
 const received=payments.filter(p=>p.status==='received').reduce((n,p)=>n+Number(p.amount_cents||0),0);
 const balance=Math.max(0,invoice.total_cents-received);
 const invoiceNo=invoice.invoice_number||'FX-'+invoice.id.slice(0,8).toUpperCase();
 const logo=logoBranding?invoiceLogoImage():null;
 const pages=[];let cmds=[],y=0;
 const rgb=(r,g,b)=>[r,g,b].map(n=>(n/255).toFixed(3)).join(' ');
 const color=(r,g,b)=>cmds.push(rgb(r,g,b)+' rg');
 const rect=(x,top,w,h,r,g,b)=>{color(r,g,b);cmds.push(x.toFixed(2)+' '+(H-top-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');};
 const text=(s,x,top,size=10,bold=false,r=32,g=42,b=57)=>{color(r,g,b);cmds.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf 1 0 0 1 '+x.toFixed(2)+' '+(H-top-size).toFixed(2)+' Tm ('+esc(s)+') Tj ET');};
 const right=(s,x,top,size=10,bold=false,r=32,g=42,b=57)=>text(s,x-safe(s).length*size*(bold?.56:.50),top,size,bold,r,g,b);
 const rule=(top)=>rect(43,top,W-86,0.8,226,232,239);
 const start=()=>{cmds=[];rect(0,0,W,7,183,40,52);rect(W-115,0,115,7,237,185,52);if(logoBranding){const displayWidth=265,displayHeight=displayWidth*57/515;
 cmds.push('q',displayWidth.toFixed(3)+' 0 0 '+displayHeight.toFixed(3)+' 43 '+(H-27-displayHeight).toFixed(3)+' cm','/BrandLogo Do','Q');
 text('Mobile Tire & Auto Services',43,66,9,true,101,112,127);}
 else{text(safe(business.name||'FxMyRide').slice(0,24),43,31,25,true,29,38,51);text('MOBILE AUTOMOTIVE SERVICES',44,65,8,true,116,128,142);}right(draft?'DRAFT INVOICE':documentTitle,W-43,32,draft||documentTitle.length>10?18:24,true,29,38,51);right(invoiceNo,W-43,65,10,false,105,117,130);rule(91);y=110;};
 const finish=()=>{rule(779);text(safe((business.name||'FxMyRide')+'  /  '+(business.service_areas||'Kitchener - Waterloo - Cambridge')).slice(0,86),43,792,8,false,106,119,134);right(business.website||'fxmyride.ca',W-43,808,8,true,183,40,52);pages.push(cmds.join('\n'));};
 const ensure=h=>{if(y+h>757){finish();start();y=115;return true;}return false;};
 start();
 text('BILL TO',43,y,9,true,183,40,52);
 text('INVOICE DETAILS',328,y,9,true,183,40,52);y+=19;
 text(customer?.name||'Customer',43,y,13,true);
 text((draft?'Draft date: ':'Issued: ')+new Date(invoice.issued_at||invoice.created_at).toLocaleDateString('en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}),328,y,10);
 let businessY=y+19;
 for(const entry of [business.address,business.email,business.phone,business.tax_registration?'Tax registration: '+business.tax_registration:''].filter(Boolean))for(const part of split(entry,38)){text(part,328,businessY,8,false,98,111,125);businessY+=12;}
 y+=22;
 for(const entry of [customer?.address,customer?.city,customer?.postal_code,customer?.email,customer?.phone].filter(Boolean)){for(const part of split(entry,45)){text(part,43,y,9,false,98,111,125);y+=15;}}
 y=Math.max(y,businessY+12,191);
 const vehicleName=[vehicle?.year,vehicle?.make,vehicle?.model].filter(Boolean).join(' ')||'Not specified';
 rect(43,y,W-86,58,246,248,251);rect(43,y,3,58,237,185,52);
 text('VEHICLE',57,y+8,8,true,111,124,139);text('SERVICE',318,y+8,8,true,111,124,139);
 text(safe(vehicleName).slice(0,42),57,y+25,11,true);
 text(safe(jobs.length>1?`${jobs.length} linked jobs — ${jobs.map(x=>x.title.split(' — ')[0]).join(', ')}`:(job?.title||'Automotive service')).slice(0,35),318,y+25,11,true);y+=79;
 if(jobs.length>1){
  ensure(38);
  text('JOBS INCLUDED ('+jobs.length+')',43,y,9,true,183,40,52);y+=18;
  jobs.forEach((entry,index)=>{
   for(const line of split((index+1)+'. '+(entry.title||'Service'),74)){
    ensure(16);text(line,52,y,8,false,68,81,96);y+=13;
   }
  });
  y+=15;
 }
 const header=()=>{rect(43,y,W-86,29,29,38,51);text('SERVICE DESCRIPTION',55,y+8,8,true,255,255,255);text('QTY',378,y+8,8,true,255,255,255);right('AMOUNT',W-54,y+8,8,true,255,255,255);y+=36;};
 header();
 for(const item of items){
  const desc=split(item.description,68);const h=Math.max(42,desc.length*13+18);
  if(ensure(h+12))header();
  desc.forEach((part,j)=>text(part,55,y+5+j*13,9,j===0,40,50,65));
  text(String(item.quantity),380,y+6,9);
  right(dollars(Number(item.quantity)*Number(item.unit_cents)),W-54,y+6,10,true);
  rect(43,y+h-2,W-86,0.6,230,235,241);y+=h;
 }
 ensure(184);y+=16;
 const totalRow=(label,value,bold=false)=>{text(label,327,y,10,bold,91,104,119);right(dollars(value),W-54,y,11,bold);y+=23;};
 totalRow('Subtotal',invoice.subtotal_cents);totalRow('Tax',invoice.tax_cents);
 rect(319,y-1,W-362,40,29,38,51);text('TOTAL',330,y+9,10,true,255,255,255);right(dollars(invoice.total_cents),W-54,y+6,16,true,255,255,255);y+=52;
 if(documentTitle!=='CREDIT NOTE'){totalRow('Payments at issue',received);totalRow(draft?'Draft balance':'Balance at issue',balance,true);}
 y+=16;ensure(100);
 text(documentTitle==='CREDIT NOTE'?'CREDIT DETAILS':'PAYMENT OPTIONS',43,y,9,true,183,40,52);y+=19;
 for(const part of split(note||(documentTitle==='CREDIT NOTE'?'Accounting credit only. No payment or refund was processed.':'Cash, e-transfer, or another payment method arranged directly with FxMyRide. Online payment is optional and is not currently enabled.'),90)){ensure(18);text(part,43,y,9,false,100,112,126);y+=15;}
 y+=17;text('Thank you for choosing FxMyRide.',43,y,12,true,29,38,51);
 finish();
 // Minimal PDF 1.4 object graph with standard embedded-page vector content.
 const objects=[null];const add=s=>{objects.push(s);return objects.length-1;};
 const font1=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
 const font2=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
 const pagesId=add('');const refs=[];
 const logoId=logo?add('<< /Type /XObject /Subtype /Image /Width '+logo.width+' /Height '+logo.height+
  ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length '+logo.deflated.length+' >>\nstream\n'+
  logo.deflated.toString('latin1')+'\nendstream'):null;
 for(const page of pages){const stream=Buffer.from(page,'latin1');const content=add('<< /Length '+stream.length+' >>\nstream\n'+page+'\nendstream');refs.push(add('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 '+font1+' 0 R /F2 '+font2+' 0 R >>'+(logoId?' /XObject << /BrandLogo '+logoId+' 0 R >>':'')+' >> /Contents '+content+' 0 R >>'));}
 objects[pagesId]='<< /Type /Pages /Kids ['+refs.map(id=>id+' 0 R').join(' ')+'] /Count '+refs.length+' >>';
 const catalog=add('<< /Type /Catalog /Pages '+pagesId+' 0 R >>');
 let output='%PDF-1.4\n%\xE2\xE3\xCF\xD3\n',offsets=[0];
 for(let id=1;id<objects.length;id++){offsets.push(Buffer.byteLength(output,'latin1'));output+=id+' 0 obj\n'+objects[id]+'\nendobj\n';}
 const xref=Buffer.byteLength(output,'latin1');output+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 for(let id=1;id<objects.length;id++)output+=String(offsets[id]).padStart(10,'0')+' 00000 n \n';
 output+='trailer\n<< /Size '+objects.length+' /Root '+catalog+' 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 return Buffer.from(output,'latin1');
}
