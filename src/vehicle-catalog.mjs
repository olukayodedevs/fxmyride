// NHTSA vPIC catalog, cached server-side to protect the upstream API.
// Never block a customer from manually entering an unlisted vehicle.
const cache=new Map();
const TTL=24*60*60*1000;
async function vpic(endpoint){
 const hit=cache.get(endpoint);if(hit&&hit.until>Date.now())return hit.data;
 const url='https://vpic.nhtsa.dot.gov/api/vehicles/'+endpoint+'?format=json';
 const response=await fetch(url,{signal:AbortSignal.timeout(6500),headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('Vehicle catalog temporarily unavailable');
 const body=await response.json();
 if(!Array.isArray(body.Results))throw Error('Unexpected vehicle catalog response');
 const data=body.Results;cache.set(endpoint,{until:Date.now()+TTL,data});
 if(cache.size>3000)cache.delete(cache.keys().next().value);
 return data;
}
// Passenger vehicle brands commonly encountered in Canada and the US,
// including legacy makes. Excludes trailer, equipment and custom-body makers.
const passengerMakes=new Set(`
ACURA|ALFA ROMEO|AMC|AMERICAN MOTORS|ASTON MARTIN|AUDI|AUSTIN|BENTLEY|BMW|BUICK|CADILLAC|CHEVROLET|CHRYSLER|DAEWOO|DAIHATSU|DATSUN|DODGE|EAGLE|FIAT|FISKER|FORD|GENESIS|GEO|GMC|HONDA|HUMMER|HYUNDAI|INFINITI|ISUZU|JAGUAR|JEEP|KARMA|KIA|LADA|LAMBORGHINI|LAND ROVER|LEXUS|LINCOLN|LOTUS|LUCID|MASERATI|MAYBACH|MAZDA|MCLAREN|MERCEDES-BENZ|MERCURY|MINI|MITSUBISHI|NISSAN|OLDSMOBILE|OPEL|PEUGEOT|PLYMOUTH|POLESTAR|PONTIAC|PORSCHE|RAM|RENAULT|RIVIAN|ROLLS-ROYCE|SAAB|SATURN|SCION|SMART|SUBARU|SUZUKI|TESLA|TOYOTA|TRIUMPH|VINFAST|VOLKSWAGEN|VOLVO|YUGO|BYD|CUPRA|FERRARI|BUGATTI|CHERY|GREAT WALL|INEOS|MORGAN|PAGANI|PROTON|SEAT|SKODA|SSANGYONG|TATA|VAUXHALL|WILLYS|INTERNATIONAL|INTERNATIONAL HARVESTER|MG|RANGE ROVER|DS|RAM TRUCKS|SPRINTER|STERLING|PANOZ|SATURN CORPORATION|MOBILITY VENTURES`.trim().split('|'));
const normalizeMake=name=>String(name||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const normalizedMakes=new Set([...passengerMakes].map(normalizeMake));
export async function vehicleCatalog(query){
 const kind=query.get('kind')||'makes';
 if(kind==='makes'){
  const rows=await vpic('GetAllMakes');
  return {source:'NHTSA vPIC',items:[...new Map(rows.filter(x=>Number.isInteger(x.Make_ID)&&typeof x.Make_Name==='string'&&normalizedMakes.has(normalizeMake(x.Make_Name))).map(x=>[x.Make_ID,{id:x.Make_ID,name:x.Make_Name}])).values()].sort((a,b)=>a.name.localeCompare(b.name))};
 }
 if(kind==='models'){
  const id=Number(query.get('makeId')),year=Number(query.get('year'));
  if(!Number.isInteger(id)||id<1||id>1000000)throw Object.assign(Error('Select a valid make.'),{status:400});
  if(!Number.isInteger(year)||year<1950||year>new Date().getFullYear()+1)throw Object.assign(Error('Select a valid year.'),{status:400});
  // vPIC year-specific model lookup is only documented for years after 1995.
  const endpoint=year>1995?'GetModelsForMakeIdYear/makeId/'+id+'/modelyear/'+year:'GetModelsForMakeId/'+id;
  const rows=await vpic(endpoint);
  return {source:'NHTSA vPIC',items:[...new Set(rows.map(x=>x.Model_Name).filter(x=>typeof x==='string'&&x.trim()))].sort((a,b)=>a.localeCompare(b))};
 }
 throw Object.assign(Error('Unknown catalog request.'),{status:400});
}
