import {Joinery,brass,glow,ink,jade,cedar,paper,tint,hemp} from '../regions/village-mesh.js';

// A town's lattice address survives fork selection and every detail level.
// Interleave its signed coordinates, then spell that number in fixed pairs.
export function placeSuffix(rank,x,y,z) {
  const signed=n=>BigInt(Math.abs(n))*2n-(n<0?1n:0n);
  const v=[x,y,z].map(signed);
  let n=0n,shift=0n;
  while(v.some(Boolean))for(let i=0;i<3;i++){
    n|=(v[i]&1n)<<shift++;
    v[i]>>=1n;
  }
  n=n*8n+BigInt(rank);
  let word='';
  do{
    const d=Number(n%60n);
    word='bdhklmnprstv'[Math.floor(d/5)]+'aeiou'[d%5]+word;
    n/=60n;
  }while(n);
  return word[0].toUpperCase()+word.slice(1);
}

// The four existing plots sit at (±7, ±7). Keep the axial paths clear.
export const mastAnchor={x:-3.65,z:-3.4};
export const gardenAnchor={x:5.6,z:-2.9};
export function projectObstacles(c,id){
  const list=[];
  if(c?.masts[id])list.push({...mastAnchor,r:.27,h:7.5});
  if(c?.gardens[id])for(const dx of [-1.5,-.5,.5,1.5])list.push({
    x:gardenAnchor.x+dx,z:gardenAnchor.z,r:.39,h:3.5});
  return list;
}

export function signalMast(air,t){
  const m=new Joinery(360);
  const q=(x,y,z)=>[x+mastAnchor.x,y,z+mastAnchor.z];
  m.rod(q(0,0,0),q(0,7.1,0),.18,cedar,8,.08);
  for(const x of [-1,1]){
    m.rod(q(0,1.8,0),q(x,0,0),.09,ink);
    m.rod(q(0,4,0),q(x,5.2,0),.06,brass);
    m.rod(q(x,5.2,0),q(x,4.52,0),.14,glow,6,.2,true);
  }
  m.rod(q(-1.35,5.2,0),q(1.35,5.2,0),.08,brass);
  m.rod(q(0,7.1,0),q(0,7.53,0),.24,glow,8,.09,true);
  const v=Math.hypot(air.x,air.z)||1;
  const flag=(i,h)=>{
    const l=.44*i,b=.1*i*Math.sin(4*t-i);
    return q((air.x*l-air.z*b)/v,6.9-h-.06*i,(air.z*l+air.x*b)/v);
  };
  for(let i=0;i<6;i++)m.quad(flag(i,0),flag(i+1,0),flag(i+1,.82),flag(i,.82),i===1?paper:jade);
  return m.finish();
}

// Each wicker cradle hangs from the landing rail. Seedlings open with the
// stored harvest. The small pollen carriers return after the first crop.
export function hangingNursery(supply,air,t){
  const m=new Joinery(1200);
  const copper=tint(0xbf7342),sap=tint(0x8cbd54,8),leaf=tint(0x328169,8);
  const curl=Math.sin(t*1.9)*.05;
  const {x:cx,z:cz}=gardenAnchor;
  for(const sign of [-1,1])m.post(cx+sign*1.5,cz,0,3.5,.13,cedar);
  m.rod([cx-1.85,3.3,cz],[cx+1.85,3.3,cz],.14,cedar);
  for(let i=0;i<3;i++){
    const x=cx-1+i,y=i===1?.7:1.34;
    const stem=(u,v,w)=>[x+u+Math.sin(t+i)*.03+air.x*.008,y+v,cz+w+air.z*.008];
    const fruit=Math.min(2,Math.max(0,supply-2*i));
    for(const side of [-1,1]){
      m.rod([x,3.3,cz],stem(side*.34,.3,0),.013,hemp,4);
      m.rod(stem(0,.14,0),stem(side*.34,.3,0),.025,hemp,4);
    }
    m.rod(stem(0,0,0),stem(0,.31,0),.22,copper,9,.35,true);
    m.rod(stem(0,.27,0),stem(0,.32,0),.36,brass,9,.36);
    for(let n=0;n<8;n++){
      const a=n*2.4+i,h=.42+(n%4)*.09+fruit*.1;
      const p=(r,l,v)=>stem(r*Math.cos(a)-l*Math.sin(a),v,r*Math.sin(a)+l*Math.cos(a));
      const tip=p(.41,0,h+curl);
      m.quad(p(0,0,.29),p(.23,-.089,h+.03),tip,p(.23,.089,h+.03),n%2?sap:leaf);
      if(n<fruit)m.rod(tip,p(.41,0,h+.15+curl),.08,glow,5,.025,true);
    }
  }
  return m.finish();
}
