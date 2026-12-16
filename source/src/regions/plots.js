import { hash, wardAt, planTown } from './civilization.js';

// Each family shares a construction vocabulary. The address of a service,
// resident or task is independent of which meshes are currently loaded.
const uses = [
  'Wind inn|Courier hostel|Guesthouse|Teahouse|Wayhouse|Canal lodge|Pilgrim house|Supper club|Caravanserai|Boarding house|Bath inn|Dining room|Night kitchen|Tavern|Sleep loft|Terrace café|Storm lodge|Music inn|Tea garden|Travelers’ hall',
  'Seed merchant|Clothier|Lens shop|Rope counter|Produce stall|Clock shop|Map shop|Lamp shop|Boot shop|Wing dealer|Grocer|Tool merchant|Bookseller|Salt shop|Flower stall|Gear trader|Tea stall|Spice shop|Iron merchant|Toy shop',
  'Auction room|Fish market|Grain exchange|Trading office|Open bazaar|Appraisal hall|Fabric mart|Night market|Food hall|Traders’ guild|Barter house|Produce arcade|Lumber exchange|Ticket office|Brokerage|Cargo auction|Weigh house|Tea auction|Salvage market|Import hall',
  'Bakery|Brewery|Preserving kitchen|Smoker|Grinding mill|Vinegar works|Malt house|Spice mill|Drying loft|Dairy|Ice room|Pickling shed|Juice press|Tea kiln|Soup kitchen|Noodle house|Honey press|Flour mill|Cider press|Jam house',
  'Saw pit|Joinery|Timber yard|Bow lathe|Cartwright|Cooperage|Carving shop|Bentwood shed|Panel shop|Roof truss yard|Rafter works|Veneer shop|Crate shop|Pulp mill|Shingle shed|Furniture shop|Frame yard|Boat shed|Kiln|Resin press',
  'Forge|Brass foundry|Ironworks|Rivet shop|Ore wash|Casting hall|Copper mill|Wire works|Sheet press|Steel yard|Chain shop|Tin shop|Enameling kiln|Scrap furnace|Metal assay|Rolling mill|Pattern shop|Plate works|Brass polishers|Alloy works',
  'Gearworks|Windwright|Ratchet mill|Hinge maker|Bearing shop|Clockmaker|Pump shop|Wheel house|Belt works|Spring maker|Lift engineers|Relay workshop|Bell casting|Dynamo repair|Balance shop|Turbine works|Valve maker|Winch shop|Instrument shop|Machine hall',
  'Loom hall|Dye house|Weaving shed|Sail loft|Cordage yard|Tannery|Lace maker|Tailor|Net works|Canvas shop|Carpet mill|Rope walk|Felt works|Patch loft|Paper mill|Silk spinner|Wash house|Ribbon house|Upholsterer|Harness maker',
  'Cottage|Townhouse|Courtyard house|Apartment|Dormitory|Family lodge|Caravan home|Garden home|Attic flat|Tenant hall|Row house|Bridge apartment|Houseboat|Pension|Cooperative|Widows’ house|Nursery home|Crown villa|Workhouse|Retirement home',
  'Freight depot|Grain silo|Timber store|Warehouses|Ice cellar|Supply cache|Tool store|Seed bank|Food vault|Packing house|Oil tank|Weigh station|Parcel store|Cold store|Water vault|Spore bank|Hoist store|Cargo hold|Cloth store|Resin tank',
  'Greenhouse|Orchard|Terrace farm|Compost yard|Plant nursery|Mist garden|Root farm|Herb garden|Bean trellis|Tea garden hall|Pollen house|Seed dryer|Apiary|Irrigation shed|Fruit store|Mulch pit|Vine arbor|Grain terrace|Tree nursery|Fernery',
  'Spore nursery|Mycelium beds|Cap farm|Glow orchard|Fungal brewery|Fungus dryer|Hypha mill|Lichen garden|Moss beds|Culture lab|Rot cellar|Mushroom vault|Mold house|Spore archive|Fungal mill|Bluecap kitchen|Hypha nursery|Cap kiln|Spore press|Cold garden',
  'Turbine tower|Windmill|Battery house|Cable drive|Generator|Flywheel hall|Power yard|Solar collector|Wind catcher|Pressure house|Accumulator|Steam house|Wind sluice|Bellows|Power relay|Heat exchanger|Distribution hall|Generator shed|Engine room|Water wheel',
  'Cistern|Pump station|Drain works|Rain collector|Filtration hall|Fountain|Bathhouse|Water tower|Well head|Cloud net|Reservoir|Valve hall|Aqueduct gate|Dew harvester|Cooling pond|Boiler room|Laundry|Fog trap|Public wash|Condensing tower',
  'Cable station|Cart depot|Freight lift|Passenger lift|Rail stop|Routing office|Bridge gate|Trolley barn|Rope ferry|Carriage house|Roadhouse|Dispatch yard|Transit hub|Transit shelter|Transfer house|Porters’ lodge|Crane tower|Sling terminal|Parcel exchange|Loading bay',
  'Glider shed|Public hangar|Flight terminal|Flight school|Wind tunnel|Sail repair|Wing foundry|Hinge works|Launch works|Landing refuge|Launch tower|Weather station|Chart room|Cargo hangar|Courier office|Rescue hangar|Glider rental|Race pavilion|Prototype lab|Expedition hangar',
  'Bell tower|Semaphore|Signal house|Post office|Beacon|Runner station|Mirror tower|Courier guild|Radio loft|Listening post|Message depot|Flag tower|Code room|Drum post|Lantern tower|Horn loft|Signal relay|Signal archive|Route office|Mail exchange',
  'Clinic|Infirmary|Apothecary|Herbalist|Surgery|Recovery home|Optician|Birthing hall|Dispensary|Quarantine lodge|Medical school|Rescue clinic|Field hospital|Bandage mill|Emergency ward|Rest home|Dental clinic|Medicinal garden|Sanatorium|Care house',
  'Library|School|Academy|Nursery school|Trade school|Lyceum|Reading room|Lecture hall|Apprentice hall|Archive|Drawing school|Survey school|Guild school|Scriptorium|Botany school|Engineering college|Choir school|Pilots’ academy|Study house|Public college',
  'Observatory|Survey hall|Map archive|Optics lab|Wind lab|Skywell study|Bird observatory|Fungal lab|Research station|Arboretum|Seed library|Testing hall|Weather bureau|Instrument lab|Field station|Natural history hall|Astronomy tower|Telescope hall|Research library|Specimen store',
  'Council hall|Registry|Court|Town hall|Port authority|Embassy|Measuring office|Land office|Records hall|Public bank|Customs house|Stewards’ hall|Revenue office|Census hall|Assembly room|Petitions house|Mint|Permit office|Labor hall|Treasury',
  'Monastery|Shrine|Sanctuary|Prayer room|Temple|Candle hall|Pilgrim refuge|Belfry|Quiet house|Ritual garden|Memorial hall|Cloister|Offering house|Meditation room|Meeting house|Procession gate|Ancestor shrine|Lantern chapel|Chant hall|Solstice tower',
  'Theater|Opera house|Music hall|Dance terrace|Puppet theater|Gallery|Arena|Public stage|Garden theater|Festival hall|Games room|Story house|Concert shell|Recital room|Sports hall|Lantern stage|Rehearsal room|Choir hall|Race stand|Feast hall',
  'Rescue station|Fire watch|Road depot|Cable repair|Scaffold yard|Street keeper|Ranger station|Public kitchen|Waste yard|Public shelter|Toll house|Weather refuge|Vent house|Safety office|Bridge works|Lantern keeper|Lookout|Repair depot|Public gardens|Maintenance shed',
  'Museum|Preserved mill|Ancient home|Ruin gallery|Founder hall|Old station|Fallen gate|Historic archive|Sunken chapel|Stone marker|Heritage yard|Time vault|Legacy foundry|Old anchor|Ancestral hall|Memorial bell|Former guild|Signal museum|Lost library|Archaeology lodge',
].map(row=>row.split('|'));

export const catalogue=uses.flat();
const streetCache=new WeakMap();
const streets = [
  [0,-1],[1,0],[-1,0],[0,1],
];
const floors = [2,2,2,1,2,2,2,2,3,2,2,1,3,2,2,2,4,2,3,3,3,3,2,2,2];
// Stable plot allocations carry the specialty between floors of the same
// district. Interleave common housing with the district's preferred use.
const specialties=[8,15,8,18,10,20,9,22,12,16,14,13,11,24];
const assignments=new WeakMap();
function zoned(town,cfg){
  if(assignments.has(town))return assignments.get(town);
  const schedule=[];
  for(let n=0;n<town.buildings;n++){
    const role=purpose(town,n);
    schedule.push(role);
  }
  // Rotating an existing block of uses retains every specialty in the book.
  const occupied=schedule.filter(t=>t>=60);
  const order=Array.from({length:town.blocks},(_,i)=>i);
  const result=schedule.slice();
  const districtFor=new Map(planTown(cfg,town).list.map(w=>[w.index,w.district]));
  const familyOf=t=>Math.floor((160+((t-60)*37)%340)/20);
  for(const block of order){
    const preferred=specialties[districtFor.get(block)];
    for(let i=0;i<16;i++){
      const n=block*16+i;
      if(result[n]<60)continue;
      const first=occupied.findIndex(t=>familyOf(t)===preferred);
      result[n]=occupied.splice(first>=0&&i%2===0?first:0,1)[0];
    }
  }
  assignments.set(town,result);
  return result;
}
function purpose(town,n) {
  // In the starting port every group of sixty lots has six traders, five
  // working yards and forty-nine other premises. Rotate the specialty roster.
  if (town.capital) {
    const m=n%60, q=Math.floor(n/60);
    if(m%10===0) return (q*6+m/10)%30;
    if(m%12===1) return 30+(q*5+(m-1)/12)%30;
    return 60+(q*49 + m - Math.ceil(m/10) - Math.ceil((m-1)/12))%120;
  }
  return (n + town.seed%town.types)%town.types;
}
export function lots(site) {
  const ward=wardAt(site);
  if(!ward)return [];
  if(streetCache.has(site))return streetCache.get(site);
  const {town,index,offset,count,district}=ward;
  const plots=[];
  for(let i=0;i<count;i++){
    const n=offset+i, seed=hash(town.seed,n), type=town.capital?zoned(town,site.config)[n]:purpose(town,n);
    const spec=town.capital ? type<30 ? 20+type : type<60 ? 80+(type-30)*2 :
      160+((type-60)*37)%340 : (town.culture.craft*20+type*137)%500;
    const family=Math.floor(spec/20);
    const shop=town.capital?type<30:family===1||family===2||type===0;
    const workshop=town.capital?type>=30&&type<60:!shop&&((family>=3&&family<=7)||type===1);
    const direction=town.capital?0:[0,1,0,2,0][town.culture.shape];
    const arm=((i<8?0:i<12?1:2)+direction)%3;
    const [u,v]=streets[arm], side=i%2?1:-1;
    const at=16.5+6*(Math.floor(i/2)%4), away=side*6.95;
    const storeys=floors[family]+(seed%3===0?1:0)+(town.rank>=6?1:0);
    const enter=shop||workshop||n%3===0;
    plots.push({id:town.id+'/lot/'+n,n,seed,family,label:catalogue[spec],spec,shop,workshop,enter,
      u,v,side,arm,at,away,x:u*at-v*away,z:v*at+u*away,storeys,h:storeys*3.35,
      heritage:town.culture.age,era:((seed>>>8)+town.culture.age)%4, wealth:(seed>>>18)%5, technology:1+(seed>>>23)%5,district});
  }
  streetCache.set(site,plots);
  return plots;
}

export function blockFloor(site,x,z,ceiling) {
  let h=-Infinity;
  for(const l of lots(site)){
    const u=x*l.u+z*l.v, v=(z*l.u-x*l.v)*l.side;
    if(u<12.5||u>l.at+3.35||Math.abs(v)>10.6)continue;
    if(ceiling>=0)h=Math.max(h,0);
    if(l.side===-1 && l.at===16.5 && (l.district+l.arm)%3===1 &&
      Math.abs(u-l.at)<=1 && Math.abs(v)<=4 && ceiling>=5.95)h=Math.max(h,5.95);
    if(Math.abs(u-l.at)<3 && v>3.9 && v<10){
      const pitched=l.era!==0 && !l.workshop && ![9,10,11,12,16,19,21].includes(l.family);
      const roof=l.h+(pitched?(1.28+.33*l.era)*(1-Math.abs(u-l.at)/3):0);
      if(ceiling>=roof)h=Math.max(h,roof);
    }
  }
  return h;
}

// Same lintel, doorway, floor and walkable flat roof dimensions as the mesh.
export function quay(site,dx,dz){
  const arm=Math.abs(dx)>Math.abs(dz)?(dx>0?1:2):(dz>0?3:0);
  const row=lots(site).findLast(l=>l.arm===arm);
  return row?row.at+3.15:13.8;
}
const wallCache=new WeakMap();
export function barriers(site,y){
  if(y<-.6||y>21)return [];
  // Reuse collision segments across steps, distinguishing lintels and roofs.
  const level=y<2.35?-1:Math.floor((y+.03)/3.35);
  let cached=wallCache.get(site);
  if(!cached)wallCache.set(site,cached=new Map());
  if(cached.has(level))return cached.get(level);
  const walls=[];
  for(const l of lots(site)){
    if(y<-.6 || y>=l.h-.03)continue;
    const point=(along,across)=>[l.x+l.u*along-l.v*across*l.side,l.z+l.v*along+l.u*across*l.side];
    const edge=(a,b,c,d)=>walls.push([point(a,b),point(c,d),l.h]);
    edge(-3,-3,-3,3);edge(3,-3,3,3);edge(-3,3,3,3);
    const gap=l.enter&&y<2.35?1:0;
    edge(-3,-3,-gap,-3);edge(gap,-3,3,-3);
  }
  cached.set(level,walls);
  return walls;
}
export function propertyAt(site,p) {
  if(!p.grounded||Math.abs(p.y-site.y)>.5)return;
  return lots(site).find(l=>{
    const x=p.x-site.x-l.x,z=p.z-site.z-l.z;
    return Math.abs(x*l.u+z*l.v)<2.95 && (z*l.u-x*l.v)*l.side>=-4.8 && (z*l.u-x*l.v)*l.side<3;
  });
}
