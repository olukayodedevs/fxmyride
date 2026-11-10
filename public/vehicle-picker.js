// Shared progressive-enhancement vehicle picker. No network dependency.
// Users can always type an unlisted make or model.
(()=>{'use strict';
const catalog={
Acura:['ILX','Integra','MDX','RDX','TLX'],Audi:['A3','A4','A5','A6','Q3','Q5','Q7'],BMW:['2 Series','3 Series','4 Series','5 Series','X1','X3','X5'],Buick:['Encore','Enclave','Envista'],Cadillac:['CT4','CT5','Escalade','XT4','XT5'],Chevrolet:['Bolt','Colorado','Cruze','Equinox','Malibu','Silverado','Suburban','Tahoe','Trax'],Chrysler:['300','Pacifica','Voyager'],Dodge:['Challenger','Charger','Durango','Grand Caravan','Journey'],Fiat:['500','500X'],Ford:['Bronco','Edge','Escape','Explorer','F-150','F-250','Focus','Fusion','Maverick','Mustang','Ranger'],Genesis:['G70','G80','GV70','GV80'],GMC:['Acadia','Canyon','Sierra','Terrain','Yukon'],Honda:['Accord','Civic','CR-V','Fit','HR-V','Odyssey','Passport','Pilot','Ridgeline'],Hyundai:['Accent','Elantra','Ioniq 5','Kona','Palisade','Santa Fe','Sonata','Tucson','Venue'],Infiniti:['Q50','QX50','QX60','QX80'],Jaguar:['E-PACE','F-PACE','F-TYPE','XE','XF'],Jeep:['Cherokee','Compass','Gladiator','Grand Cherokee','Renegade','Wrangler'],Kia:['Carnival','Forte','K5','Niro','Rio','Seltos','Sorento','Soul','Sportage','Telluride'],LandRover:['Defender','Discovery','Range Rover','Range Rover Evoque','Range Rover Sport'],Lexus:['ES','GX','IS','NX','RX','UX'],Lincoln:['Aviator','Corsair','MKC','Nautilus','Navigator'],Mazda:['CX-3','CX-30','CX-5','CX-50','CX-9','CX-90','Mazda3','Mazda6','MX-5'],MercedesBenz:['A-Class','C-Class','CLA','E-Class','GLA','GLB','GLC','GLE','GLS','Sprinter'],Mini:['Clubman','Cooper','Countryman'],Mitsubishi:['Eclipse Cross','Lancer','Mirage','Outlander','RVR'],Nissan:['Altima','Frontier','Kicks','Leaf','Maxima','Murano','Pathfinder','Rogue','Sentra','Versa'],Polestar:['2','3','4'],Porsche:['911','Cayenne','Macan','Panamera','Taycan'],Ram:['1500','2500','3500','ProMaster'],Subaru:['Ascent','BRZ','Crosstrek','Forester','Impreza','Legacy','Outback','WRX'],Tesla:['Cybertruck','Model 3','Model S','Model X','Model Y'],Toyota:['4Runner','Camry','Corolla','Corolla Cross','Highlander','Prius','RAV4','Sequoia','Sienna','Tacoma','Tundra','Venza'],Volkswagen:['Atlas','Golf','ID.4','Jetta','Passat','Taos','Tiguan'],Volvo:['S60','S90','V60','XC40','XC60','XC90']};
const names=Object.keys(catalog).map(k=>({key:k,label:k==='LandRover'?'Land Rover':k==='MercedesBenz'?'Mercedes-Benz':k}));
function init(root=document){
 root.querySelectorAll('[data-vehicle-picker]').forEach(group=>{
  if(group.dataset.vehicleReady)return;
  const year=group.querySelector('[data-vehicle-year]'),make=group.querySelector('[data-vehicle-make]'),model=group.querySelector('[data-vehicle-model]');
  if(!year||!make||!model)return;
  group.dataset.vehicleReady='1';
  const otherMake=group.querySelector('[data-vehicle-other-make]'),otherModel=group.querySelector('[data-vehicle-other-model]');
  const originalMakeName=make.name,originalModelName=model.name;
  const syncOther=(select,input,name)=>{
   if(!input)return;
   const active=select.value==='Other';
   input.hidden=!active;input.disabled=!active;
   input.required=active&&select.required;
   input.name=active?name:'';
   select.name=active?'':name;
  };
  const refreshModels=()=>{
   if(model.tagName!=='SELECT')return;
   const found=names.find(n=>n.label===make.value);
   const available=found?catalog[found.key]:[];
   for(const option of model.options){
    if(!option.value||option.value==='Other'){option.hidden=false;continue;}
    option.hidden=!!found&&!available.includes(option.value);
   }
   if(found&&!available.includes(model.value))model.value='';
  };
  const combined=group.querySelector('[data-vehicle-combined]');
  const syncCombined=()=>{
   if(combined)combined.value=[year.value,make.value==='Other'?otherMake?.value.trim():make.value,model.value==='Other'?otherModel?.value.trim():model.value].filter(Boolean).join(' ');
  };
  make.addEventListener('change',()=>{model.value='';syncOther(make,otherMake,originalMakeName);syncOther(model,otherModel,originalModelName);refreshModels();syncCombined();});
  model.addEventListener('change',()=>{syncOther(model,otherModel,originalModelName);syncCombined();});
  year.addEventListener('change',syncCombined);
  otherMake?.addEventListener('input',syncCombined);
  otherModel?.addEventListener('input',syncCombined);
  syncOther(make,otherMake,originalMakeName);
  syncOther(model,otherModel,originalModelName);
  refreshModels();syncCombined();
  // Replace the limited bundled fallback with the complete NHTSA make list.
  // If the network is unavailable, retain the existing options and manual-entry path.
  const message=document.createElement('p');message.className='small';message.setAttribute('role','status');message.setAttribute('aria-live','polite');
  group.append(message);
  let makeIds=new Map(),requestNumber=0;
  const option=(value,label)=>{const el=document.createElement('option');el.value=value;el.textContent=label;return el;};
  const get=async params=>{const response=await fetch('/api/vehicle-catalog?'+new URLSearchParams(params),{headers:{Accept:'application/json'}});if(!response.ok)throw Error('Catalog unavailable');return response.json();};
  const loadModels=async()=>{
   const ticket=++requestNumber;
   const id=makeIds.get(make.value),yearValue=year.value;
   if(!id||!yearValue)return;
   message.textContent='Loading models…';
   try{
    const data=await get({kind:'models',makeId:id,year:yearValue});
    if(ticket!==requestNumber)return;
    const items=data.items||[],previous=model.value;
    model.replaceChildren(option('','Choose model'),...items.map(x=>option(x,x)),option('Other','Other / not listed'));
    // Avoid wiping a model picked while the live suggestions were still loading.
    model.value=items.includes(previous)||previous==='Other'?previous:'';
    syncOther(model,otherModel,originalModelName);syncCombined();
    message.textContent=items.length?'':'Model not listed? Choose Other and type it.';
   }catch{
    if(ticket!==requestNumber)return;
    message.textContent='Live model list unavailable. You can choose Other and type your model.';
   }
  };
  make.addEventListener('change',loadModels);
  year.addEventListener('change',loadModels);
  if(make.tagName==='SELECT'){
   message.textContent='Loading full vehicle catalog…';
   get({kind:'makes'}).then(data=>{
    if(!Array.isArray(data.items)||!data.items.length)throw Error('Empty catalog');
    const selected=make.value;
    makeIds=new Map(data.items.map(x=>[x.name,x.id]));
    make.replaceChildren(option('','Choose make'),...data.items.map(x=>option(x.name,x.name)),option('Other','Other / not listed'));
    if([...make.options].some(x=>x.value===selected))make.value=selected;
    message.textContent='Full vehicle catalog loaded. If your vehicle is missing, choose Other.';
    loadModels();
   }).catch(()=>{message.textContent='Live catalog unavailable. Choose Other to enter an unlisted make or model.';});
  }
 });
}
// Reuse the exact public-booking fallback catalog in dynamically rendered
// admin forms. The same live /api/vehicle-catalog endpoint augments both.
window.fxVehiclePickerFallback=()=>({
 makes:names.map(item=>item.label),
 modelsFor:make=>{
  const match=names.find(item=>item.label===make);
  return match?[...catalog[match.key]]:[];
 }
});
window.initFxVehiclePickers=init;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init());else init();
})();
