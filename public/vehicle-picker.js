// Shared progressive-enhancement vehicle picker. No network dependency.
// Users can always type an unlisted make or model.
(()=>{'use strict';
const catalog={
Acura:['ILX','Integra','MDX','RDX','TLX'],Audi:['A3','A4','A5','A6','Q3','Q5','Q7'],BMW:['2 Series','3 Series','4 Series','5 Series','X1','X3','X5'],Buick:['Encore','Enclave','Envista'],Cadillac:['CT4','CT5','Escalade','XT4','XT5'],Chevrolet:['Bolt','Colorado','Cruze','Equinox','Malibu','Silverado','Suburban','Tahoe','Trax'],Chrysler:['300','Pacifica','Voyager'],Dodge:['Challenger','Charger','Durango','Grand Caravan','Journey'],Fiat:['500','500X'],Ford:['Bronco','Edge','Escape','Explorer','F-150','F-250','Focus','Fusion','Maverick','Mustang','Ranger'],Genesis:['G70','G80','GV70','GV80'],GMC:['Acadia','Canyon','Sierra','Terrain','Yukon'],Honda:['Accord','Civic','CR-V','Fit','HR-V','Odyssey','Passport','Pilot','Ridgeline'],Hyundai:['Accent','Elantra','Ioniq 5','Kona','Palisade','Santa Fe','Sonata','Tucson','Venue'],Infiniti:['Q50','QX50','QX60','QX80'],Jaguar:['E-PACE','F-PACE','F-TYPE','XE','XF'],Jeep:['Cherokee','Compass','Gladiator','Grand Cherokee','Renegade','Wrangler'],Kia:['Carnival','Forte','K5','Niro','Rio','Seltos','Sorento','Soul','Sportage','Telluride'],LandRover:['Defender','Discovery','Range Rover','Range Rover Evoque','Range Rover Sport'],Lexus:['ES','GX','IS','NX','RX','UX'],Lincoln:['Aviator','Corsair','MKC','Nautilus','Navigator'],Mazda:['CX-3','CX-30','CX-5','CX-50','CX-9','CX-90','Mazda3','Mazda6','MX-5'],MercedesBenz:['A-Class','C-Class','CLA','E-Class','GLA','GLB','GLC','GLE','GLS','Sprinter'],Mini:['Clubman','Cooper','Countryman'],Mitsubishi:['Eclipse Cross','Lancer','Mirage','Outlander','RVR'],Nissan:['Altima','Frontier','Kicks','Leaf','Maxima','Murano','Pathfinder','Rogue','Sentra','Versa'],Polestar:['2','3','4'],Porsche:['911','Cayenne','Macan','Panamera','Taycan'],Ram:['1500','2500','3500','ProMaster'],Subaru:['Ascent','BRZ','Crosstrek','Forester','Impreza','Legacy','Outback','WRX'],Tesla:['Cybertruck','Model 3','Model S','Model X','Model Y'],Toyota:['4Runner','Camry','Corolla','Corolla Cross','Highlander','Prius','RAV4','Sequoia','Sienna','Tacoma','Tundra','Venza'],Volkswagen:['Atlas','Golf','ID.4','Jetta','Passat','Taos','Tiguan'],Volvo:['S60','S90','V60','XC40','XC60','XC90']};
const names=Object.keys(catalog).map(k=>({key:k,label:k==='LandRover'?'Land Rover':k==='MercedesBenz'?'Mercedes-Benz':k}));
function init(root=document){
 root.querySelectorAll('[data-vehicle-picker]').forEach(group=>{
 if(group.dataset.vehicleReady)return;group.dataset.vehicleReady='1';
 const year=group.querySelector('[data-vehicle-year]'),make=group.querySelector('[data-vehicle-make]'),model=group.querySelector('[data-vehicle-model]');
 if(!year||!make||!model)return;
 const key='fx-vehicle-'+Math.random().toString(36).slice(2);
 const makeList=document.createElement('datalist'),modelList=document.createElement('datalist');makeList.id=key+'-makes';modelList.id=key+'-models';
 names.forEach(n=>{const o=document.createElement('option');o.value=n.label;makeList.append(o);});
 group.append(makeList,modelList);make.setAttribute('list',makeList.id);model.setAttribute('list',modelList.id);
 if(year.tagName==='SELECT'&&year.options.length<=1){const current=new Date().getFullYear();for(let y=current+1;y>=1950;y--){const o=document.createElement('option');o.value=String(y);o.textContent=String(y);year.append(o);}year.value='';}
 const refresh=()=>{const found=names.find(n=>n.label.toLowerCase()===make.value.trim().toLowerCase());modelList.replaceChildren();if(found)for(const name of catalog[found.key]){const o=document.createElement('option');o.value=name;modelList.append(o);}};
 make.addEventListener('input',()=>{model.value='';refresh();});refresh();
 const combined=group.querySelector('[data-vehicle-combined]');
 if(combined){const sync=()=>{combined.value=[year.value,make.value.trim(),model.value.trim()].filter(Boolean).join(' ');};for(const el of [year,make,model])el.addEventListener('input',sync);sync();}
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>init());else init();
})();
