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
    const link=b('a','btn outline','Preview');link.href='/admin/preview/'+encodeURIComponent(p.id);link.target='_blank';link.rel='noopener noreferrer';row.append(info,link);
    const adminBlog=document.querySelector('[data-tab="posts"]');
    if(adminBlog){
     const edit=button('Edit article',()=>{window.fx2EditBlogId=p.id;adminBlog.click();},'btn outline');
     row.append(edit);
    }
    agenda.append(row);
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
 let eventMemory={eventId:'',tab:'overview'};
 function events(d,{host,has}){
  const board=section('Service day overview','Choose a service day, then open the page you need. Each page shows only its own tools.');
  board.classList.add('bm-x-event-workspace');
  const picker=b('select');picker.setAttribute('aria-label','Select a service day');
  const events=d.events||[];
  for(const e of events){const op=b('option','',e.name+' · '+(e.serviceDate||'Date not set'));op.value=e.id;picker.append(op);}
  if(events.some(e=>e.id===eventMemory.eventId))picker.value=eventMemory.eventId;
  else if(events.length)eventMemory.eventId=picker.value;
  const definitions=[
   ['overview','Overview',true],
   ['requests','Resident Requests',true],
   ['schedule','Schedule',has('bookings.manage')],
   ['staff','Staff & Inventory',has('events.assign')||has('inventory.view')||has('inventory.manage')],
   ['settings','Settings',has('events.manage')]
  ].filter(x=>x[2]);
  const tabs=b('div','bm-x-event-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Service day pages');
  const panes=b('div','bm-x-event-pages');const views={};const controls={};
  for(const [id,label] of definitions){
   const pane=b('section','bm-x-event-pane');pane.id='bm-event-page-'+id;pane.hidden=true;
   pane.setAttribute('role','tabpanel');pane.setAttribute('tabindex','-1');
   pane.setAttribute('aria-labelledby','bm-event-tab-'+id);views[id]=pane;
   const tab=button(label,()=>switchView(id,true),'bm-x-event-tab');
   tab.id='bm-event-tab-'+id;tab.setAttribute('role','tab');
   tab.setAttribute('aria-controls',pane.id);tab.setAttribute('aria-selected','false');
   tab.setAttribute('tabindex','-1');
   tab.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();const buttons=[...tabs.querySelectorAll('[role="tab"]')];
    const n=buttons.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?buttons.length-1:
     (n+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
    buttons[next].focus();buttons[next].click();
   });
   tabs.append(tab);controls[id]=tab;panes.append(pane);
  }
  const stats=b('div','bm-x-kpis'),overviewRequests=b('div','bm-x-event-requests'),requests=b('div','bm-x-event-requests'),staffSummary=b('div','bm-x-event-staff-summary');
  views.overview.append(stats,overviewRequests);views.requests.append(requests);
  if(views.staff)views.staff.append(staffSummary);
  const matchFor=(event,registration)=>registration.campaign_id===event?.id||registration.event_id===event?.id||registration.slug===event?.slug;
  const matches=()=>{const event=events.find(e=>e.id===picker.value);return event?(d.registrations||[]).filter(r=>matchFor(event,r)):[];};
  const selectedEvent=()=>events.find(e=>e.id===picker.value);
  const selectForms=()=>{
   const first=matches()[0]?.id;
   for(const pane of Object.values(views)){
    pane.querySelectorAll('select[name="campaign_id"]').forEach(sel=>{
     if([...sel.options].some(o=>o.value===picker.value))sel.value=picker.value;
    });
    if(first)pane.querySelectorAll('select[name="id"]').forEach(sel=>{
     if([...sel.options].some(o=>o.value===first))sel.value=first;
    });
   }
  };
  const pageTitles={
   overview:['Service day overview','Key details and recent resident requests for this service day.'],
   requests:['Resident requests','Review residents and complete request-related actions for the selected building.'],
   schedule:['Schedule','Schedule an accepted resident and manage future service-day dates.'],
   staff:['Staff & Inventory','See assigned technicians and reserved stock for this service day.'],
   settings:['Service day settings','Manage service days and reusable event templates.']
  };
  const switchView=(id,scroll=false)=>{
   if(!views[id])id='overview';
   eventMemory.tab=id;
   const [title,description]=pageTitles[id];
   const head=board.querySelector('.bm-x-header');
   if(head){head.querySelector('h2').textContent=title;head.querySelector('p').textContent=description;}
   for(const [key,pane] of Object.entries(views)){
    const selected=key===id;
    pane.hidden=!selected;
    controls[key].setAttribute('aria-selected',String(selected));
    controls[key].setAttribute('tabindex',selected?'0':'-1');
    controls[key].classList.toggle('is-active',selected);
   }
   selectForms();
   if(scroll)requestAnimationFrame(()=>{
    // Scroll a short distance to the selected page, never down through other pages.
    tabs.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
   });
  };
  const makeRequestRow=(r,canManage)=>{
   const row=b('div','bm-x-agenda-row'),info=b('div');
   info.append(b('strong','',r.name||'Resident'),b('small','',nice(r.status)+' · '+(r.selection||'Service request')+(r.unit?' · Unit '+r.unit:'')));
   row.append(info);
   const focusAction=(page,caption)=>{
    switchView(page,true);
    const panel=[...(views[page]?.querySelectorAll('.bm-card')||[])]
      .find(el=>el.querySelector('h2')?.textContent?.includes(caption));
    const sel=panel?.querySelector('select[name="id"]');
    if(sel&&[...sel.options].some(o=>o.value===r.id))sel.value=r.id;
    panel?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    panel?.querySelector('select,button')?.focus({preventScroll:true});
   };
   if(canManage){
    const actions=b('div','bm-x-request-actions');
    actions.append(button('Review',()=>focusAction('requests','Update a resident request'),'btn outline'));
    if(has('events.convert'))actions.append(button('Prepare job',()=>focusAction('requests','Create draft work order'),'btn outline'));
    if(has('bookings.manage')&&['accepted','checked_in'].includes(r.status))
     actions.append(button('Schedule',()=>focusAction('schedule','Schedule accepted resident'),'btn outline'));
    row.append(actions);
   }
   return row;
  };
  const draw=()=>{
   const event=selectedEvent(),residents=matches();
   stats.replaceChildren();overviewRequests.replaceChildren();requests.replaceChildren();
   if(!event){
    stats.append(b('p','bm-x-empty','No service days created yet.'));
    requests.append(b('p','bm-x-empty','Create a service day under Settings to get started.'));
    return;
   }
   for(const [label,value] of [['Service date',event.serviceDate||'Not set'],['Requests',Number(event.registered??residents.length)],['Waitlisted',Number(event.waitlisted||0)],['Status',nice(event.status||'unknown')]]){
    const card=b('div','bm-x-kpi');card.append(b('small','',label),b('strong','',String(value)));stats.append(card);
   }
   overviewRequests.append(b('h3','','Recent resident requests'));
   const preview=residents.slice(0,3);
   if(!preview.length)overviewRequests.append(b('p','bm-x-empty','No requests yet for this service day.'));
   for(const r of preview)overviewRequests.append(makeRequestRow(r,false));
   if(residents.length>3)overviewRequests.append(button('See all '+residents.length+' requests',()=>switchView('requests',true),'btn outline'));
   requests.append(b('h3','','Residents for '+event.name));
   if(!residents.length)requests.append(b('p','bm-x-empty','No resident requests linked to this service day.'));
   for(const r of residents)requests.append(makeRequestRow(r,has('events.manage')));
   if(views.staff){
    staffSummary.replaceChildren();
    const assigned=(d.assignments||[]).filter(a=>a.campaign_id===event.id);
    const allocated=(d.inventory_allocations||[]).filter(a=>a.campaign_id===event.id);
    staffSummary.append(b('h3','','Assigned technicians'));
    if(!assigned.length)staffSummary.append(b('p','bm-x-empty','No technicians assigned to this service day.'));
    for(const a of assigned){
     const tech=(d.staff||[]).find(u=>u.id===a.user_id);
     const row=b('div','bm-x-agenda-row');row.append(b('strong','',tech?.name||'Technician'));
     staffSummary.append(row);
    }
    staffSummary.append(b('h3','','Reserved inventory'));
    if(!allocated.length)staffSummary.append(b('p','bm-x-empty','No inventory reserved for this service day.'));
    for(const a of allocated){
     const row=b('div','bm-x-agenda-row');
     row.append(b('strong','',a.name||a.sku||'Inventory item'),b('small','','Reserved '+Number(a.quantity||0)+' · Used '+Number(a.used_quantity||0)));
     staffSummary.append(row);
    }
   }
   selectForms();
  };
  picker.addEventListener('change',()=>{eventMemory.eventId=picker.value;draw();});
  const top=b('div','bm-x-controls');top.append(picker);
  if(has('events.manage'))top.append(button('New service day',()=>switchView('settings',true),'btn outline'));
  board.append(top,tabs,panes);
  board._fxPages=views;board._fxSwitch=switchView;board._fxRefresh=draw;
  draw();switchView(views[eventMemory.tab]?eventMemory.tab:'overview');
  addTop(host,board);
 }
 function finishEvents(host){
  const board=host.querySelector('.bm-x-event-workspace');if(!board||!board._fxPages)return;
  const pages=board._fxPages;
  const panels=[...host.children].filter(x=>x!==board&&x.classList?.contains('bm-card'));
  const targetFor=card=>{
   const title=card.querySelector('h2,h3')?.textContent?.toLowerCase().trim()||'';
   if(['resident requests','update a resident request','create draft work order'].some(x=>title.includes(x))||title.includes('calculate event service estimate'))return 'requests';
   if(title.includes('schedule accepted resident')||title.includes('recurring event drafts'))return 'schedule';
   if(['event staff assignments','assign staff','allocated event stock','reserve inventory','record event stock'].some(x=>title.includes(x)))return 'staff';
   return 'settings';
  };
  for(const card of panels){
   const title=card.querySelector('h2,h3')?.textContent?.toLowerCase().trim()||'';
   // The selected-building resident inbox above replaces the old unfiltered global table.
   if(['resident requests','event staff assignments','allocated event stock'].includes(title)){card.remove();continue;}
   const target=targetFor(card);
   (pages[target]||pages.overview).append(card);
  }
  // Keep any explanatory notes with the Overview instead of leaving panels below every tab.
  for(const note of [...host.children].filter(x=>x.classList?.contains('bm-notice')))pages.overview.append(note);
  board._fxSwitch(eventMemory.tab);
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
    const from=new Date(current.getFullYear(),current.getMonth(),current.getDate()).getTime(),to=new Date(current.getFullYear(),current.getMonth(),current.getDate()+1).getTime();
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
 window.FxBusinessWidgets={editorial,reviewInbox,events,finishEvents,staffWeek,analytics,system,catalogue,staffDirectory,automationCards,analyticsQuery:{value:''}};
})();
