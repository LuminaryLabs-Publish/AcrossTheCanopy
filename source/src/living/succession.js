import {hash} from '../regions/spatial-noise.js';

// Windthrown timber lodged between standing stems. Each sapling owns
// the exact point along its nurse log. Add wood to the collision grid
// before requesting any surface detail. No new geometry across the vents.
export function succession(w,j,axis,add){
  const logs=[],trees=[],y=w.top-j*w.height;
  for(let n=0;n<w.stems;n++){
    const h=k=>hash(w.seed,n,j,814+k);
    const next=(n+1)%w.stems;
    if(next===6||next===18)continue;
    const level=y+(j?-65-160*h(0):115+95*h(0));
    const a=axis(w,n,level),b=axis(w,next,level-23-37*h(1));
    const t=2*Math.PI*(n+.5)/w.stems;
    const mass=9+9*h(2),decay=.2+.72*h(3);
    const spine=Array.from({length:9},(_,k)=>{
      const f=k/8,bow=Math.sin(f*Math.PI);
      return [a[0]+(b[0]-a[0])*f+bow*23*Math.sin(t),a[1]+(b[1]-a[1])*f-bow*mass,
        a[2]+(b[2]-a[2])*f+bow*23*Math.cos(t),mass*(1-f*.46)*(1-.23*decay)];
    });
    add(spine);
    const id='nurse/'+j+'/'+n;
    logs.push({id,decay,spine});
    for(let k=1;k<8;k+=j?3:1){
      const [x,y,z,r]=spine[k],size=(18+44*h(6+k))*(.72+decay*.5);
      const lean=(h(26+k)-.5)*size*.63;
      const stem=[[x,y+r*.55,z,size*.082],[x+lean*.68,y+size*.4,z,size*.052],
        [x+lean,y+size,z+Math.cos(t)*size*.17,size*.02]];
      add(stem);
      trees.push({parent:id,socket:k,stem,radius:size*(.36+.32*h(16+k))});
    }
  }

  // Emergent pollards survive above the roof of younger crowns. Their
  // elbows carry another generation. All solid wood is indexed at source.
  const elders=[];
  if(!j)for(const n of [1,5,9,13,17,21]){
    const h=k=>hash(w.seed,n,0,2318+k);
    const pin=axis(w,n,w.top+192);
    const high=n===1?411:224+145*h(0);
    const bole=Array.from({length:10},(_,i)=>{
      const t=i/9;
      return [pin[0]+(24*Math.sin(6*t+n)-21)*t,pin[1]+t*high,
        pin[2]+t*(28*Math.sin(5*t+n)+39),37-23*t];
    });
    add(bole);elders.push({path:bole,top:true});
    for(let k=0;k<15;k++){
      const socket=bole[4+k%6],a=k*2.4+n;
      const len=68+90*h(k+1);
      const limb=Array.from({length:6},(_,i)=>{
        const t=i/5;
        return [socket[0]+Math.cos(a+t*.21)*len*t,socket[1]+len*t*(.25+Math.sin(t*8)*.088+t*.26),
          socket[2]+Math.sin(a+t*.21)*len*t,13-10*t];
      });
      add(limb);elders.push({path:limb,top:false});
      for(let i=2;i<=5;i++){
        const [x,y,z,r]=limb[i],size=25+52*h(k*6+i+31);
        const stem=[[x,y,z,r*.5],[x+9*Math.cos(a),y+size*.68,z+4*Math.sin(a),2.2],
          [x+12*Math.cos(a),y+size,z+12*Math.sin(a),1]];
        add(stem);
        trees.push({parent:'pollard/'+n+'/'+k,socket:i,stem,radius:size*(.51+.27*h(128+i+k))});
      }
    }
  }
  return {logs,trees,elders};
}
