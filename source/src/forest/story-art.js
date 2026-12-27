import {decks,eye} from '../game/canopy.js';
import {Joinery,oak,cedar,ink,brass,hemp,iron,tint} from '../regions/village-mesh.js';
import {actor} from '../world/actors.js';
import {flyer,placeFlyer} from '../world/courier.js';

// Render replacements use the original deck extents and the same eye-height
// convention as the story. Collision, ray picking and route IDs stay in game.
const colors=[oak,cedar,tint(0xa36941,7),tint(0x995c3d,7),tint(0xc18453,7)];
export function deckArt([id,[cx,y,cz],width,depth,height]){
  const m=new Joinery(2200), top=y-eye;
  const count=Math.ceil(depth/.39), pitch=depth/count;
  const left=cx-width/2,right=cx+width/2;
  m.box(cx,top-height/2-.07,cz,width,height-.14,depth,ink);
  // Alternating joints meet on a joist, clear of their neighbours.
  for(let i=0;i<count;i++){
    const z=cz-depth/2+(i+.5)*pitch;
    let a=left;
    for(let j=0;a<right;j++){
      let b=Math.min(right,a+(j===0&&i%2?2.2:4.4));
      if(b>right-.7)b=right;
      m.box((a+b)/2,top-.07,z,b-a-.014,.14,pitch-.009,colors[(i*7+j*3+id.length)%colors.length]);
      if(i%2===0)for(const x of [a+.085,b-.085])m.post(x,z,top-.006,top+.004,.027,iron,6,.023,true);
      a=b;
    }
  }
  function rail(ax,az,bx,bz){
    const n=Math.ceil(Math.hypot(bx-ax,bz-az)/2.8);
    let last;
    for(let j=0;j<=n;j++){
      const x=ax+(bx-ax)*j/n,z=az+(bz-az)*j/n;
      m.post(x,z,top-.14,top+1.16,.094,oak,8,.074,true);
      m.post(x,z,top+1.09,top+1.18,.088,brass,8,.083,true);
      if(last){
        const [u,v]=last;
        m.rod([u,top+1.04,v],[x,top+1.04,z],.065,cedar,7);
        const sag=[(x+u)/2,top+.46,(z+v)/2];
        m.rod([u,top+.58,v],sag,.031,hemp);
        m.rod(sag,[x,top+.58,z],.031,hemp);
      }
      last=[x,z];
    }
  }
  for(const s of [-1,1]){
    const z=cz+depth*.45*s;
    for(const t of [-1,1])rail(cx+t*2,z,cx+t*width*.45,z);
    const x=cx+width*.45*s;
    rail(x,cz-depth*.45,x,cz+depth*.45);
    m.box(x,top-height,cz,.48,.56,depth,oak);
    for(const t of [-1,1]){
      const pin=cz+depth*.38*t;
      m.rod([x,top-height,pin],[cx+width*.28*s,top-height-2.3,pin],.18,oak,8);
      m.post(x,pin,top-height-.35,top-height+.32,.23,iron,8,.24,true);
    }
  }
  return m.finish();
}
export function storyStatic(){
  const out=new Map();
  for(const deck of decks){
    const prefix=deck[0]==='hanging-rows'?'zone':'structure';
    out.set('atc:'+prefix+'/'+deck[0],deckArt(deck));
  }
  return out;
}
// Retain transformed vertices until a placement, material or visibility
// changes. A new array also invalidates both shadow cascades by identity.
export function storyBatchCache(){
  let signature, vertices;
  return (entries, build)=>{
    const current=JSON.stringify(entries.map(({object:o,color,material})=>
      [o.id,o.transform,o.metadata?.visual,color,material]));
    if(current!==signature){
      const out=[];
      for(const entry of entries)build(out,entry);
      vertices=new Float32Array(out);
      signature=current;
    }
    return vertices;
  };
}
export function storyActor(o){
  const [x,y,z]=o.transform.position;
  const deck=decks.find(([,p,w,d])=>Math.abs(p[0]-x)<=w/2&&Math.abs(p[2]-z)<=d/2&&Math.abs(y-p[1])<3);
  const feet=deck?deck[1][1]-eye:y-.85;
  const model=actor(2,0,false).slice();
  return placeFlyer(model,{x,y:feet,z},Math.atan2(x,z-56),0);
}
export function storyPilot(avatar){
  const [x,y,z]=avatar.position;
  return flyer({p:{x,y:y-eye,z,facing:avatar.yaw,gliding:false},phase:avatar.speed>.05?avatar.stridePhase:0,
    pack:{equipment:{boots:true,charm:true}}});
}
