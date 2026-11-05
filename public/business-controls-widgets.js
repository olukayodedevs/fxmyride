/* Task-focused views layered over existing Business Controls permissions and forms. */
(()=>{'use strict';
 const b=(tag,cls='',text='')=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
 const button=(text,fn,cls='')=>{const x=b('button',cls,text);x.type='button';x.onclick=fn;return x;};
 const pill=(text,kind='')=>b('span','bm-x-pill '+kind,text);
 const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const dt=x=>x?new Date(x).toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric'}):'Unscheduled';
 const dateKey=x=>{const d=new Date(x);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const nice=s=>String(s||'').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
 const section=(title,desc)=>{const e=b('section','bm-x-board'),head=b('div','bm-x-header');head.append(b('h2','',title),b('p','',desc));e.append(head);return e;};
 const addTop=(host,node)=>host.prepend(node);
 const panelBy=(host,part)=>[...host.querySelectorAll('.bm-card')].find(c=>c.querySelector('h2')?.textContent?.toLowerCase().includes(part.toLowerCase()));
 const openPanel=(host,title,mutate)=>{
  const target=panelBy(host,title);if(!target)return;
  const details=target.closest('details');if(details)details.open=true;
  if(mutate)mutate(target);
  requestAnimationFrame(()=>target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}));
 };
 const fmt=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format((Number(n)||0)/100);
 function editorial(d,{host}){
  const board=section('Content calendar','Plan articles and review their publishing status. Use the Blog editor in the main menu to write or change content.');
  const controls=b('div','bm-x-controls'),month=b('input'),status=b('select'),search=b('input');
  month.type='month';month.setAttribute('aria-label','Calendar month');month.value=dateKey(Date.now()).slice(0,7);
  search.type='search';search.placeholder='Search articles';search.setAttribute('aria-label','Find an article');
  [['all','All statuses'],['draft','Draft'],['submitted','Submitted / ready'],['scheduled','Scheduled'],['published','Published']].forEach(([v,t])=>{const o=b('option','',t);o.value=v;status.append(o);});status.setAttribute('aria-label','Publishing status');
  controls.append(month,status,search);const body=b('div','bm-x-month'),agenda=b('div','bm-x-agenda'),message=b('p','bm-x-count');board.append(controls,message,body,agenda);
  const items=d.calendar||[];
  const state=item=>item.published?item.publish_at&&item.publish_at>Date.now()?'scheduled':'published':item.workflow==='submitted'||item.workflow==='approved'?'submitted':'draft';
  const draw=()=>{
   const [year,mon]=month.value.split('-').map(Number);
   if(!year||!mon)return;
   const filtered=items.filter(p=>{const time=p.publish_at||p.updated_at;return dateKey(time).slice(0,7)===month.value&&(status.value==='all'||status.value===state(p))&&[p.title,p.slug].join(' ').toLowerCase().includes(search.value.toLowerCase());});
   message.textContent=filtered.length+' article(s) in this view';
   const start=new Date(year,mon-1,1),offset=start.getDay(),count=new Date(year,mon,0).getDate();
   body.replaceChildren();for(const day of days)body.append(b('span','bm-x-weekday',day));
   for(let i=0;i<offset;i++)body.append(b('div','bm-x-day bm-x-outside'));
   const byDay=new Map();for(const item of filtered){const key=new Date(item.publish_at||item.updated_at).getDate();if(!byDay.has(key))byDay.set(key,[]);byDay.get(key).push(item);}
   for(let i=1;i<=count;i++){
    const cell=b('div','bm-x-day');cell.append(b('small','',String(i)));
    for(const post of byDay.get(i)||[]){
     const link=b('a','bm-x-event',post.title);link.href='/admin/preview/'+encodeURIComponent(post.id);link.target='_blank';link.rel='noopener';link.title=nice(state(post))+' · Preview article';link.dataset.state=state(post);cell.append(link);
    }body.append(cell);
   }
   agenda.replaceChildren();
   if(!filtered.length)agenda.append(b('p','bm-x-empty','No articles match this month and filter.'));
   for(const p of filtered.sort((a,b)=>(b.publish_at||b.updated_at)-(a.publish_at||a.updated_at))){
    const row=b('div','bm-x-agenda-row');const info=b('div');
    info.append(b('strong','',p.title),b('small','',dt(p.publish_at||p.updated_at)+' · '+nice(state(p))));
    const link=b('a','btn outline','Preview');link.href='/admin/preview/'+encodeURIComponent(p.id);link.target='_blank';link.rel='noopener noreferrer';row.append(info,link);agenda.append(row);
   }
  };
  [month,status,search].forEach(x=>x.addEventListener('input',draw));draw();addTop(host,board);
 }
 function reviewInbox(reviews,{host,has}){
  const board=section('Review inbox','See genuine feedback clearly. Only approved reviews with permission may be published.');
  const filters=b('div','bm-x-controls'),query=b('input'),state=b('select');query.type='search';query.placeholder='Search customers and reviews';
  [['all','All reviews'],['pending','Pending'],['approved','Approved'],['rejected','Rejected'],['spam','Spam']].forEach(([v,t])=>{let o=b('option','',t);o.value=v;state.append(o);});
  filters.append(query,state);const items=b('div','bm-x-review-list'),counter=b('p','bm-x-count');board.append(filters,counter,items);
  const draw=()=>{
   items.replaceChildren();const visible=reviews.filter(r=>(state.value==='all'||r.moderation===state.value)&&[r.name,r.text,r.body,r.response].join(' ').toLowerCase().includes(query.value.toLowerCase()));
   counter.textContent=visible.length+' review(s)';
   if(!visible.length){items.append(b('p','bm-x-empty','No reviews match these filters.'));return;}
   for(const r of visible){
    const row=b('article','bm-x-review'),head=b('div','bm-x-review-head'),detail=b('p');
    const stars=b('span','bm-x-stars','★'.repeat(Math.min(5,Math.max(0,Number(r.rating||0))))+'☆'.repeat(5-Math.min(5,Math.max(0,Number(r.rating||0)))));
    head.append(b('strong','',r.name||'Customer'),stars,pill(nice(r.moderation||'pending'),r.moderation==='approved'?'good':''));row.append(head);
    const summary=String(r.quote||r.text||r.body||r.comment||'Review details are available in the moderation record.');detail.textContent=summary.slice(0,500);
    row.append(detail,b('small','',r.verified?'Verified customer review':'Unverified feedback'));
    const actions=b('div','bm-x-actions');
    if(has('reviews.manage'))actions.append(button('Moderate review',()=>openPanel(host,'Moderate a review',target=>{
     const sel=target.querySelector('select[name="id"]');if(sel&&[...sel.options].some(x=>x.value===r.id))sel.value=r.id;
    }),'btn outline'));
    if(has('reviews.respond'))actions.append(button('Write response',()=>openPanel(host,'Business response',target=>{
     const sel=target.querySelector('select[name="id"]');if(sel&&[...sel.options].some(x=>x.value===r.id))sel.value=r.id;
    }),'btn outline'));
    row.append(actions);items.append(row);
   }
  };
  [query,state].forEach(x=>x.addEventListener('input',draw));draw();addTop(host,board);
 }
 function events(d,{host,has}){
  const board=section('Service day overview','Select a building to see its resident requests. Scheduling or changing status uses the existing authorized forms.');
  const picker=b('select');picker.setAttribute('aria-label','Select a service day');
  for(const e of d.events||[]){const op=b('option','',e.name+' · '+(e.serviceDate||'Date not set'));op.value=e.id;picker.append(op);}
  const tabs=b('div','bm-x-event-tabs');
  for(const [label,target,permission] of [['Overview',null,null],['Resident Requests','Update a resident request','events.manage'],['Schedule','Schedule accepted resident','bookings.manage'],['Staff & Inventory','Assign staff to event','events.assign'],['Settings','Add a service day','events.manage']]){
   if(permission&&!has(permission))continue;
   const tab=button(label,()=>{
    tabs.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===tab)));
    if(target)openPanel(host,target,panel=>{
     const campaign=panel.querySelector('select[name="campaign_id"]');
     if(campaign&&[...campaign.options].some(o=>o.value===picker.value))campaign.value=picker.value;
    });
    else board.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
   },'bm-x-event-tab');
   tab.setAttribute('aria-pressed',String(!target));tabs.append(tab);
  }
  const stats=b('div','bm-x-kpis'),requests=b('div','bm-x-event-requests');
  const draw=()=>{
   const ev=(d.events||[]).find(e=>e.id===picker.value),matches=(d.registrations||[]).filter(r=>r.campaign_id===picker.value||r.event_id===picker.value||r.slug===ev?.slug);
   stats.replaceChildren();
   if(!ev){requests.replaceChildren(b('p','bm-x-empty','No service days created yet.'));return;}
   for(const [lab,val] of [['Service date',ev.serviceDate||'Not set'],['Requests',Number(ev.registered??matches.length)],['Waitlisted',Number(ev.waitlisted||0)],['Status',nice(ev.status||'unknown')]]){
    const card=b('div','bm-x-kpi');card.append(b('small','',lab),b('strong','',String(val)));stats.append(card);
   }
   requests.replaceChildren(b('h3','', 'Resident requests'));
   if(!matches.length)requests.append(b('p','bm-x-empty','No requests linked to this service day.'));
   for(const r of matches){
    const row=b('div','bm-x-agenda-row'),info=b('div');
    info.append(b('strong','',r.name||'Resident'),b('small','',nice(r.status)+' · '+r.selection+(r.unit?' · Unit '+r.unit:'')));
    row.append(info);if(has('events.manage'))row.append(button('Manage',()=>openPanel(host,'Update a resident request',panel=>{const sel=panel.querySelector('select[name="id"]');if(sel&&[...sel.options].some(x=>x.value===r.id))sel.value=r.id;}),'btn outline'));requests.append(row);
   }
  };
  picker.onchange=draw;const controls=b('div','bm-x-controls');controls.append(picker);if(has('events.manage'))controls.append(button('Create service day',()=>openPanel(host,'Add a service day'),'btn outline'));
  board.append(controls,tabs,stats,requests);draw();addTop(host,board);
 }
 function staffWeek(d,{host,has}){
  const board=section('Weekly team calendar','Choose a team member and a week. Tap a day to prepare an availability or time-off entry.');
  const filters=b('div','bm-x-controls'),staff=b('select'),date=b('input');date.type='date';date.value=dateKey(Date.now());
  [['','All technicians'],...(d.staff||[]).map(u=>[u.id,u.name])].forEach(([v,l])=>{const o=b('option','',l);o.value=v;staff.append(o);});
  staff.setAttribute('aria-label','Team member');date.setAttribute('aria-label','Week containing date');filters.append(staff,date);
  const daysGrid=b('div','bm-x-week-grid');board.append(filters,daysGrid);
  const draw=()=>{
   daysGrid.replaceChildren();
   const chosen=new Date(date.value+'T12:00:00');if(Number.isNaN(chosen.getTime()))return;
   const start=new Date(chosen);start.setDate(chosen.getDate()-chosen.getDay());
   for(let i=0;i<7;i++){
    const current=new Date(start);current.setDate(start.getDate()+i);
    const from=new Date(current.getFullYear(),current.getMonth(),current.getDate()).getTime(),to=from+86400000;
    const entries=(d.availability||[]).filter(a=>(!staff.value||a.user_id===staff.value)&&Number(a.start_at)<to&&Number(a.end_at)>from);
    const day=b('div','bm-x-week-day');day.append(b('strong','',days[i]+' '+current.getDate()));
    if(entries.length)for(const a of entries){const row=b('small',a.kind==='unavailable'?'bm-x-unavailable':'bm-x-available',nice(a.kind));day.append(row);}else day.append(b('small','','No entries'));
    if(has('dispatch.manage'))day.append(button('Add',()=>openPanel(host,'Add availability',form=>{
     const f=form.querySelector('form');if(!f)return;
     const user=f.elements.user_id;if(user&&staff.value)user.value=staff.value;
     const local=dateKey(current);if(f.elements.start_at)f.elements.start_at.value=local+'T09:00';if(f.elements.end_at)f.elements.end_at.value=local+'T17:00';
    }),'bm-x-day-add'));daysGrid.append(day);
   }
  };
  date.addEventListener('input',draw);staff.addEventListener('change',draw);draw();addTop(host,board);
 }
 function analytics(d,{host,refresh,query,api}){
  const board=section('Performance overview','Compare leads, completed work and recorded payments. Financial figures are not net profit.');
  const controls=b('form','bm-x-controls bm-x-range'),from=b('input'),to=b('input');
  from.type=to.type='date';from.value=dateKey(d.period.from);to.value=dateKey(Math.max(d.period.from,d.period.to-86400000));
  const first=b('label','', 'From');first.append(from);const second=b('label','', 'Through');second.append(to);
  const apply=b('button','btn','Apply dates');apply.type='submit';controls.append(first,second,apply);
  controls.addEventListener('submit',e=>{
   e.preventDefault();if(!from.value||!to.value||from.value>to.value)return;
   const until=new Date(to.value+'T00:00:00Z').getTime()+86400000;
   query.value='?from='+encodeURIComponent(from.value)+'&to='+until;
   refresh();
  });
  const kpis=b('div','bm-x-kpis');
  for(const [label,value,note] of [
   ['New requests',d.conversion?.requests||0,'Requests during this period'],
   ['Converted',d.conversion?.converted_requests||0,'Requests linked to work orders'],
   ['Conversion rate',((d.conversion?.rate||0)*100).toFixed(1)+'%','Of requests created during the period'],
   ['Recorded payments',d.finance?fmt(d.finance.payments_received_cents):'Restricted','Received manual payment records']
  ]){const card=b('div','bm-x-kpi');card.append(b('small','',label),b('strong','',String(value)),b('small','',note));kpis.append(card);}
  const chart=b('div','bm-x-bars');chart.append(b('h3','', 'Jobs by status'));
  const max=Math.max(1,...(d.jobs||[]).map(x=>Number(x.count)||0));
  for(const row of d.jobs||[]){
   const item=b('div','bm-x-bar-row');item.append(b('span','',nice(row.status)));
   const track=b('div','bm-x-bar-track'),fill=b('span','bm-x-bar-fill');fill.style.width=Math.round(Number(row.count)/max*100)+'%';track.append(fill);
   item.append(track,b('strong','',String(row.count)));chart.append(item);
  }
  const comparison=b('p','bm-x-comparison','Comparing with the previous period…');
  board.append(controls,kpis,chart,comparison);addTop(host,board);
  if(api&&d.period){
   const span=d.period.to-d.period.from,previousFrom=Math.max(1,d.period.from-span),previousTo=d.period.from;
   api('analytics?from='+previousFrom+'&to='+previousTo).then(prior=>{
    if(!board.isConnected)return;
    const priorReq=prior.conversion?.requests||0,currentReq=d.conversion?.requests||0;
    const change=priorReq?Math.round((currentReq-priorReq)/priorReq*100)+'%':priorReq===0?'no prior baseline':'—';
    const payment=d.finance&&prior.finance?' · Recorded payments '+fmt(d.finance.payments_received_cents)+' vs '+fmt(prior.finance.payments_received_cents):'';
    comparison.textContent='Previous period comparison · Requests: '+currentReq+' vs '+priorReq+' ('+change+')'+payment+'. Not a net profit calculation.';
   }).catch(()=>{if(board.isConnected)comparison.textContent='Previous-period comparison unavailable. Current-period figures above are unchanged.';});
  }
 }
 function system(d,{host}){
  const board=section('Diagnostics summary','Checked '+new Date(d.checked_at||Date.now()).toLocaleString('en-CA')+' · Results apply to this environment only.');
  const cards=b('div','bm-x-kpis');
  for(const [label,value] of [['Database',d.database?.ok?'Healthy':'Needs attention'],['Foreign keys',d.database?.foreign_keys_enabled?'Enabled':'Check configuration'],['Failed draft runs',d.automations?.failed||0],['External messages','Disabled'],['Backups',nice(d.backups?.status||'Unconfigured')]]){
   const card=b('div','bm-x-kpi');card.append(b('small','',label),b('strong','',String(value)));cards.append(card);
  }
  board.append(cards);addTop(host,board);
 }

 function catalogue(d,{host,has}){
  const board=section('Service catalogue','Browse your service offerings. Price updates are recorded separately from website package publishing.');
  const controls=b('div','bm-x-controls'),search=b('input'),status=b('select');
  search.type='search';search.placeholder='Search services';search.setAttribute('aria-label','Find service');
  [['all','All services'],['active','Active'],['inactive','Inactive']].forEach(([v,t])=>{const o=b('option','',t);o.value=v;status.append(o);});
  const cards=b('div','bm-x-service-grid');controls.append(search,status);board.append(controls,cards);
  const draw=()=>{
   cards.replaceChildren();
   const list=(d.services||[]).filter(x=>(status.value==='all'||Boolean(x.active)===(status.value==='active'))&&[x.name,x.category,x.description].join(' ').toLowerCase().includes(search.value.toLowerCase()));
   if(!list.length){cards.append(b('p','bm-x-empty','No services match your filters.'));return;}
   for(const service of list){
    const card=b('article','bm-x-service-card'),prices=(d.prices||[]).filter(p=>p.service_id===service.id).sort((a,b)=>b.effective_from-a.effective_from),p=prices[0];
    const header=b('div','bm-x-review-head');header.append(b('strong','',service.name),pill(service.active?'Active':'Inactive',service.active?'good':''));
    card.append(header,b('small','',service.category||'Service'));
    card.append(b('p','',p?'Recorded labour + materials: '+fmt(Number(p.labour_cents||0)+Number(p.materials_cents||0))+' before applicable tax.':'No price history recorded. Website price may be configured separately.'));
    const actions=b('div','bm-x-actions');
    if(has('finance.manage'))actions.append(button('Edit price',()=>openPanel(host,'New effective price',panel=>{
     const select=panel.querySelector('select[name="service_id"]');if(select&&[...select.options].some(o=>o.value===service.id))select.value=service.id;
    }),'btn outline'));
    if(has('services.publish'))actions.append(button('Website package',()=>openPanel(host,'Publish a website package price',panel=>{
     const select=panel.querySelector('select[name="service_id"]');if(select&&[...select.options].some(o=>o.value===service.id))select.value=service.id;
    }),'btn outline'));
    card.append(actions);cards.append(card);
   }
  };
  [search,status].forEach(x=>x.addEventListener('input',draw));draw();addTop(host,board);
 }
 function staffDirectory(staff,{host}){
  const board=section('Staff directory','See who can access FxMyRide. Invites and permission changes remain subject to existing authorization checks.');
  const controls=b('div','bm-x-controls'),search=b('input'),state=b('select');
  search.type='search';search.placeholder='Find a team member';
  [['all','All staff'],['active','Active'],['inactive','Inactive']].forEach(([v,t])=>{let o=b('option','',t);o.value=v;state.append(o);});controls.append(search,state);
  const grid=b('div','bm-x-service-grid');
  const draw=()=>{
   grid.replaceChildren();const rows=staff.filter(u=>(state.value==='all'||Boolean(u.active)===(state.value==='active'))&&[u.name,u.username].join(' ').toLowerCase().includes(search.value.toLowerCase()));
   if(!rows.length)grid.append(b('p','bm-x-empty','No matching staff.'));else for(const u of rows){
    const item=b('article','bm-x-service-card'),head=b('div','bm-x-review-head');head.append(b('strong','',u.name),pill(u.active?'Active':'Inactive',u.active?'good':''));
    item.append(head,b('small','',u.username||'Staff member'));grid.append(item);
   }
  };
  [search,state].forEach(x=>x.addEventListener('input',draw));draw();board.append(controls,button('Invite team member',()=>openPanel(host,'Create an unsent invitation'),'btn outline'),grid);addTop(host,board);
 }
 function automationCards(d,{host,has}){
  const board=section('Draft automation overview','Rule actions create internal drafts only. No text or email is sent to customers automatically.');
  const stats=b('div','bm-x-kpis');
  const rules=d.rules||[],runs=d.runs||[];
  for(const [name,val] of [['Total rules',rules.length],['Draft rules enabled',rules.filter(r=>r.enabled).length],['Failed runs',runs.filter(r=>r.status==='failed').length],['Messages sent',0]]){
   const item=b('div','bm-x-kpi');item.append(b('small','',name),b('strong','',String(val)));stats.append(item);
  }
  const grid=b('div','bm-x-service-grid');
  const workflows=[['Appointment reminders','Booking-related customer communication drafts'],['Job completed','Completion updates and service records'],['Review follow-up','Request feedback only where consent allows']];
  for(const [name,detail] of workflows){
   const item=b('article','bm-x-service-card');item.append(b('strong','',name),b('p','',detail),pill('Draft only'));
   if(has('communications.automations'))item.append(button('Configure a draft rule',()=>openPanel(host,'Add a draft automation'),'btn outline'));grid.append(item);
  }
  board.append(stats,grid);addTop(host,board);
 }
 window.FxBusinessWidgets={editorial,reviewInbox,events,staffWeek,analytics,system,catalogue,staffDirectory,automationCards,analyticsQuery:{value:''}};
})();
