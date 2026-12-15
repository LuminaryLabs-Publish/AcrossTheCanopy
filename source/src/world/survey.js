import {grant} from './pack.js';
import {sites,onDeck} from './sites.js';
import {spawn} from './flight.js';

export const strata=[
 [166,'Sunlit crowns','Solar kite','The first heat mirrors were polished by porters. Their initials run along the silver rim.'],
 [135,'Upper canopy','Wind loom','A cloth map shows the private wind lanes before the houses fenced them.'],
 [104,'Inhabited branches','Cradle arch','Two hundred sling beds once hung here. A child scratched the names into the arch.'],
 [76,'Industrial trunks','Brake drum','A maker’s punch matches the mark on every toll bell. The foundry was a cooperative.'],
 [38,'Lower canopy','Rain cistern','A carved level records the year the cistern overflowed and flooded the oldest mill.'],
 [0,'Hollow Giants','Heart vault','The fire hollowed out this giant. Two younger trees grew into the breach and held the roof.'],
 [-39,'Fungal canopy','Spore garden','A porter grew these shelves from a torn sling. The oldest cap still bears the weave.'],
 [-83,'Deep forest','Fallen mast','The old cable snapped here. Its stranded crew planted the saplings growing along the mast.'],
 [-132,'Unknown depths','First bell','It reads “For anyone within earshot.” The first line belonged to everyone. Below it, another cable goes on.']
].map(([y,name,ruin,text],id)=>({id,y,name,ruin,text,x:-40,z:56}));
export const band=y=>strata.reduce((a,b)=>Math.abs(a.y-y)<Math.abs(b.y-y)?a:b);
export function landing(p){
 const b=band(p.y);
 const y=footing(p.x,p.z,p.y);
 if(y!==null&&Math.abs(y-p.y)<.14&&p.grounded)return b;
}
export function footing(x,z,y){
 const b=band(y);
 if(Math.hypot(x+40,z-56)<=8||Math.hypot(x+40,z-33)<=8||(Math.abs(x+40)<=2.1&&z>=33&&z<=56))return b.y;
 const u=-40-x,{length,width}=b.spur;
 if(u>=6&&u<=length+4&&Math.abs(z-station(b,u)[2])<=width)return station(b,u)[1];
 const end=station(b,length+4);
 if(Math.hypot(x-end[0],z-end[2])<=4.45)return end[1];
 return null;
}
export function validSurvey(s){
 const c=s.car;
 return (s.relays===undefined||Array.isArray(s.relays)&&s.relays.every(i=>s.records?.includes(i))&&new Set(s.relays).size===s.relays.length)
 &&(!c||(strata[c.to]||c.to===9)&&['x','y','z','t','duration'].every(k=>Number.isFinite(c[k]))&&c.duration>0&&c.t>=0&&c.t<=c.duration)
 &&(s.records===undefined||Array.isArray(s.records)&&s.records.every(i=>Number.isInteger(i)&&strata[i])&&new Set(s.records).size===s.records.length);
}
export function callCar(s,to){
 if(s.car)return 'Already travelling.';
 const b=landing(s.p);
 if(!b&&!onDeck(s.p,sites[0]))return 'Board at Stonewake or a survey stop.';
 if(!(strata[to]||to===9)||to===b?.id||(!b&&to===9))return 'Select another height.';
 const {x,y,z,respawn}=s.p;
 const dest=strata[to]||sites[0];
 s.car={x,y,z,to,t:0,duration:2+Math.abs(y-dest.y)/20+Math.abs(x-dest.x)/13+Math.abs(z-56)/12};
 s.p={...spawn(sites[0]),x,y,z,respawn,grounded:false};
 return 'Survey winch · '+dest.name;
}
const smooth=t=>Math.min(1,Math.max(0,t))**2*(3-2*Math.min(1,Math.max(0,t)));
export function wind(s,dt){
 const c=s.car,p=s.p,b=strata[c.to],y=b?.y??38;
 c.t=Math.min(c.duration,c.t+dt);
 const t=c.t/c.duration;
 // Move off the landing before changing height. Travel south of the
 // whole stack so neither the cage nor the trailing camera cuts a cap.
 const depart=smooth(t/.26),arrive=smooth((t-.74)/.26);
 const cross=smooth((t-.26)/.48);
 p.x=c.x+(-40-c.x)*depart+(!b?40*arrive:0);
 p.z=c.z+(68-c.z)*depart-(b?12:7)*arrive;
 p.y=c.y+(y-c.y)*cross+Math.sin(depart*Math.PI)*2+Math.sin(arrive*Math.PI)*2;
 if(c.t>=c.duration){
   delete s.car;
   if(!b)s.p=spawn(sites[0]);
   else Object.assign(p,{x:-40,y,z:56,grounded:true});
   return b?b.name+' · walk north to the beacon':'Stonewake';
 }
}
export function inspect(s){
 const b=landing(s.p);
 if(!b||Math.hypot(s.p.x+40,s.p.z-33)>3.5)return 'Follow the lit walk to the brass beacon.';
 if(s.records.includes(b.id))return b.text;
 s.records.push(b.id);
 const full=s.records.length===9;
 grant(s.pack,{xp:full?160:40,coins:full?50:5});
 return b.text+(full?' · All nine lit! +50 coins, +160 XP':' · +5 coins, +40 XP');
}

// Each branch reaches an outlying work site. The same stations drive
// traversal, geometry, the field journal and the receiving industry's feed.
const spurs=[
 ['Heliograph',4,'The public mirrors now carry a shift signal.',27,8,-6,1.6],
 ['Sail racks',1,'Weavers can dry cloth above the rain.',32,-5,9,1.3],
 ['Sling refuge',0,'The refuge reopens for the night crew.',23,3,3,2.4],
 ['Bypass wheel',2,'The porters restart their old mill.',35,-7,-7,1.6],
 ['Catch basin',3,'The vent crew diverts rain to the evaporators.',29,-4,4,2],
 ['Graft nursery',0,'Sound timber can grow around the scar.',30,6,-8,1.7],
 ['Spore pens',1,'The looms have a new source of fibre.',27,4,6,2],
 ['Cable salvage',2,'The mill reclaims the old sheaves.',31,-9,-4,1.2],
 ['Listening post',3,'A warning reaches Ventworks before the next surge.',37,6,10,1.5],
];
for(const b of strata){
 const [name,mill,effect,length,rise,turn,width]=spurs[b.id];
 b.spur={name,mill,effect,length,rise,turn,width};
}
export function station(b,u){
 const {length,rise,turn}=b.spur;
 const k=Math.min(1,Math.max(0,(u-8)/(length-4)));
 return [-40-u,b.y+rise*k,56+turn*Math.sin(Math.PI*k)];
}
export function relay(s){
 const b=band(s.p.y),{length,name,effect,mill}=b.spur;
 if(!s.p.grounded||!s.records.includes(b.id)||s.relays.includes(b.id))return;
 const [x,y,z]=station(b,length+4);
 if(Math.hypot(s.p.x-x,s.p.y-y,s.p.z-z)>3.6)return;
 s.relays.push(b.id);
 const works=s.society.mills[mill];
 works.bond=Math.min(3,works.bond+1);
 works.feed=Math.min(12,works.feed+2);
 grant(s.pack,{xp:60,coins:10});
 return name+' · '+effect+' +60 XP · +10 coins';
}
