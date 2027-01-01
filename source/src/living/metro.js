import {hash} from '../regions/spatial-noise.js';
import {axis} from './rimwatch.js';

export const cityPorts={CityLayout:['Skywell'],Industry:['CityLayout'],Transit:['CityLayout','Industry']};
function count(x,a,b){return Number.isInteger(x)&&x>=a&&x<=b}
export const cityChecks={
  CityLayout(c){
    if(!count(c?.layers,50,100)||!count(c.terraces,2,5)||!count(c.frontage,4,10)||
      c.capital!=='Rimwatch'||!count(c.offset,60,150))throw Error('Invalid CityLayout');
  },
  Industry(c){
    if(!count(c?.stacks,2,6)||!count(c.heat,1,12)||!Array.isArray(c?.trades)||c.trades.length!==4||
      new Set(c.trades).size!==4||c.trades.some(x=>typeof x!=='string'||!x.trim()))throw Error('Invalid Industry');
  },
  Transit(c){
    if(!count(c?.spanEvery,1,6)||!count(c.liftSeconds,8,90)||!count(c.tramSeconds,10,100)||
      !count(c.sag,10,45))throw Error('Invalid Transit');
  }
};
export const cityFactories={
  CityLayout({Skywell:{well:w,history}},c){
    cityChecks.CityLayout(c);
    if(w.name!==c.capital||w.sections!==c.layers||w.stems!==24)throw Error('Uncharted capital');
    // Only Rimwatch is domesticated. Keep unvisited terraces as an address range.
    const stems=Array.from({length:w.stems},(_,n)=>n).filter(n=>n%12!==6);
    return {...c,seed:w.seed,history:history.hash,id:w.id,stems,
      addresses:c.layers*stems.length*c.terraces,buildings:c.layers*stems.length*c.terraces*c.frontage};
  },
  Industry({CityLayout:l},c){
    cityChecks.Industry(c);
    const works=l.stems.map(n=>({n,trade:c.trades[sector(n)],supply:c.trades[(sector(n)+3)%4]}));
    return {...c,seed:l.seed,works};
  },
  Transit({CityLayout:l,Industry:i},c){
    cityChecks.Transit(c);
    if(i.seed!==l.seed)throw Error('Unrelated industry');
    // Both shores have connected lift terminals. A freight route closes
    // each supply chain, including the cross-well steel delivery.
    const freight=i.works.map(d=>({from:i.works.find(s=>s.trade===d.supply).n,to:d.n,load:d.supply}));
    return {...l,industry:i,...c,freight};
  }
};
const sector=n=>Math.floor((n+2)/6)%4;
const {PI,sin,cos,abs,hypot}=Math;
export const move=(p,t,d,h=0,side=0)=>[p[0]-sin(t)*d+cos(t)*side,p[1]+h,p[2]-cos(t)*d-sin(t)*side];
export const lerp=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];

// Normalized addresses are shared by physics, render LODs, simulation and the title.
// The two radial escape channels and unobstructed central descent stay open.
export function district(w,c,j){
  if(w.seed!==c.seed||c.id!==w.id||!count(j,0,c.layers-1))throw Error('Wrong city section');
  const decks=[],spans=[],lifts=[],byHost=new Map();
  const top=w.top+c.offset-j*w.height;
  for(const n of c.stems){
    const t=2*PI*n/w.stems;
    const random=k=>hash(w.seed,n,j,k+812);
    const host=[];
    const rise=n===0?0:44*sin(n*2.18)+23*cos(n*5.21);
    for(let k=0;k<c.terraces;k++){
      const y=top+rise-w.height*(k+.11+.38*random(1+k))/c.terraces;
      const pin=axis(w,n,y);
      const scale=Math.min(1.1,hypot(pin[0]-w.x,pin[2]-w.z)/510,
        (abs(pin[2]-w.z)-45)/(240*abs(cos(t))+86*abs(sin(t))));
      // Extend each lower terrace further out. Even the narrowest wells
      // leave room between the decks and the two through passages.
      const width=scale*(99+random(16+k)*23),depth=scale*(41+random(26+k)*21);
      const reach=(n===0&&j===0?44:78+24*k+random(36+k)*56)*scale;
      const at=move(pin,t,reach);
      const id='rimwatch/'+j+'/'+n+'/'+k;
      const mill=(k===0&&(n===16||n===4))||(k===2&&n===8);
      const d={id,n,j,k,t,pin,at,width,depth,scale,mill,trade:c.industry.trades[sector(n)],
        variant:random(10+k),ignition:j<2?19+Math.min(n,24-n)*2.4+k*3.4+j*23+3*random(44+k):null};
      decks.push(d);host.push(d);
    }
    byHost.set(n,host);
    const next=w.top+c.offset-(j+1)*w.height+rise-w.height*(.11+.38*hash(w.seed,n,j+1,813))/c.terraces;
    const lower=j+1<w.sections?axis(w,n,next):host.at(-1).pin;
    lifts.push({a:host[0].pin,b:lower,n});
  }
  for(const [n,h] of byHost){
    const other=byHost.get((n+1)%w.stems);
    if(other){
      const k=(j+n)%c.terraces;
      spans.push({a:h[k].at,b:other[k].at,hosts:[h[k].id,other[k].id],main:false});
    }
  }
  if(j%c.spanEvery===0){
    // Offset the rail viaduct from both the opening jump and the axial vent.
    const n=j%2?4:8,k=j?1:Math.min(2,c.terraces-1);
    const a=byHost.get(24-n)[k],b=byHost.get(n)[k];
    spans.push({a:a.at,b:b.at,main:true,hosts:[a.id,b.id]});
  }
  return {decks,spans,lifts};
}

export function houses(c,d){
  const {at,t,depth,width,variant,scale}=d;
  const step=width/c.frontage;
  return Array.from({length:c.frontage},(_,i)=>{
    const offset=(i+.5-c.frontage/2)*step;
    const v=(variant*11+i*.618033)%1;
    const h=(10+Math.floor(v*7)*5+(i%3?0:12)+10*sin(42*variant))*scale;
    const p=move(at,t,(i%2?-.17:.085)*depth-Math.abs(offset)*.12,0,offset);
    return {id:d.id+'/'+i,p,t:t+offset*.002,w:step*(.74+v*.22),h,l:depth*(i%2?.44:.58),v};
  });
}

// Small, lazy section cache for contact and wind. The GPU stream can
// evict meshes without taking a walking surface away from the pilot.
const cache=new WeakMap();
export function occupied(w,c,j){
  let rows=cache.get(c);
  if(!rows)cache.set(c,rows=new Map());
  if(!rows.has(j)){
    if(rows.size>=6)rows.delete(rows.keys().next().value);
    const row=district(w,c,j);
    for(const d of row.decks)d.homes=houses(c,d);
    for(const span of row.spans){
      const ticks=span.hosts.map(id=>row.decks.find(d=>d.id===id).ignition).filter(t=>t!==null);
      span.ignition=ticks.length?Math.min(...ticks):null;
    }
    rows.set(j,row);
  }
  return rows.get(j);
}

export function cityFloor(rim,x,z,y,time){
  const w=rim.well,c=rim.wind?.city;
  if(!c||y>w.top+c.offset+180||y<w.bottom||Math.abs(z-w.z)<40||
    Math.hypot(x-w.x,z-w.z)>w.maxReach)return -Infinity;
  const j=Math.floor((w.top+c.offset-y)/w.height);
  let result=-Infinity;
  for(let k=Math.max(0,j-1);k<=Math.min(c.layers-1,j+1);k++){
    const row=occupied(w,c,k);
    for(const d of row.decks){
      const [u,v,r]=d.at;
      if((d.ignition!==null&&time>=d.ignition)||y<v||y-v>140||
        Math.abs(x-u)>85||Math.abs(z-r)>85)continue;
      const dx=x-u,dz=z-r;
      if(Math.abs(dx*cos(d.t)-dz*sin(d.t))>d.width/2||
        Math.abs(dx*sin(d.t)+dz*cos(d.t))>d.depth/2)continue;
      result=Math.max(result,v);
      for(const h of d.homes){
        const a=x-h.p[0],b=z-h.p[2];
        const across=Math.abs(a*cos(h.t)-b*sin(h.t));
        if(across>h.w/2||Math.abs(a*sin(h.t)+b*cos(h.t))>h.l/2)continue;
        const peak=v+h.h+((6+6*h.v)*(1-across*2/(h.w+3*d.scale))-.4)*d.scale;
        if(y>=peak)result=Math.max(result,peak);
      }
    }
    for(const {a,b,ignition,main} of row.spans){
      if(ignition!==null&&time>=ignition)continue;
      const dx=b[0]-a[0],dz=b[2]-a[2];
      const u=((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz);
      if(u<0||u>1)continue;
      const h=a[1]+u*(b[1]-a[1]);
      if(y>=h&&y-h<140&&Math.hypot(x-a[0]-dx*u,z-a[2]-dz*u)<(main?6.7:2.3))result=Math.max(result,h);
    }
  }
  return result;
}

export function cityWind(w,c,x,y,z,seconds=0){
  const j=Math.floor((w.top+c.offset-y)/w.height);
  let shelter=0,heat=0;
  for(let k=Math.max(j,0);k<=Math.min(c.layers-1,j+1);k++){
    for(const d of occupied(w,c,k).decks){
      const [u,v,r]=d.at;
      if(Math.abs(u-x)>120||Math.abs(r-z)>120)continue;
      const dy=y-v,radial=Math.hypot(x-u,z-r);
      if(d.ignition!==null&&seconds>=d.ignition){
        if(seconds<d.ignition+8&&dy>=0&&dy<200)
          heat+=Math.max(0,1-radial/105)*(1-dy/200)*6;
        continue;
      }
      shelter=Math.max(shelter,1-Math.abs(dy-23)/80-radial/(.82*d.width));
      if(d.mill&&dy>70&&dy<230)heat+=Math.max(0,1-radial/95)*(1-Math.abs(dy-150)/80)*c.industry.heat;
    }
  }
  return {shelter,heat};
}

export function alarm(w,c){
  // The opening front propagates down the two connected upper tiers.
  // Fire time is already persisted in the player's passage record.
  const fronts=[];
  for(let j=0;j<2;j++)for(const d of occupied(w,c,j).decks)
    fronts.push({id:d.id,evacuate:d.ignition-10,loss:d.ignition,route:d.n});
  return fronts;
}
export function civicState(rim,seconds){
  const lost=new Set(),departing=[];
  for(const f of rim.fire.fronts??[]){
    if(seconds>=f.loss)lost.add(f.route);
    else if(seconds>=f.evacuate)departing.push(f.id);
  }
  return {departing,closed:lost.size,openFreight:rim.wind.city?.freight.filter(r=>!lost.has(r.from)&&!lost.has(r.to)).length??0};
}
