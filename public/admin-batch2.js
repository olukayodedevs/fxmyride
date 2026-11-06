/* FxMyRide Batch 2 — focused website/content editing.
 * UI-only progressive enhancement. All writes remain on existing authorized API routes.
 */
(()=>{
 'use strict';
 const root=document.querySelector('#admin-panel');
 if(!root)return;
 const one=selector=>root.querySelector(selector);
 const all=selector=>[...root.querySelectorAll(selector)];
 const el=(tag,className='',text)=>{
  const node=document.createElement(tag);if(className)node.className=className;
  if(text!==undefined)node.textContent=String(text);return node;
 };
 const activeTab=()=>document.querySelector('[data-tab][aria-current="true"]')?.dataset.tab;
 const motion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 const labelNode=(form,name)=>form.elements[name]?.closest('label');
 const to=(node,target)=>{if(node&&!target.contains(node))target.append(node);};
 const button=(text,fn,cls='btn outline')=>{
  const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
 };
 const businessTool=name=>{
  const sidebar=document.querySelector('[data-tab="manager"]');
  if(!sidebar)return;
  window.fxRequestedBusinessTool=name;sidebar.click();
 };
 function enhanceManager(){
  if(activeTab()!=='manager')return;
  const content=one('#bm-content');
  const nav=one('#bm-tool-nav');
  if(!content||!nav||content.querySelector('.fx2-breadcrumb')||!content.querySelector('.bm-card,.bm-x-board,.bm-gallery-section'))return;
  const active=nav.querySelector('[data-bm-section][aria-current=true]');
  const crumbs=el('div','fx2-breadcrumb');
  const text=el('p','', 'Business Controls / '+(active?.querySelector('.bm-tool-name')?.textContent||'Workspace'));
  crumbs.append(text,button('Browse tools',()=>{
   nav.scrollIntoView({behavior:motion(),block:'start'});
   one('#bm-search')?.focus({preventScroll:true});
  }));
  content.prepend(crumbs);
 }
 function enhanceReviews(){
  if(activeTab()!=='reviews')return;
  const heading=one('h2');
  const table=one('.table-wrap table');
  if(!table||table.dataset.fx2Reviews||!heading)return;
  table.dataset.fx2Reviews='1';
  const rows=[...table.tBodies[0]?.rows||[]];
  const control=el('section','fx2-review-controls');
  control.append(el('p','', 'Manual customer reviews are separate from verified review invitations. Publish only genuine feedback with permission.'));
  const nav=el('nav','fx2-review-tabs');nav.setAttribute('aria-label','Filter customer reviews');
  const meta=el('p','fx2-count');meta.setAttribute('role','status');
  const actions=el('div','fx2-review-actions');
  actions.append(button('Verified reviews & invitations',()=>businessTool('review-requests'),'btn outline'));
  control.append(nav,meta,actions);
  heading.closest('.toolbar')?.after(control);
  if(!control.isConnected)table.closest('.table-wrap').before(control);
  const views=[['all','All'],['published','Published'],['draft','Not published'],['sample','Sample data']];
  const buttons=[];
  const show=view=>{
   let found=0;
   rows.forEach(row=>{
    const values=[...row.cells].map(td=>td.textContent.trim());
    const sample=values[3]?.toLowerCase()==='yes';
    const published=values[4]?.toLowerCase()==='yes';
    const state=view==='all'||(view==='sample'&&sample)||(view==='published'&&published)||(view==='draft'&&!sample&&!published);
    row.hidden=!state;if(state)found++;
   });
   meta.textContent=found+' review(s) in this view';
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reviewView===view)));
  };
  for(const [value,title] of views){
   const b=button(title,()=>show(value));b.dataset.reviewView=value;nav.append(b);buttons.push(b);
  }
  show('all');
 }
 function enhanceBlog(){
  if(activeTab()!=='posts')return;
  const form=one('#post');
  if(!form||form.dataset.fx2Blog)return;
  form.dataset.fx2Blog='1';
  const header=el('div','fx2-editor-intro');header.append(el('p','', 'Write first, then add photos, SEO details or scheduling. Save keeps your edits. A separate confirmation is required before publication.'));
  const nav=el('nav','fx2-editor-tabs');nav.setAttribute('aria-label','Article editor sections');
  const sections=[
   {key:'write',title:'1. Write',note:'Title, public URL, summary and article body.'},
   {key:'media',title:'2. Images',note:'Choose images and add alternative descriptions.'},
   {key:'advanced',title:'3. SEO & publishing',note:'Optional metadata, workflow status and schedule.'}
  ];
  const containers=new Map();
  for(const {key,title,note} of sections){
   const section=el('section','fx2-article-section');section.dataset.articleSection=key;
   section.append(el('h3','',title),el('p','fx2-hint',note));
   containers.set(key,section);
  }
  const write=containers.get('write'),media=containers.get('media'),advanced=containers.get('advanced');
  for(const name of ['title','slug','excerpt'])to(labelNode(form,name),write);
  const editor=form.querySelector('#body-editor');
  const existingAutosave=editor?.nextElementSibling?.getAttribute('role')==='status'?editor.nextElementSibling:null;
  const editorHelp=existingAutosave?.nextElementSibling?.classList?.contains('small')?existingAutosave.nextElementSibling:null;
  for(const selector of ['.editor-toolbar','#body-editor'])to(form.querySelector(selector),write);
  if(existingAutosave)to(existingAutosave,write);
  if(editorHelp)to(editorHelp,write);
  for(const selector of ['.blog-photo-panel','.blog-cover-card','.blog-media-advanced'])to(form.querySelector(selector),media);
  for(const name of ['category','seo_title','seo_description','canonical_url','workflow','published','publish_at'])
   to(labelNode(form,name),advanced);
  const tabs=[];
  const show=(key,focus=false)=>{
   for(const [name,section] of containers)section.hidden=name!==key;
   tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.editorTab===key)));
   if(focus)containers.get(key)?.querySelector('input,select,textarea,[contenteditable],button')?.focus({preventScroll:true});
  };
  for(const {key,title} of sections){
   const b=button(title,()=>show(key,true),'fx2-editor-tab');b.dataset.editorTab=key;tabs.push(b);nav.append(b);
  }
  const save=form.querySelector('button:not([type="button"])');
  if(save)save.textContent='Save article';
  const actionArea=el('div','fx2-editor-actions');
  if(save)actionArea.append(save);
  for(const node of [...form.querySelectorAll('a[href^="/admin/preview/"],#history,#revisions')])
   actionArea.append(node);
  form.querySelector('h2')?.after(header,nav,...containers.values(),actionArea);
  if(!form.querySelector('h2'))form.prepend(header,nav,...containers.values(),actionArea);
  form.addEventListener('invalid',event=>{
   if(write.contains(event.target))show('write');
   else if(media.contains(event.target))show('media');
   else if(advanced.contains(event.target))show('advanced');
  },true);
  show('write');
 }
 function recoveredArticle(){
  if(activeTab()!=='posts'||!window.fx2RecoveredArticle)return;
  const banner=one('#fx2-recovery-banner');
  if(banner)return;
  const saved=window.fx2RecoveredArticle;
  if(!saved||typeof saved.bodyPlain!=='string')return;
  const div=el('div','fx2-recovery-banner');div.id='fx2-recovery-banner';
  div.append(el('strong','', 'Recovered editorial autosave available'),
   el('p','', 'You can load the recovered text into a NEW unpublished article. This will not overwrite the original. Choose a new URL identifier before saving.'));
  div.append(button('Load into new draft',()=>{
   const newButton=one('#new');if(!newButton)return;
   newButton.click();
   const form=one('#post'),editor=one('#body-editor');
   if(!form||!editor)return;
   if(form.elements.title)form.elements.title.value=saved.title||'Recovered article';
   if(form.elements.excerpt)form.elements.excerpt.value=saved.excerpt||'Recovered editorial draft. Review the recovered text.';
   if(form.elements.slug)form.elements.slug.value='';
   if(form.elements.workflow)form.elements.workflow.value='draft';
   if(form.elements.published)form.elements.published.checked=false;
   if(form.elements.publish_at)form.elements.publish_at.value='';
   editor.textContent=saved.bodyPlain;
   editor.dispatchEvent(new Event('input',{bubbles:true}));
   form.dispatchEvent(new Event('input',{bubbles:true}));
   window.fx2RecoveredArticle=null;
   div.remove();
   form.scrollIntoView({block:'start',behavior:motion()});
  },'btn'));
  div.append(button('Discard recovery',()=>{window.fx2RecoveredArticle=null;div.remove();},'btn outline'));
  (one('.toolbar')||root.firstElementChild)?.after(div);
 }
 async function requestSettings(method,data){
  const response=await fetch('/api/admin/settings',{method,headers:{'Content-Type':'application/json'},credentials:'same-origin',...(data?{body:JSON.stringify(data)}:{})});
  const json=await response.json();
  if(!response.ok)throw Error(json.error||'Unable to save settings.');
  return json;
 }
 function enhanceSettings(){
  if(activeTab()!=='settings')return;
  const form=one('#settings');
  if(!form||form.dataset.fx2Settings)return;
  form.dataset.fx2Settings='1';
  const source=[
   {key:'contact',name:'Contact & hours',fields:['email','phone','phoneLive','hours','googleReviews','areas']},
   {key:'branding',name:'Brand colours',fields:['theme']},
   {key:'homepage',name:'Homepage',fields:['homeHeadline','homeDescription']},
   {key:'buttons',name:'Buttons & labels',fields:['primaryCta','phoneCta','oilCta','tireCta','batteryCta','mobileCallLabel','mobileQuoteLabel']}
  ];
  const nav=el('nav','fx2-settings-tabs');nav.setAttribute('aria-label','Website settings categories');
  const sections=new Map(),buttons=[];
  const notice=el('p','fx2-hint','Save each category separately. Other unsaved categories will be left unchanged.');
  const show=(key,focus=false)=>{
   sections.forEach((section,name)=>{section.hidden=name!==key;});
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.settingsCategory===key)));
   if(focus)sections.get(key)?.querySelector('input,select,textarea')?.focus({preventScroll:true});
  };
  for(const group of source){
   const section=el('section','fx2-setting-group');section.dataset.settingsGroup=group.key;
   section.append(el('h3','',group.name));
   for(const name of group.fields)to(labelNode(form,name),section);
   const save=button('Save '+group.name,async()=>{
    const status=section.querySelector('[role=status]');
    if(group.fields.some(name=>{
     const input=form.elements[name];
     return input&&!input.checkValidity();
    })){
     status.textContent='Check the highlighted fields in this section.';
     group.fields.map(name=>form.elements[name]).find(input=>input&&!input.checkValidity())?.focus();
     return;
    }
    save.disabled=true;status.textContent='Saving '+group.name+'…';
    try{
     const current=await requestSettings('GET');
     for(const name of group.fields){
      const input=form.elements[name];if(!input)continue;
      current[name]=input.type==='checkbox'?input.checked:input.value;
     }
     await requestSettings('PATCH',current);
     window.FxAdminUI?.markFieldsClean?.(form,group.fields);
     status.textContent=group.name+' saved successfully. Refresh the public site to check the result.';
    }catch(e){status.textContent='Could not save: '+e.message;}
    finally{save.disabled=false;}
   },'btn');
   const status=el('p','fx2-save-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   section.append(save,status);
   sections.set(group.key,section);
   const tab=button(group.name,()=>show(group.key,true),'fx2-editor-tab');
   tab.dataset.settingsCategory=group.key;buttons.push(tab);nav.append(tab);
  }
  const preview=el('section','fx2-site-preview');preview.append(el('h3','','Homepage text preview'));
  const headline=el('strong',''),description=el('p',''),actions=el('p','fx2-preview-cta');
  preview.append(headline,description,actions,el('small','','Preview only. Nothing is published by this preview.'));
  const paint=()=>{
   headline.textContent=form.elements.homeHeadline?.value||'Homepage heading';
   description.textContent=form.elements.homeDescription?.value||'Homepage description';
   actions.textContent=form.elements.primaryCta?.value||'Button label';
  };
  form.addEventListener('input',paint);paint();
  const originalSubmit=[...form.querySelectorAll('button')].find(b=>b.type==='submit');
  if(originalSubmit)originalSubmit.textContent='Save all website settings';
  form.querySelector('h2')?.after(notice,nav,...sections.values(),preview);
  if(!form.querySelector('h2'))form.prepend(notice,nav,...sections.values(),preview);
  form.addEventListener('invalid',event=>{
   for(const group of source)if(sections.get(group.key)?.contains(event.target)){show(group.key);break;}
  },true);
  show(source[0].key);
 }
 function enhanceApartmentEvents(){
  if(activeTab()!=='apartment-events')return;
  const list=all('[data-apartment-edit]');
  if(!list.length||one('#fx2-apartment-picker'))return;
  const toolbar=one('.toolbar');
  if(!toolbar)return;
  const activeEditor=document.activeElement?.closest?.('[data-event-index]');
  let index=activeEditor?Number(activeEditor.dataset.eventIndex):0;
  index=Math.max(0,Math.min(index,list.length-1));
  const nav=el('nav','fx2-apartment-picker');nav.id='fx2-apartment-picker';nav.setAttribute('aria-label','Choose apartment service day');
  const count=el('p','fx2-hint','Edit one service day at a time. Changes to multiple days are saved together with Save service days.');
  const show=(i,focus=false)=>{
   index=i;
   list.forEach((section,n)=>{section.hidden=n!==index;});
   [...nav.querySelectorAll('button')].forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.eventChoice)===index)));
   if(focus)list[index]?.querySelector('input')?.focus({preventScroll:true});
  };
  for(let i=0;i<list.length;i++){
   const section=list[i];
   const name=section.querySelector('input[name^="name"]')?.value||'New service day';
   const date=section.querySelector('input[name^="serviceDate"]')?.value||'Date not set';
   const open=section.querySelector('input[name^="open"]')?.checked;
   const b=button(name+' · '+date+(open?' · Open':' · Closed'),()=>show(i,true),'fx2-event-choice');
   b.dataset.eventChoice=String(i);nav.append(b);
   section.querySelector('input[name^="name"]')?.addEventListener('input',event=>{
    const label=event.target.value.trim()||'New service day';
    b.textContent=label+' · '+(section.querySelector('input[name^="serviceDate"]')?.value||'Date not set')+(section.querySelector('input[name^="open"]')?.checked?' · Open':' · Closed');
   });
  }
  toolbar.after(count,nav);
  if(document.querySelector('[data-tab="manager"]')){
   const operations=button('Manage resident requests & technicians',()=>businessTool('event-operations'),'btn outline');
   nav.after(operations);
  }
  const save=one('#save-events');if(save)save.textContent='Save service days';
  show(index);
 }
 let pending=false;
 function enhance(){
  if(!root.isConnected)return;
  enhanceManager();enhanceBlog();recoveredArticle();enhanceReviews();
  enhanceSettings();enhanceApartmentEvents();
 }
 const observer=new MutationObserver(()=>{
  if(pending)return;
  pending=true;
  queueMicrotask(()=>{pending=false;enhance();});
 });
 observer.observe(root,{childList:true,subtree:true});
 enhance();
})();