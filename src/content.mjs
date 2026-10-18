// Safe rendering helpers shared by public pages and the article editor.
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode=s=>s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'",nbsp:' '})[k]);
export const safeImage=s=>/^\/uploads\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(s||'');
export function cleanHTML(input=''){
 const allowed=new Set('p br strong b em i u h2 h3 ul ol li blockquote a figure figcaption img table thead tbody tr td th hr'.split(' '));
 const tokens=String(input).match(/<[^>]*>|[^<]+|</g)||[];
 return tokens.map(t=>{if(!t.startsWith('<'))return esc(decode(t));const m=t.match(/^<(\/?)\s*([a-z0-9]+)([\s\S]*?)>$/i);if(!m)return esc(t);const tag=m[2].toLowerCase();if(!allowed.has(tag))return '';if(m[1])return ['br','img','hr'].includes(tag)?'':`</${tag}>`;
 const attrs={};for(const a of m[3].matchAll(/([a-z][a-z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi))attrs[a[1].toLowerCase()]=decode(a[2]??a[3]);
 if(tag==='a'){const href=attrs.href||'';if(!(/^(https?:\/\/|mailto:)/i.test(href)||(/^\/(?!\/)/.test(href)))||/[\s\\\x00-\x1f]/.test(href))return '<a>';return `<a href="${esc(href)}" rel="noopener noreferrer">`;}
 if(tag==='img')return safeImage(attrs.src)?`<img src="${esc(attrs.src)}" alt="${esc((attrs.alt||'').slice(0,300))}" loading="lazy">`:'';
 return '<'+tag+'>';}).join('');
}
export function markdown(text=''){return text.split(/\n\s*\n/).map(x=>{if(x.startsWith('## ')){const [h,...rest]=x.split('\n');return '<h2>'+esc(h.slice(3))+'</h2>'+ (rest.length?'<p>'+esc(rest.join(' '))+'</p>':'');}return '<p>'+esc(x).replaceAll('\n','<br>')+'</p>';}).join('');}
export const postHTML=p=>p.format==='html'?cleanHTML(p.body):markdown(p.body);
export const publicPost=(p,now=Date.now())=>p.published===1&&(!p.publish_at||p.publish_at<=now);
