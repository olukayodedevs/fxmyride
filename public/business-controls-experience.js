/* Business Controls experience: progressive, accessible UI without replacing backend permissions. */
(()=>{'use strict';
 const explanations={
  'governance':['Set up how FxMyRide works','Settings marked Active rule change behavior. Saved defaults are preferences, not live enforcement.','Review settings','Advanced settings'],
  'documents':['Keep financial paperwork organized','Find issued documents and download PDFs. Corrections and accounting controls require additional approval.','Invoice documents','Accounting & compliance'],
  'catalogue':['Manage services and pricing','See your service catalogue, then change individual prices or website package mappings.','Services','Pricing tools'],
  'event-operations':['Manage your service days','Review resident requests and plan staff, stock and scheduling for each event.','Service days','Event planning'],
  'backups':['Protect your business information','See encryption and backup health. Creating an archive does not restore or replace your database.','Create encrypted backup','Backup administration'],
  'exports':['Download your business data securely','Choose one record category and download a time-limited export. Export links contain access tokens.','Prepare a private export','Export history'],
  'privacy':['Handle privacy requests carefully','Review requests and legal holds before applying changes to customer records. Anonymization may be irreversible.','Privacy requests','Sensitive actions'],
  'staff':['Manage your team and permissions','Create invitations and review roles. Invitations are generated but are not sent automatically.','Invitations','Role administration'],
  'blog-editorial':['Plan and publish useful content','View articles by month, check their workflow status, and review your saved drafts.','Editorial calendar','Editorial administration'],
  'media-management':['Find and manage your images','Browse uploaded images, check where they are used, and update descriptions. Referenced images are protected.','Media library','Advanced image controls'],
  'review-requests':['Build trust with real reviews','Track feedback and verified invitations. Creating a review link does not send a message.','Review invitations','Review administration'],
  'automations':['Prepare reliable follow-ups','Manage draft-generation rules and consent. Live email, SMS and payment actions are currently disabled.','Rules','Automation configuration'],
  'integrations':['Manage connected services','Review provider setup. A stored credential is not proof that an integration works.','Your providers','Gateway configuration'],
  'analytics':['Understand your business performance','Review job volume and conversion. These accounting measures should not be interpreted as profit.','Job completion','Detailed reports'],
  'system-health':['Understand system diagnostics','Status reflects the current environment only; development health does not prove production readiness.','Recent errors','Diagnostic history'],
  'staff-availability':['Plan your team schedule','Review the week and record each technician’s availability or time off.','Availability','Availability management'],
  'job-checklists':['Complete jobs consistently','Select a work order, review its required tasks, and record completion.','Open a job checklist','Checklist administration']
 };
 const primary={
  governance:['Scheduling','Jobs'],
  documents:['Invoice documents','PDF downloads'],
  catalogue:['Services'],
  'event-operations':['Service days','Resident requests'],
  backups:['Create encrypted backup','Automatic backup schedule'],
  exports:['Prepare a private export','Recent exports'],
  privacy:['Preview privacy impact','Privacy requests'],
  staff:['Create an unsent invitation','Invitations'],
  'blog-editorial':['Recover an autosaved draft'],
  'media-management':[],
  'review-requests':['Review invitations','Review moderation queue'],
  automations:['Rules','Execution history'],
  integrations:['Your providers','Recent webhook activity'],
  analytics:[],
  'system-health':['Recent errors'],
  'staff-availability':['Add availability'],
  'job-checklists':['Open a job checklist','Checklist']
 };
 const panelTitle=node=>node.querySelector('h2,h3')?.textContent?.trim()||'';
 const matches=(a,needle)=>a.toLowerCase().includes(needle.toLowerCase());
 function enhance(name,host){
  const definition=explanations[name];
  if(!definition||!host?.isConnected)return;
  host.querySelector('.bm-experience-intro')?.remove();
  const previous=host.querySelector('.bm-advanced-section');if(previous){for(const card of [...previous.querySelector('.bm-advanced-content')?.children||[]])host.append(card);previous.remove();}
  // Explanation remains available on demand, but no promotional heading or paragraph
  // appears ahead of the task controls on any Business Controls subpage.
  const introduction=document.createElement('details');introduction.className='bm-experience-intro bm-help-disclosure';
  const helpToggle=document.createElement('summary');helpToggle.textContent='About this tool';
  const explanation=document.createElement('p');explanation.textContent=definition[1];
  introduction.append(helpToggle,explanation);
  host.append(introduction);
  // Event Operations owns its own five separate pages; never move those forms into one long Advanced section.
  if(name==='event-operations')return;
  const cards=[...host.children].filter(x=>x.classList?.contains('bm-card')||x.classList?.contains('panel')&&x.querySelector('h2,h3'));
  const featured=primary[name]||[],important=[];
  // Preserve current event handlers by moving existing card nodes, never rebuilding forms.
  for(const card of cards){const title=panelTitle(card);if(featured.some(text=>matches(title,text)))important.push(card);}
  if(!['media-management','analytics','blog-editorial','staff-availability'].includes(name)&&important.length<Math.min(cards.length,2))for(const card of cards)if(important.length<Math.min(cards.length,2)&&!important.includes(card))important.push(card);
  if(cards.length<=2)return;
  const hidden=cards.filter(x=>!important.includes(x));
  if(!hidden.length)return;
  const wrap=document.createElement('details');wrap.className='bm-advanced-section';
  const label=hidden.length+' additional '+(hidden.length===1?'tool':'tools')+' & settings';
  const summary=document.createElement('summary');summary.textContent='More actions · '+label;
  const content=document.createElement('div');content.className='bm-advanced-content';
  hidden.forEach(item=>content.append(item));wrap.append(summary,content);
  host.append(wrap);
 }
 const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
 const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
 const button=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
 const isUploadPath=path=>typeof path==='string'&&/^\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/i.test(path);
 const showMessage=(n,message,isError=false)=>{n.textContent=message;n.setAttribute('role',isError?'alert':'status');};
 function mediaGallery(rows,{host,api,has,onInsert,onCover}={}){
  let media=[...rows],selected=null,q='',filter='all';
  const section=el('section','bm-gallery-section');
  const title=el('div','bm-gallery-header'),head=el('div');
  head.append(el('h2','', 'Your media library'),el('p','','Images uploaded to FxMyRide. Select one to preview it, edit its description or check where it is used.'));
  const uploadButton=button('Upload image',()=>{uploader.hidden=!uploader.hidden;if(!uploader.hidden)file.focus();},'btn bm-gallery-upload');
  title.append(head);if(has?.('media.upload'))title.append(uploadButton);
  const uploader=el('form','bm-gallery-uploader');uploader.hidden=true;
  uploader.innerHTML='<label>Choose a photo<input type="file" name="file" accept="image/png,image/jpeg,image/webp" required></label><label>Describe the image for accessibility<input type="text" name="alt" maxlength="300" placeholder="E.g. technician fitting winter tires" required></label><button type="submit" class="btn">Upload to Media Library</button><p role="status" aria-live="polite"></p>';
  const file=uploader.elements.file,uploadAlt=uploader.elements.alt,uploadFeedback=uploader.querySelector('[role=status]');
  const controls=el('div','bm-gallery-filters'),search=el('input');
  search.type='search';search.placeholder='Search images by filename or description';search.setAttribute('aria-label','Search library');
  const select=el('select');select.setAttribute('aria-label','Filter media');[['all','All images'],['active','Active'],['used','Used'],['unused','Unused'],['archived','Archived']].forEach(([value,label])=>{const option=el('option','',label);option.value=value;select.append(option);});
  controls.append(search,select);
  const count=el('p','bm-gallery-count'),grid=el('div','bm-gallery-grid'),detail=el('div','bm-gallery-detail');detail.setAttribute('aria-live','polite');detail.setAttribute('aria-label','Selected image details');
  const feedback=el('p','bm-gallery-feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  const redraw=()=>{
   const filtered=media.filter(m=>!m.deleted_at&&(filter==='all'||(filter==='active'&&!m.archived_at)||(filter==='used'&&m.reference_count>0)||(filter==='unused'&&!m.reference_count)||(filter==='archived'&&m.archived_at))&&[m.filename,m.alt].join(' ').toLowerCase().includes(q));
   count.textContent=filtered.length+' of '+media.filter(m=>!m.deleted_at).length+' images';
   grid.replaceChildren();
   if(!filtered.length)grid.append(el('p','bm-gallery-empty',media.length?'No images match this filter.':'No images yet. Use Upload image to add the first one.'));
   for(const m of filtered){
    const card=button('',()=>{selected=m.id;redraw();renderDetails();detail.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});},'bm-gallery-item');
    card.setAttribute('aria-label','Open '+(m.alt||m.filename));
    card.setAttribute('aria-pressed',String(selected===m.id));
    const thumb=el('div','bm-gallery-thumb');
    if(isUploadPath(m.path)){const img=el('img');img.src=m.path;img.alt=m.alt||m.filename;img.loading='lazy';img.decoding='async';img.onerror=()=>{img.remove();thumb.append(el('span','','Preview unavailable'));};thumb.append(img);}else thumb.append(el('span','','Preview unavailable'));
    const name=el('strong','',m.filename||'Unnamed image'),sub=el('small','',m.archived_at?'Archived':(m.reference_count>0?'Used in '+m.reference_count+' places':'Unused'));
    card.append(thumb,name,sub);grid.append(card);
   }
  };
  const handle=async(data,onSuccess,confirmText)=>{
   if(confirmText&&!window.confirm(confirmText))return;
   try{showMessage(feedback,'Working…');await api('media-management',data);onSuccess();showMessage(feedback,'Image updated successfully.');redraw();renderDetails();}
   catch(error){showMessage(feedback,error.message||'Could not update image.',true);}
  };
  const renderDetails=()=>{
   const m=media.find(x=>x.id===selected&&!x.deleted_at);
   detail.replaceChildren();detail.hidden=!m;
   if(!m)return;
   const preview=el('div','bm-gallery-large');
   if(isUploadPath(m.path)){const image=el('img');image.src=m.path;image.alt=m.alt||m.filename;image.onerror=()=>{image.remove();preview.append(el('p','','Preview unavailable'));};preview.append(image);}
   detail.append(preview,el('h3','',m.filename||'Image'),el('p','bm-gallery-usage',m.archived_at?'Archived · not shown in active list':m.reference_count>0?'Used in '+m.reference_count+' places':'Not currently referenced by site content'));
   const altForm=el('form','bm-gallery-alt');
   const label=el('label','', 'Image description');const input=el('textarea');input.name='alt';input.rows=2;input.maxLength=300;input.required=true;input.value=m.alt||'';label.append(input);
   const save=el('button','btn','Save description');save.type='submit';
   altForm.append(label);if(has?.('media.upload'))altForm.append(save);else input.readOnly=true;altForm.addEventListener('submit',e=>{e.preventDefault();if(!has?.('media.upload')||!altForm.reportValidity())return;handle({action:'update_alt',id:m.id,alt:input.value.trim()},()=>{m.alt=input.value.trim();});});detail.append(altForm);
   const acts=el('div','bm-gallery-detail-actions');
   if(!m.archived_at&&isUploadPath(m.path)&&onInsert)acts.append(button('Insert into article',()=>onInsert({...m}),'btn bm-gallery-insert'));
   if(!m.archived_at&&isUploadPath(m.path)&&onCover)acts.append(button('Use as cover image',()=>onCover({...m}),'btn bm-gallery-cover'));
   if(m.archived_at&&(onInsert||onCover))detail.append(el('p','bm-gallery-archive-notice','This image is archived. Restore it before using it in an article.'));
   const copy=button('Copy image link',async()=>{
    const link=new URL(m.path,location.origin).href;
    try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(link);else{const input=el('input');input.value=link;document.body.append(input);input.select();if(!document.execCommand('copy'))throw Error('Copy manually');input.remove();}showMessage(feedback,'Image link copied.');}catch{showMessage(feedback,'Copy this image link: '+link);}
   },'btn outline');if(isUploadPath(m.path))acts.append(copy);
   if(has?.('media.upload'))acts.append(button('Where is it used?',async()=>{
    try{
     const result=await api('media-management',{action:'references',id:m.id}),refs=result.references||[];
     detail.querySelector('.bm-gallery-reference-list')?.remove();
     const list=el('section','bm-gallery-reference-list');list.append(el('h4','','Image references'));
     if(!refs.length)list.append(el('p','','No references found. This image appears unused.'));
     else{
      list.append(el('p','',refs.length+' reference(s) currently protect this image from permanent removal.'));
      const ul=el('ul');
      for(const ref of refs){const item=el('li');item.append(el('strong','',String(ref.kind||'Content')),document.createTextNode(' · '+String(ref.id||'Linked record')));ul.append(item);}
      list.append(ul);
     }
     detail.append(list);
     showMessage(feedback,refs.length?'References loaded in the image details panel.':'No references found for this image.');
    }catch(e){showMessage(feedback,e.message,true);}
   },'btn outline'));
   if(has?.('media.upload'))acts.append(button(m.archived_at?'Restore image':'Archive image',()=>handle({action:m.archived_at?'restore':'archive',id:m.id},()=>{m.archived_at=m.archived_at?null:Date.now();},m.archived_at?null:'Archive this image? Referenced pages may still need it.'),'btn outline'));
   if(has?.('media.delete')&&m.archived_at)acts.append(button('Remove archived image',()=>handle({action:'delete',id:m.id,confirm:true},()=>{m.deleted_at=Date.now();selected=null;},'Remove this archived image? This action is only permitted when no content or recovery versions reference it.'),'btn bm-gallery-danger'));
   detail.append(acts);
  };
  search.addEventListener('input',()=>{q=search.value.toLowerCase();redraw();});
  select.addEventListener('change',()=>{filter=select.value;redraw();});
  uploader.addEventListener('submit',async e=>{
   e.preventDefault();if(!uploader.reportValidity())return;
   const chosen=file.files?.[0];if(!chosen)return;
   if(!['image/png','image/jpeg','image/webp'].includes(chosen.type)){showMessage(uploadFeedback,'Choose a PNG, JPEG or WebP image.',true);return;}
   if(chosen.size>12*1024*1024){showMessage(uploadFeedback,'Choose a photo smaller than 12 MB.',true);return;}
   const submit=uploader.querySelector('[type=submit]');submit.disabled=true;showMessage(uploadFeedback,'Preparing image…');
   try{
    const bitmap=await createImageBitmap(chosen);const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const data=canvas.toDataURL('image/webp',.82).split(',')[1];if(!data||data.length>4200000)throw Error('Photo is too large after optimization.');
    showMessage(uploadFeedback,'Uploading…');
    await api('media',{data,alt:uploadAlt.value.trim(),filename:chosen.name});
    media=await api('media-management');selected=media[0]?.id||null;uploader.reset();uploader.hidden=true;showMessage(feedback,'Image uploaded to your library.');redraw();renderDetails();
   }catch(error){showMessage(uploadFeedback,error.message||'Image upload failed.',true);}
   finally{submit.disabled=false;}
  });
  const workspace=el('div','bm-gallery-workspace');workspace.append(grid,detail);section.append(title,uploader,controls,count,workspace,feedback);if(!has?.('media.upload'))uploader.hidden=true;
  host.prepend(section);redraw();renderDetails();return section;
 }
 async function openMediaLibrary({api,has,onInsert,onCover}={}){
  if(typeof api!=='function')throw Error('Media Library is not available.');
  document.getElementById('fx-media-library-dialog')?.close();
  const dialog=el('dialog','bm-media-dialog');dialog.id='fx-media-library-dialog';
  dialog.setAttribute('aria-label','FxMyRide image gallery');
  const top=el('div','bm-media-dialog-top');top.append(el('strong','','Choose from your image library'));
  const close=button('Close',()=>dialog.close(),'btn outline bm-media-dialog-close');close.setAttribute('aria-label','Close Media Library');top.append(close);
  const body=el('div','bm-media-dialog-content');
  const status=el('p','bm-gallery-feedback','Loading your images…');status.setAttribute('role','status');
  body.append(status);dialog.append(top,body);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  try{dialog.showModal();}catch{dialog.setAttribute('open','');}
  try{
   const rows=await api('media-management');
   if(!dialog.isConnected)return;
   body.replaceChildren();
   mediaGallery(Array.isArray(rows)?rows:[],{host:body,api,has,
    onInsert:m=>{try{onInsert?.(m);dialog.close();}catch(error){status.textContent=error.message;body.append(status);}},
    onCover:m=>{try{onCover?.(m);dialog.close();}catch(error){status.textContent=error.message;body.append(status);}}
   });
   body.querySelector('input[type=search]')?.focus({preventScroll:true});
  }catch(error){status.textContent='Could not load Media Library: '+(error.message||'Please try again.');body.replaceChildren(status);}
  return dialog;
 }
 window.FxBusinessExperience={enhance,mediaGallery,openMediaLibrary,escape};
})();
