import spec from '../../data/expedition.json' with {type:'json'};
import {Joinery,brass,ink,ember,jade,oak,hemp,glow} from '../regions/village-mesh.js';
import {inhabited} from '../regions/civilization.js';
import {vent,convection} from './thermals.js';

export const freshField=(opening=false)=>({version:1,escape:opening?'warning':'landed',depleted:{},condition:100,notes:{},gathered:0});
const table=o=>o&&typeof o==='object'&&!Array.isArray(o);
export function validField(f,day){
  return table(f)&&f.version===1&&['warning','flying','landed'].includes(f.escape)&&
    Number.isSafeInteger(f.condition)&&f.condition>=0&&f.condition<=100&&Number.isSafeInteger(f.gathered)&&f.gathered>=0&&
    table(f.notes)&&Object.entries(f.notes).every(([k,v])=>Object.hasOwn(spec.notes,k)&&v===true)&&
    table(f.depleted)&&Object.entries(f.depleted).every(([id,n])=>
      /^-?\d+:-?\d+:-?\d+\/(deck|tree)\/[A-Za-z0-9_-]{1,96}\/(resin|timber|cord|brass)$/.test(id)&&Number.isSafeInteger(n)&&n>=1&&n<=day);
}

// Resources bind to the tree skeleton. Draw cells can come and go without changing ownership.
export function resources(site,stand){
  const nodes=[];
  function put(kind,i,item,x,y,z){
    nodes.push({id:[site.id,kind,i,item].join('/'),item,x:x+site.x,y:y+site.y,z:z+site.z});
  }
  if(site.empty)return nodes;
  if(inhabited(site)){
    put('deck',0,'resin',-1.8,0,4.1);
    put('deck',1,'cord',3,0,2);
    put('deck',2,'timber',-5,0,-3);
    put('deck',3,'brass',4,0,-6);
  }
  for(const [i,tree] of stand.trees.entries()){
    const b=tree.branches.find(a=>{
      if(a.path.length<3||a.role==='root')return false;
      const [p,q]=a.path;
      return Math.abs(p[1]-q[1])<Math.hypot(p[0]-q[0],p[2]-q[2])*1.2;
    });
    if(!b)continue;
    const [x,y,z,r]=b.path[1];
    const stable=tree.id.replace(site.id+'/','').replace(/[^A-Za-z0-9_-]/g,'_')||String(i);
    put('tree',stable,['resin','timber','cord'][(tree.seed>>>0)%3],x,y+r,z);
    const [u,v,w,d]=b.path.at(-2);
    put('tree',stable,'brass',u,v+d,w);
  }
  return nodes;
}
const cache=new WeakMap();
export function prepareResources(site,stand){
  if(!cache.has(stand))cache.set(stand,resources(site,stand));
  return cache.get(stand);
}
export function available(s){
  const f=s.chronicle?.field,site=s.site;
  if(!f||s.fall||s.ride||site.empty||Math.abs(s.p.y-site.y)>180)return [];
  const stand=s.terrain.terrain(site,s.book.day).stand;
  return prepareResources(site,stand).filter(n=>!f.depleted[n.id]||s.book.day-f.depleted[n.id]>=spec.materials[n.item].days);
}
export function reachable(s){
  if(!s.p.grounded)return;
  const p=s.p;
  let best,d=2.65;
  for(const n of available(s)){
    const dist=Math.hypot(n.x-p.x,n.y-p.y,n.z-p.z);
    if(dist<d){best=n;d=dist;}
  }
  return best;
}
export function fieldAction(s,action,docked){
  const f=s.chronicle.field,bag=s.book.civic.bag;
  if(!f||s.fall)return;
  if(action==='gather'){
    const n=reachable(s);
    if(!n)return 'Stand beside a glowing bundle or tap.';
    for(const [id,day] of Object.entries(f.depleted)){
      if(s.book.day-day>=spec.materials[id.split('/').at(-1)].days)delete f.depleted[id];
    }
    f.depleted[n.id]=s.book.day;
    f.gathered++;
    bag[n.item]++;
    if(n.item==='resin')f.notes.tap=true;
    return spec.materials[n.item].label+' +1 · '+spec.materials[n.item].use;
  }
  if(action==='mend'){
    if(!docked||f.condition===100)return 'Mend a damaged sail at a landing.';
    const cost=Object.entries(spec.conditions.repair);
    if(cost.some(([k,n])=>bag[k]<n))return 'Bring one resin and one cloth.';
    for(const [k,n] of cost)bag[k]-=n;
    f.condition=100;
    return 'Cloth stretched. Seams sealed.';
  }
}
export function observe(s,landed){
  const f=s.chronicle?.field;
  if(!f||s.fall)return;
  const {x,y,z}=s.p;
  if(s.p.gliding&&convection(vent(s.site),x,y,z,s.book.clock)>1.5)f.notes.lift=true;
  if(s.site.j<=-2)f.notes.deep=true;
  if(landed){
    f.notes.landing=true;
    if(s.p.impact>spec.conditions.impact)f.condition=Math.max(0,f.condition-Math.ceil(s.p.impact));
  }
}
export function fieldGeometry(s,origin){
  const m=new Joinery(340);
  for(const n of available(s)){
    if(Math.hypot(s.p.x-n.x,s.p.y-n.y,s.p.z-n.z)>55)continue;
    const x=n.x-origin[0],y=n.y-origin[1],z=n.z-origin[2];
    if(n.item==='resin'){
      m.post(x,z,y,y+.85,.23,ink);
      m.post(x,z,y+.54,y+.8,.26,brass);
      m.post(x,z,y+.8,y+.9,.18,ember);
    }else if(n.item==='timber'){
      for(let i=0;i<3;i++)m.rod([x-.65,y+.15+i*.22,z],[x+.65,y+.15+i*.22,z],.14,oak,7,.14,true);
      m.box(x,y+.39,z,.14,.73,.38,hemp);
    }else if(n.item==='cord'){
      for(let i=0;i<7;i++)m.rod([x,y,z],[x+.38*Math.sin(i),y+.85,z+.38*Math.cos(i)],.06,jade,5);
      m.post(x,z,y+.22,y+.36,.21,hemp);
    }else{
      m.box(x,y+.25,z,.76,.5,.49,ink);
      for(const dx of [-.22,.22])m.box(x+dx,y+.33,z,.09,.59,.55,brass);
    }
    const h=y+1.18+.09*Math.sin(s.elapsed*3+x);
    m.tri([x-.09,h+.12,z],[x+.09,h+.12,z],[x,h,z],glow);
    m.tri([x,h+.12,z-.09],[x,h+.12,z+.09],[x,h,z],glow);
  }
  return m.finish();
}
