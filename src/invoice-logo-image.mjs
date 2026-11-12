// Render the existing website SVG as an embedded PDF RGB image.
// iOS PDF viewers are not guaranteed to display our prior nested SVG->PDF
// clipping/path conversion. A standard PDF Image XObject is portable and
// keeps the exact bundled website artwork without fetching external URLs.
// No customer data, browser APIs, third-party libraries or network access.
import {readFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';

const source=readFileSync(new URL('../public/logo-black.svg',import.meta.url),'utf8');
const bounds=source.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/);
if(!bounds)throw Error('The bundled invoice logo has no viewBox');
const [,viewX,viewY,viewW,viewH]=bounds.map(Number);
const factor=2,width=Math.round(viewW*factor),height=Math.round(viewH*factor);
const getAttr=(tag,key)=>tag.match(new RegExp('(?:\\s|<)'+key+'="([^"]*)"'))?.[1]||'';
const identity=[1,0,0,1,0,0];
const multiply=(a,b)=>[
 a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],
 a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],
 a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]
];
const transform=value=>{
 const t=String(value||'').trim().match(/^(matrix|translate)\(([^)]+)\)$/);
 if(!t)return identity;
 const args=t[2].split(/[\s,]+/).filter(Boolean).map(Number);
 if(t[1]==='matrix'&&args.length===6&&args.every(Number.isFinite))return args;
 if(t[1]==='translate'&&args.length>=1&&args.length<=2&&args.every(Number.isFinite))
  return [1,0,0,1,args[0],args[1]||0];
 throw Error('Unsupported website logo transform');
};
function polygonsForPath(d){
 const tokens=String(d||'').match(/[MLCZmlcz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g)||[];
 const paths=[];let current=[],i=0,op='',cx=0,cy=0,firstX=0,firstY=0;
 const flush=()=>{if(current.length>=3)paths.push(current);current=[];};
 while(i<tokens.length){
  if(/^[MLCZmlcz]$/.test(tokens[i]))op=tokens[i++];
  if(!op)throw Error('Invalid logo path');
  const rel=op===op.toLowerCase(),command=op.toUpperCase();
  if(command==='Z'){
   flush();cx=firstX;cy=firstY;op='';continue;
  }
  const n=command==='C'?6:2;
  if(i+n>tokens.length)throw Error('Incomplete logo path');
  const parts=tokens.slice(i,i+n);
  if(parts.some(x=>/^[MLCZmlcz]$/.test(x)))throw Error('Invalid logo SVG path');
  const p=parts.map(Number);i+=n;
  const add=(x,y)=>{
   if(!current.length){firstX=x;firstY=y;}
   current.push([x,y]);cx=x;cy=y;
  };
  if(command==='M'||command==='L'){
   const x=p[0]+(rel?cx:0),y=p[1]+(rel?cy:0);
   if(command==='M'){flush();firstX=x;firstY=y;}
   add(x,y);
   if(command==='M')op=rel?'l':'L';
  }else{
   const startX=cx,startY=cy;
   const c1=[p[0]+(rel?cx:0),p[1]+(rel?cy:0)];
   const c2=[p[2]+(rel?cx:0),p[3]+(rel?cy:0)];
   const end=[p[4]+(rel?cx:0),p[5]+(rel?cy:0)];
   for(let j=1;j<=12;j++){
    const t=j/12,u=1-t;
    add(u*u*u*startX+3*u*u*t*c1[0]+3*u*t*t*c2[0]+t*t*t*end[0],
        u*u*u*startY+3*u*u*t*c1[1]+3*u*t*t*c2[1]+t*t*t*end[1]);
   }
  }
 }
 flush();
 return paths;
}
function localPolygons(tag){
 if(tag.startsWith('<path'))return polygonsForPath(getAttr(tag,'d'));
 if(tag.startsWith('<rect')){
  const x=Number(getAttr(tag,'x')||0),y=Number(getAttr(tag,'y')||0),
   w=Number(getAttr(tag,'width')||0),h=Number(getAttr(tag,'height')||0);
  return [[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]];
 }
 return [];
}
function project(paths,matrix){
 return paths.map(path=>path.map(([x,y])=>[
  (matrix[0]*x+matrix[2]*y+matrix[4]-viewX)*factor,
  (matrix[1]*x+matrix[3]*y+matrix[5]-viewY)*factor
 ]));
}
const clipPaths=new Map();
for(const clip of source.matchAll(/<clipPath\s+[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/clipPath>/g)){
 const items=clip[2].match(/<(?:path|rect)\b[^>]*\/>/g)||[];
 clipPaths.set(clip[1],items.flatMap(localPolygons));
}
function color(fill){
 const value=String(fill||'').replace('#','');
 if(!/^[0-9a-fA-F]{6}$/.test(value))return null;
 return [0,2,4].map(i=>parseInt(value.slice(i,i+2),16));
}
function scanlineIntervals(paths,y){
 const events=[];
 for(const path of paths)for(let i=0;i<path.length;i++){
  const a=path[i],b=path[(i+1)%path.length];
  if(a[1]===b[1]||y<Math.min(a[1],b[1])||y>=Math.max(a[1],b[1]))continue;
  events.push([a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]),b[1]>a[1]?1:-1]);
 }
 events.sort((a,b)=>a[0]-b[0]);
 const out=[];let winding=0,start=null;
 for(const [x,delta] of events){
  if(winding===0)start=x;
  winding+=delta;
  if(winding===0&&start!==null&&x>start){out.push([start,x]);start=null;}
 }
 return out;
}
function intersect(left,right){
 const out=[];let i=0,j=0;
 while(i<left.length&&j<right.length){
  const lo=Math.max(left[i][0],right[j][0]),hi=Math.min(left[i][1],right[j][1]);
  if(hi>lo)out.push([lo,hi]);
  if(left[i][1]<right[j][1])i++;else j++;
 }
 return out;
}
let cached=null;
export function invoiceLogoImage(){
 if(cached)return cached;
 const rgb=Buffer.alloc(width*height*3,255);
 const stack=[{matrix:identity,fill:'#000000',clips:[]}];
 const drawing=source.replace(/<defs>[\s\S]*?<\/defs>/,'');
 for(const tag of drawing.match(/<\/?[^>]+>/g)||[]){
  if(/^<g(?:\s|>)/.test(tag)){
   const parent=stack.at(-1),matrix=multiply(parent.matrix,transform(getAttr(tag,'transform')));
   const clips=[...parent.clips],clip=getAttr(tag,'clip-path').match(/^url\(#([^)]+)\)$/)?.[1];
   if(clip&&clipPaths.has(clip))clips.push(project(clipPaths.get(clip),matrix));
   stack.push({matrix,fill:getAttr(tag,'fill')||parent.fill,clips});
   continue;
  }
  if(/^<\/g>/.test(tag)){
   if(stack.length<=1)throw Error('Invalid logo group nesting');
   stack.pop();continue;
  }
  if(!/^<(?:path|rect)(?:\s|>)/.test(tag))continue;
  const item=stack.at(-1),paint=color(getAttr(tag,'fill')||item.fill);
  if(!paint)continue;
  const paths=project(localPolygons(tag),item.matrix);
  if(!paths.length)continue;
  for(let y=0;y<height;y++){
   let sections=scanlineIntervals(paths,y+.5);
   for(const clip of item.clips){
    if(!sections.length)break;
    sections=intersect(sections,scanlineIntervals(clip,y+.5));
   }
   for(const [start,end] of sections){
    const from=Math.max(0,Math.ceil(start-.5)),until=Math.min(width,Math.ceil(end-.5));
    for(let x=from;x<until;x++){
     const index=(y*width+x)*3;
     rgb[index]=paint[0];rgb[index+1]=paint[1];rgb[index+2]=paint[2];
    }
   }
  }
 }
 if(stack.length!==1)throw Error('Unclosed logo group');
 cached={width,height,deflated:deflateSync(rgb,{level:9})};
 return cached;
}
