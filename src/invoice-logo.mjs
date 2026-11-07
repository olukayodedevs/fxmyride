// Render https://fxmyride.ca/logo-black.svg using the exact bundled public/logo-black.svg asset.
// Bundling the same SVG ensures the invoice works offline and has no external URL dependency.
// This intentionally supports only the trusted logo's M/L/C/Z paths, rects,
// nested matrix/translate transforms, fills and named clip paths. No scripts,
// network calls, external renderers, or dependency are involved.
import {readFileSync} from 'node:fs';
const svg=readFileSync(new URL('../public/logo-black.svg',import.meta.url),'utf8');
const attr=(tag,key)=>tag.match(new RegExp('(?:\\s|<)'+key+'="([^"]*)"'))?.[1]||'';
const rgb=hex=>{const clean=hex.replace('#','');if(!/^[0-9a-f]{6}$/i.test(clean))return null;return [0,2,4].map(n=>(parseInt(clean.slice(n,n+2),16)/255).toFixed(3)).join(' ');};
const numbers=source=>String(source).match(/[-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][-+]?\\d+)?/g)?.map(Number)||[];
function pathOps(data){
 const segments=String(data||'').match(/[MLCZ][^MLCZ]*/gi)||[],out=[];
 for(const segment of segments){
  const op=segment[0].toUpperCase(),values=numbers(segment.slice(1));
  if(op==='Z'){out.push('h');continue;}
  const size=op==='C'?6:2;
  if(values.length%size!==0)throw Error('Invalid brand logo SVG path');
  for(let j=0;j<values.length;j+=size){
   const command=op==='M'?(j===0?'m':'l'):op==='L'?'l':'c';
   out.push(values.slice(j,j+size).join(' ')+' '+command);
  }
 }
 return out.join('\\n');
}
function shape(tag){
 if(tag.startsWith('<path'))return pathOps(attr(tag,'d'));
 if(tag.startsWith('<rect'))return [attr(tag,'x')||0,attr(tag,'y')||0,attr(tag,'width'),attr(tag,'height')].join(' ')+' re';
 return '';
}
const clips=new Map();
for(const m of svg.matchAll(/<clipPath\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/clipPath>/g)){
 clips.set(m[1],(m[2].match(/<(?:path|rect)\b[^>]*\/>/g)||[]).map(shape).join('\n'));
}
const drawing=svg.replace(/<defs>[\s\S]*?<\/defs>/,'');
const tags=drawing.match(/<\/?[^>]+>/g)||[];
function transform(value){
 const m=value.match(/^(matrix|translate)\(([^)]+)\)$/);
 if(!m)return '';
 const n=m[2].split(/[\s,]+/).filter(Boolean).map(Number);
 if(m[1]==='translate'&&n.length>=1)return '1 0 0 1 '+n[0]+' '+(n[1]||0)+' cm';
 if(m[1]==='matrix'&&n.length===6&&n.every(Number.isFinite))return n.join(' ')+' cm';
 return '';
}
// Coordinates use the SVG's viewBox and the PDF's bottom-left origin.
export function invoiceLogoPdf(x,top,width,pageHeight){
 const scale=width/515;
 const commands=['q',scale.toFixed(6)+' 0 0 '+(-scale).toFixed(6)+' '+(x-44*scale).toFixed(6)+' '+(pageHeight-top+56*scale).toFixed(6)+' cm'];
 const fills=['#000000'];let inside=0;
 for(const tag of tags){
  if(/^<g(?:\s|>)/.test(tag)){
   commands.push('q');inside++;
   const fill=attr(tag,'fill')||fills[fills.length-1];fills.push(fill);
   const matrix=transform(attr(tag,'transform'));if(matrix)commands.push(matrix);
   const clip=attr(tag,'clip-path').match(/^url\(#([^)]+)\)$/)?.[1];
   if(clip&&clips.has(clip))commands.push(clips.get(clip),'W n');
  }else if(/^<\/g>/.test(tag)){
   if(inside>0){commands.push('Q');inside--;fills.pop();}
  }else if(/^<(path|rect)(?:\s|>)/.test(tag)){
   const paint=rgb(attr(tag,'fill')||fills[fills.length-1]);
   if(paint)commands.push(paint+' rg',shape(tag),'f');
  }
 }
 while(inside-->0)commands.push('Q');
 commands.push('Q');
 return commands.join('\n');
}
