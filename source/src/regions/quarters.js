import {marketGarden} from './dense.js';
import { resident } from './dispatch.js';
import { Joinery, oak, ink, iron, brass, bronze, paper, hemp, cedar, jade, tint, tau } from './village-mesh.js';
import { hash, wardAt, discovery, ports, planTown, siteFor, metric } from './civilization.js';
import { lots } from './plots.js';
import { citizen } from './village-motion.js';
import {span} from './routes.js';
import {neighbors} from './atlas.js';
import {joined} from './civilization.js';
import { giantAnchor, skyline } from './growth.js';

const colors=[0x247976,0x984333,0x387783,0x485778,0x6a874c,0xb76130,0x38686b,0x913e45,
  0x2f5967,0xb05241,0x397475,0x577b89,0x68528b,0x456151].map(c=>tint(c));
const walls=[0xd7ab75,0xd7c598,0x946043,0xb26644,0xe7d7ac].map(c=>tint(c,7));
const lamp=tint(0xfbb658,11), slate=tint(0x2a484d,17);
function house(m,l,lod) {
  const {u,v,side,h,x,z,storeys,family,seed,enter}=l;
  const color=colors[(l.district+l.heritage)%colors.length], wood=walls[(family+l.era+l.heritage)%walls.length];
  const at=(a,y,b)=>[x+u*a-v*side*b,y,z+v*a+u*side*b];
  const box=(a,y,b,w,H,d,c)=>m.box(...at(a,y,b),u?w:d,H,u?d:w,c);
  const face=(a,y,w,H,b,c)=>m.quad(at(a-w/2,y-H/2,b),at(a+w/2,y-H/2,b),at(a+w/2,y+H/2,b),at(a-w/2,y+H/2,b),c);
  if(lod>0||!enter) box(0,h/2,0,5.98,h,6,wood);
  else {
    for(const sign of [-1,1]) {
      box(sign*2.94,h/2,0,.12,h,6,ink);
      box(sign*2,1.25,-2.94,2,2.5,.12,wood);
    }
    box(0,h/2,2.95,6,h,.1,wood);
    box(0,h/2+1.25,-2.94,6,h-2.5,.12,wood);
    box(0,3.28,0,6,.14,6,ink);
    box(0,.5,1.86,4,1,.85,oak);
    box(0,1.05,1.86,4.3,.12,1,brass);
    for(let k=-1;k<=1;k++)box(k,1.27,1.87,.55,.36,.49,k?color:paper);
    for(let k=0;k<3;k++)box(0,1.4+.6*k,2.63,5,.08,.5,cedar);
    box(0,2.95,0,.55,.5,.55,lamp);
  }
  box(0,h-.13,0,6.24,.26,6.28,slate);
  if(lod===2){
    face(0,h-1.5,3.6,.84,-3.02,lamp);
    return;
  }
  for(let j=0;j<storeys;j++){
    const y=3.35*j;
    box(0,y+3.19,0,6.12,.26,6.3,color);
    for(const a of [-1.78,0,1.78]){
      if(!j && !a)continue;
      face(a,y+1.85,1.38,1.95,-3.04,ink);
      face(a,y+1.85,1.06,1.59,-3.055,(hash(seed,j,a*100)%3)?lamp:slate);
      if(!lod){
        // Deep reveals and a projecting drip cap catch grazing sun.
        for(const sign of [-1,1])
          box(a+.596*sign,y+1.85,-3.10,.094,1.85,.18,cedar);
        box(a,y+2.79,-3.16,1.54,.105,.34,ink);
        if(j===0 && seed%3===0){
          box(a,y+1.03,-3.28,1.03,.26,.26,oak);
          for(const d of [-1,0,1]){
            const stem=at(a+.27*d,y+1.13,-3.28);
            const tip=at(a+.35*d,y+1.37+.09*d,-3.32);
            m.rod(stem,tip,.02,jade,3,.012);
            m.tri(tip,at(a+.37*d-.18,y+1.35,-3.42),stem,tint(0x729a48));
          }
        }
        face(a,y+1.85,.075,1.65,-3.07,ink);
        face(a,y+2.18,1.08,.08,-3.08,ink);
        box(a,y+.89,-3.14,1.49,.13,.31,cedar);
      }
    }
  }
  for(const a of [-2.81,2.81])box(a,h/2,-3.08,.25,h,.25,ink);
  if(!enter)face(0,1.23,1.65,2.46,-3.02,ink);
  const cloth=colors[(family+l.era*3+l.district)%colors.length];
  if(!lod){
    // Corner shop ends have a side elevation facing the market square.
    if(l.at===16.5 || l.at===(l.arm?22.5:34.5)){
      const side=l.at===16.5?-1:1;
      for(let j=0;j<storeys;j++){
        box(side*3.04,j*3.35+.18,0,.16,.33,6.15,ink);
        for(const q of [-1.56,1.56]){
          box(side*3.047,j*3.35+1.72,q,.13,1.84,1.42,ink);
          box(side*3.13,j*3.35+1.72,q,.06,1.53,1.19,(j+seed)%3?lamp:slate);
          box(side*3.18,j*3.35+1.72,q,.06,1.6,.085,bronze);
          box(side*3.2,j*3.35+2,q,.08,.09,1.27,bronze);
        }
      }
      for(const b of [-2.84,0,2.84])box(side*3.06,h/2,b,.2,h,.22,ink);
    }
    // Battered post shoes and diagonal knee braces under the upper storey.
    for(const a of [-1,1]){
      box(a*2.81,.46,-3.09,.4,.93,.36,bronze);
      box(a*2.81,.92,-3.09,.44,.13,.39,brass);
      m.rod(at(2.77*a,2.36,-3.18),at(2*a,3.15,-3.18),.1,ink,4);
      box(a*1.04,1.25,-3.11,.14,2.5,.23,ink);
    }
    box(0,2.47,-3.12,2.4,.2,.26,ink);
    if(!enter){
      box(0,1.12,-3.09,1.6,2.23,.1,cedar);
      box(.55,1.1,-3.2,.15,.24,.16,brass);
      for(const q of [.28,1.97])box(0,q,-3.18,1.6,.11,.08,iron);
    }else{
      // Hand-bound stock, rugs and a pendant in each open shop.
      box(0,.018,-.12,2.25,.035,4.8,cloth);
      for(const a of [-1,1])box(a*.96,.042,-.12,.065,.01,4.8,hemp);
      for(let i=0;i<12;i++){
        const pos=at(-1.94+i%6*.75,1.46+Math.floor(i/6)*.6,2.52);
        m.post(pos[0],pos[2],pos[1],pos[1]+.19+hash(seed,i)%24*.01,.2,
          [jade,bronze,paper,cloth][(seed+i)%4],5,.14,true);
      }
      for(const b of [2.74,3.2])box(0,b,0,.74,.08,.74,bronze);
    }
    if(l.era%2 && !l.shop){
      box(0,3.29,-3.55,5.9,.17,1.14,ink);
      box(0,4.28,-4,5.95,.086,.1,brass);
      for(let a=-2.8;a<2.9;a+=.7)box(a,3.78,-4,.075,.97,.09,ink);
    }
  }
  if(!lod){
    // Trade emblems sit on the outer lintel. Visible service goods,
    // repaired shutters and exterior racks distinguish neighboring premises.
    const style=l.spec%20;
    if(l.shop){
      for(const a of [-1.94,1.94]){
        box(a,.74,-3.47,1.53,.17,.81,cedar);
        for(let i=0;i<4;i++){
          const q=at(a-.54+i*.35,0,-3.46);
          m.post(q[0],q[2],.81,.96+((style+i)%4)*.083,.16,[jade,brass,cloth,paper][(i+style)%4],6,.11,true);
        }
      }
    }else if(l.workshop){
      for(const a of [-1.83,1.83]){
        m.rod(at(a,1.52,-3.11),at(a,1.52,-3.32),.56,bronze,12,.56,true);
        for(let j=0;j<8;j++){
          const angle=j*tau/8;
          m.rod(at(a,1.52,-3.36),at(a+.65*Math.cos(angle),1.52+.65*Math.sin(angle),-3.36),.069,brass,4);
        }
      }
    }else if(style%3===0||family===10||family===11){
      box(0,3.73,-3.53,4.92,.39,.51,cedar);
      for(let i=-5;i<=5;i++){
        const a=i*.42;
        for(const s of [-1,1])m.tri(at(a-.16,3.89,-3.54),at(a+.16,3.89,-3.54),at(a+s*.33,4.25+(seed+i)%4*.13,-3.91),s<0?jade:cloth);
      }
    }else if(l.era===3){
      for(const a of [-2.47,2.47])for(let i=0;i<5;i++)box(a,1.17+i*.33,-3.19,.51,.28,.13,cloth);
    }
    if(l.heritage===2||style===7){
      for(const side of [-1,1])m.rod(at(-2,2.55,-3.27),at(-2+.59*side,2.11,-3.27),.08,iron);
    }
  }
  if(l.shop||l.workshop||family<5){
    const count=lod?1:9;
    for(let i=0;i<count;i++){
      const lo=-2.85+5.7*i/count,hi=lo+5.7/count;
      const c=i%2?paper:cloth;
      m.quad(at(lo,3.19,-3),at(hi,3.19,-3),at(hi,2.81,-4.62),at(lo,2.81,-4.62),c);
      face((hi+lo)/2,2.7,hi-lo,.22,-4.62,c);
      if(!lod)m.tri(at(lo,2.59,-4.62),at(hi,2.59,-4.62),at((hi+lo)/2,2.47,-4.62),c);
    }
    if(!lod)for(const sign of [-1,1])m.rod(at(sign*2.75,2.28,-3.15),at(sign*2.75,2.81,-4.62),.062,bronze);
  }
  if(!lod){
    // Hanging blade sign, legible from either end of a row.
    box(2.52,3.42,-4.26,.115,.11,2.46,bronze);
    box(2.52,2.95,-5.03,.16,.76,.82,ink);
    box(2.52,2.95,-5.03,.18,.61,.67,cloth);
    for(const sign of [-1,1]){
      const a=2.52+.1*sign;
      m.tri(at(a,3.2,-5.04),at(a,2.77,-5.3),at(a,2.77,-4.78),l.shop?lamp:brass);
      if(l.workshop)box(a,3,-5.04,.04,.07,.6,brass);
    }
  }
  if(family===12||family===16||family===19||family===21) {
    m.post(...[x,z,h,h+4,1.68,wood,8,1.1,true]);
    m.post(x,z,h+4,h+7,1.94,bronze,8,.1,true);
  } else if(l.workshop||family===9) {
    for(const q of [-1,1]) {
      const p=at(q*1.6,h,1);
      m.post(p[0],p[2],h,h+2.5+q,.51,iron,6,.42);
    }
  } else if(family===10||family===11){
    for(let a=-2;a<=2;a+=2)box(a,h+.5,0,1.4,1,3,jade);
  } else if(l.era!==0) {
    const rise=1.28+.33*l.era;
    for(const s of [-1,1]){
      m.quad(at(0,h+rise,-3.5),at(s*3,h,-3.5),at(s*3,h,3.4),at(0,h+rise,3.4),cloth);
      m.tri(at(-3,h,s*3.13),at(3,h,s*3.13),at(0,h+rise,s*3.13),wood);
      if(!lod){
        m.rod(at(s*3,h,-3.51),at(0,h+rise,-3.51),.11,bronze,4);
        m.rod(at(s*3,h,-3.61),at(0,h+rise,-3.61),.052,brass,4);
        m.rod(at(s*3,h,-3.15),at(0,h+rise,-3.15),.096,ink,4);
      }
    }
    m.rod(at(0,h+rise,-3.62),at(0,h+rise,3.56),.13,bronze,5);
    if(!lod)m.rod(at(0,h,-3.2),at(0,h+rise,-3.2),.12,ink,4);
  } else {
    for(const sign of [-1,1])box(sign*2.9,h+.39,0,.15,.8,6,color);
  }
}
function walkway(m,ward,plots,lod,site) {
  const anchor=giantAnchor(site,-18);
  for (const arm of [0,1,2]){
    const row=plots.filter(l=>l.arm===arm);
    if(!row.length)continue;
    const {u,v,at}=row.at(-1), end=at+3.35;
    const pt=(a,y,b)=>[u*a-v*b,y,v*a+u*b];
    const length=end-12.5;
    m.box(...pt(12.5+length/2,-.38,0),u?length:21.2,.76,u?21.2:length,oak);
    if(!lod){
      for(let i=0;i<length/.51-1;i++){
        const a=13+i*.51;
        m.quad(pt(a,.014,-3.9),pt(a+.49,.014,-3.9),pt(a+.49,.014,3.9),pt(a,.014,3.9),i%5?cedar:oak);
      }
      for(const d of [-1,1]){
        // End-grain joins and brass-reinforced tread at the suspension points.
        for(let station=14;station<end-1;station+=5.1){
          m.rod(pt(station,-.64,d*4),pt(station,-.65,d*10),.19,ink,6);
          m.rod(pt(station,-.65,d*10),pt(station,-2.4,d*6),.12,bronze,5);
        }
        m.rod(pt(13,.026,d*3.14),pt(end,.026,d*3.14),.061,bronze,4);
        for(let a=14;a<end;a+=2.55)m.rod(pt(a,.04,d*3.14),pt(a,.097,d*3.14),.11,brass,5,.09,true);
      }
    }
    for(const d of [-1,1]){
      m.rod(pt(end,-.45,d*8),pt(11,-6,d*4),.5,ink,4);
      m.rod(pt(11,-6,d*4),anchor,.56,oak,4);
      if(lod===2)continue;
      m.line(pt(12,8,d*3.7),pt(end,9,d*3.7),2,.06,bronze,6);
      for(const a of [13,end-.5])m.rod(pt(a,0,d*3.7),pt(a,9,d*3.7),.13,iron,5);
    }
  }
}
// Encode the blade's local pivot once so it keeps turning across origin shifts
// without rebuilding any of the far city's buffers.
function tower(m,x,y,z,far){
  const body=far?tint(0x45372e,21):bronze;
  const blade=tint(0xdab985,far?23:24);
  m.post(x,z,y,y+22,1.65,body,6,.71,true);
  m.rod([x,y+21,z],[x,y+21,z+1.6],.89,body,6,.59,true);
  if(!far){
    for(let i=0;i<4;i++)m.post(x,z,y+3+i*5,y+3.4+i*5,1.83-.21*i,brass,8);
    m.post(x,z,y+22,y+23,1.3,slate,8,.41,true);
    m.post(x,z,y+23,y+24,.29,lamp,6,.29,true);
  }
  const point=(a,d,w)=>[x+d*Math.cos(a)-w*Math.sin(a),y+21+d*Math.sin(a)+w*Math.cos(a),z+1.63];
  for(let i=0;i<6;i++){
    const a=i*tau/6,start=m.used;
    m.quad(point(a,.25,0),point(a,6.8,0),point(a,6.35,1.57),point(a,.49,.15),blade);
    for(let k=start;k<m.used;k+=10){
      m.data[k+3]=m.data[k]-x;
      m.data[k+4]=m.data[k+1]-y-21;
      m.data[k+5]=1;
    }
  }
}
function ruin(m,site,kind){
  const color=colors[kind];
  const beam=(x,y,z,X,Y,Z,r=.18,c=oak)=>m.rod([x,y,z],[X,Y,Z],r,c,5);
  const lantern=(x,h,z)=>{m.post(x,z,0,h,.14,bronze);m.post(x,z,h,h+1,.39,lamp,6,.3,true);};
  // A common clear landing keeps the interactive object at the same height.
  m.box(0,-.35,0,14,.7,14,cedar);
  m.rod(giantAnchor(site,-12),[0,-.4,0],.58,oak);
  lantern(-5.9,2.3,5.9);lantern(5.9,2.3,5.9);
  if(kind===0||kind===5){
    for(let i=-1;i<=1;i++){
      const h=kind===5?11+i*6:2.3+i;
      for(const dx of [-1.7,1.7])m.post(i*4+dx,-4.8,0,h,.24,ink);
      for(let j=0;j<h;j+=3)m.box(i*4,j,-4.8,3.8,.25,3.9,slate);
      beam(i*4-1.7,h,-4.8,i*4+1.7,0,-4.8);
    }
  }else if(kind===1||kind===9){
    for(const x of [-4.7,4.7])m.post(x,-4,0,7,.43,iron);
    beam(-5,6.87,-4,5,6.87,-4,.3,bronze);
    if(kind===1)m.line([0,7,-4],[14,-9,-26],3,.1,ink,10);
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      beam(0,3.5,-4,3*Math.cos(a),3.5+3*Math.sin(a),-4,.15,brass);
      m.box(3*Math.cos(a),3.5+3*Math.sin(a),-4,.74,.74,.65,bronze);
    }
  }else if(kind===2||kind===8){
    for(let i=-2;i<3;i++){
      const h=4.7+Math.sin(i*4.1)*2.1;
      m.post(i*2.4,-5,0,h,1,kind===2?oak:paper,9,.4);
      if(kind===8)m.post(i*2.4,-5,h,h+1.1,2,tint(0x5cb0bc,11),10,.21,true);
      else beam(i*2.4,h,-5,0,8,-5,.68,cedar);
    }
  }else if(kind===10||kind===6){
    m.post(0,-4,0,10,1.8,ink,8,1.2,true);
    for(let y=3;y<10;y+=3)m.post(0,-4,y,y+1,kind===6?3.1:1.72,color,8,1.21,true);
    m.post(0,-4,10,12,1.4,lamp,8,1.4,true);
    m.post(0,-4,12,14,2.1,bronze,8,0,true);
  }else{
    for(const x of [-4,4]){
      beam(0,4,-5,x,0,-5);
      m.quad([0,4,-6],[x,0,-6],[x,0,-2],[0,4,-2],color);
    }
    if(kind===3)citizen(m,{x:1,z:-2,yaw:0,walking:false,onDuty:true},1,0);
    if(kind===11)for(let i=0;i<5;i++)m.box(-5,i*.6+.4,1,.3,.47,8,oak);
    if(kind===4)m.box(-3,.46,-1,2,.92,1,bronze);
    if(kind===7)for(let n=0;n<14;n++){
      const x=n*2.4-16,y=9+Math.sin(n)*2.3,z=5-Math.abs(x);
      for(const s of [-1,1])m.tri([x,y,z],[x+2*s,y+1,z],[x,y,z-1.36],paper);
    }
  }
  m.box(0,.59,-1.4,1.7,1.18,1,ink);
  m.box(0,1.21,-1.4,1.3,.11,.84,paper);
}

export function streetscape(site,lod) {
  const m=new Joinery(),ward=wardAt(site);
  if(ward){
    const plots=lots(site);
    walkway(m,ward,plots,lod,site);
    if(site.config?.living)marketGarden(m,site.seed,lod);
    for(const l of plots)house(m,l,lod);
    if(ward.index%5===0&&ward.town.rank>=3){
      m.rod([-6,-4,6],[-10,0,10],.92,ink);
      tower(m,-10,0,10,false);
    }
    // Communal steam and water lines are supported by the same posts as
    // the galleries. Preserve the clear landing, storefronts and lift.
    if(lod<2)for(const l of plots){
      const {u,v,x,z,side,technology}=l;
      const pt=(a,y,b)=>[x+u*a-side*v*b,y,z+v*a+side*u*b];
      const metal=technology>2?bronze:ink;
      m.rod(pt(-3,3.31,3.2),pt(3,3.31,3.2),.18,metal,5);
      if(l.workshop||l.era===2){
        m.rod(pt(-2,3.28,3.2),pt(-2,l.h+.91,3.2),.21,metal,5);
        m.rod(pt(-2,l.h+.91,3.2),pt(-2,l.h+.91,1),.23,metal,5);
        for(let y=3.53;y<l.h+.9;y+=2.1)m.rod(pt(-2,y,3.2),pt(-2,y+.2,3.2),.28,brass);
      }
      if(l.era===1&&!l.workshop){
        for(const a of [-2,2])m.rod(pt(a,0,2),pt(a,-4.55,2),.095,iron);
        m.box(...pt(0,-2.93,1.6),u?4:3,3.2,u?3:4,walls[l.family%walls.length]);
        m.box(...pt(0,-4.56,1.6),u?4.56:3.56,.25,u?3.56:4.56,ink);
        m.box(...pt(0,-2.69,3.12),u?2.4:.1,1,u?.1:2.4,lamp);
      }
      if(l.side===-1 && l.at===16.5 && (ward.district+l.arm)%3===1){
        const level=5.95;
        m.box(...pt(0,level-.15,-6.95),u?2:8,.3,u?8:2,ink);
        for(const a of [-.96,.96]){
          m.rod(pt(a,level+1,-2.96),pt(a,level+1,-10.94),.082,bronze);
          for(let b=3;b<11;b++)m.rod(pt(a,level,-b),pt(a,level+1,-b),.052,brass);
        }
      }
    }
  }else if(discovery(site)){
    const kind=(site.seed>>>9)%12;
    ruin(m,site,kind);
  }
  return m.finish();
}

// Resident identities and shifts are queried for the visible area only. The
// rest of the census stays deterministic under travel or save restoration.
export function residents(site,t,book,player,camera,simple=false,target) {
  const ward=wardAt(site),m=target??new Joinery();
  if(!ward)return target?undefined:m.finish();
  if(book?.civic?.log['beacon/'+site.id]){
    m.post(3.4,9,0,4.2,.14,bronze);
    m.post(3.4,9,4.2,5.7,.66,lamp,6,.45,true);
    m.post(3.4,9,5.7,6.5,.85,jade,6,.02,true);
  }
  const {town}=ward, row=lots(site);
  const density=Math.max(1,Math.min(10,Math.round(town.population/town.blocks*.09)));
  function human(person,a){
    const {x,y=0,z}=person;
    if(camera){
      // Do not let a nearby courier fill the view as the camera swings.
      if(Math.hypot(x+site.x-camera[0],y+site.y+1.35-camera[1],z+site.z-camera[2])<1.64)return;
    }
    if(simple){
      m.post(x,z,y+.1,y+1.34,.31,colors[a%colors.length],4,.19);
      m.post(x,z,y+1.29,y+1.72,.19,hemp,4,.14);
    }else citizen(m,person,a%4,t+a%17);
  }
  for(let i=0;i<Math.min(density,ward.count);i++){
    const n=(ward.offset+i+Math.floor(t/48)*town.buildings)%town.population;
    const a=hash(town.seed,n), home=resident(town,n,t);
    const l=row[i%2?0:Math.floor(row.length*.65)];
    const phase=t*(.95+(a%9)*.047)+a%48,d=phase%48;
    const end=Math.max(...row.filter(h=>h.arm===l.arm).map(h=>h.at));
    const travel=Math.min(1,(d>24?48-d:d)/20);
    const along=9+travel*(end-9),across=(i%2?1:-1)*(1.6+(i%3)*.46+.18*Math.sin(phase*.7));
    const walking=travel<1;
    human({x:l.u*along-l.v*across,z:l.v*along+l.u*across,
      yaw:Math.atan2(-l.u,-l.v)+(d>24?Math.PI:0),walking,onDuty:home.activity==='working',
      scale:.91+a%16*.011,stride:phase},a);
  }
  if(!simple)for(const l of row){
    if(!l.enter||(!l.shop&&!l.workshop))continue;
    if(player&&Math.hypot(site.x+l.x-player.x,site.z+l.z-player.z)>22)continue;
    const a=hash(town.seed,l.n);
    human({x:l.x-l.u*1.33-l.v*l.side*.71,z:l.z-l.v*1.33+l.u*l.side*.71,
      yaw:Math.atan2(-l.v*l.side,l.u*l.side),walking:false,onDuty:l.workshop,scale:.96+a%7*.012},a);
  }
  if(!target)return m.finish();
}
export function portMesh(cfg,{town,p,origin}){
  const m=new Joinery();
  // A silhouette for each occupied ward. Suppress near proxies per pixel.
  const support=tint(0x554431,21),rope=tint(0x92744e,21);
  for(const w of planTown(cfg,town).list){
    const a=siteFor(cfg,w);
    if(a.empty)continue;
    const range=metric(a,p);
    const x=a.x-origin[0],y=a.y-origin[1],z=a.z-origin[2];
    const pos=q=>[x+q[0],y+q[1],z+q[2]];
    const axis=skyline(a).path;
    for(let n=1;n<axis.length;n++)
      m.rod(pos(axis[n-1]),pos(axis[n]),axis[n-1][3],support,3,axis[n][3]);
    // Footings meet the tree, actual quay ends and the rear tower.
    const socket=pos(giantAnchor(a,-16));
    m.box(x,y-1.4,z-9,34,3,54,support);
    m.rod(socket,[x,y,z],2,support,3);
    for(const dx of [-14,14])m.rod(socket,[x+dx,y-2,z-29],1.45,support,3);
    const adjacent=neighbors(cfg,a);
    for(const b of adjacent.slice(0,4)){
      if(!joined(a,b))continue;
      const q=span(a,b).point;
      m.rod(socket,pos(q(0)),1.4,support,3);
      m.rod([x,y-.8,z],pos(q(0)),1.9,support,3);
      if(b!==adjacent[0]&&b!==adjacent[1])continue;
      for(let n=0;n<4;n++){
        m.rod(pos(q(n/4)),pos(q((n+1)/4)),1.8,support,4);
        for(const side of [-2,2])m.rod(pos(q(n/4,side,2)),pos(q((n+1)/4,side,2)),.31,rope,3);
      }
    }
    const below=adjacent[4];
    if(below&&joined(a,below))for(const d of [-1.45,1.45])
      m.rod([x+7+d,y+1,z+14],[below.x-origin[0]+7+d,below.y-origin[1]+1,below.z-origin[2]+14],.65,rope,3);
    const h=10+a.seed%16;
    if(w.index%5===0&&town.rank>=3)tower(m,x-10,y,z+10,true);
    m.box(x,y+3,z,29,8,26,tint(0x315253,21));
    m.box(x,y+h/2,z-22,18,h,25,tint(0x684e40,21));
    if(range<1500){
      for(let j=0;j<3;j++){
        m.box(x+12*j-12,y+5,z+8,8,11+(a.seed>>>j)%9,9,tint(0x6d5342,21));
        m.box(x,y+j*2.8+1,z,30,.9,27,tint(0xffb456,22));
      }
    }else m.box(x,y+5,z,30,1.3,27,tint(0xffb456,22));
  }
  return {data:m.finish()};
}

export function chartPorts(cfg,site){
  const near=wardAt(site)?.town,others=ports(cfg,site).filter(t=>t.rank>=3);
  return near?[near,...others]:others;
}

export function skylineTowns(cfg,scenery) {
  let last='',records=new Map(),waiting=false,chart,base;
  return (site,p,origin)=>{
    const key=site.id+'/'+origin.join(',');
    if(key===last&&!waiting)return records;
    if(key!==last){
      if(origin!==base)records=new Map();
      base=origin;
      chart=null;
      last=key;
    }
    if(!chart){
      const task={kind:'chart',id:'chart/'+site.id,origin,address:[site.i,site.j,site.k]};
      const plan=()=>chartPorts(cfg,site);
      chart=scenery?scenery.take(task,0,plan):plan();
      if(!chart){waiting=true;return records;}
    }
    waiting=false;
    const map=new Map();
    for(const town of chart) {
      const center=siteFor(cfg,town), distance=metric(center,p);
      if(distance>10000)continue;
      const id='port/'+town.id;
      const grid=origin.join(',')+'/'+Math.round(distance/1500);
      const prior=records.get(id);
      if(prior?.grid===grid){map.set(id,prior);continue;}
      const task={kind:'port',id:id+'/'+grid,town,p:{x:p.x,y:p.y,z:p.z},origin};
      const build=()=>portMesh(cfg,task);
      const mesh=scenery?scenery.take(task,distance*.25,build):build();
      if(!mesh){
        waiting=true;
        if(prior?.origin===origin)map.set(id,prior);
      }else if(mesh.data.length)map.set(id,{grid,data:mesh.data,origin});
    }
    return records=map;
  };
}
