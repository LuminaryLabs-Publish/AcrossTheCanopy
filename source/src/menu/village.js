import {offset as at,lerp,shade,mix,layout,dice,turn,sin,cos} from './mesh.js';
import {forestPainter} from './landscape.js';

// Compose houses in local metres on the same ledges that support the bridges.
export function paintVillage(m,scene){
  const {MenuLandscape:forest,MenuCivilization:v,IsometricCamera:camera,StorybookMaterials:c}=scene;
  const rand=dice(forest.seed^0x3713);
  const {cluster,vine,pineTree}=forestPainter(m,rand,c);
  const {ink,bark,roof,litRoof,plaster,amber,paper,cedar,canopy}=c;
  const charcoal=mix(bark,ink,.64),timber=mix(bark,plaster,.18);
  const pos=layout(camera);
  const [home,watch,spire]=v.hosts.map(p=>pos(...p));
  const flags=[],chimneys=[];
  function pennant(p,size){
    m.rod(p,at(p,0,size*2.2),.052*size,charcoal);
    m.lobe(at(p,0,size*2.23),.12*size,.22*size,.12*size,amber,0,5,0);
    flags.push([at(p,0,size*2.12),size]);
  }
  function house(p,w,h,angle,tall=false){
    const cs=cos(angle),sn=sin(angle),d=w*.69,b=w*.5;
    const q=(x,y,z)=>at(p,x*cs+z*sn,y,-x*sn+z*cs);
    const wall=mix(plaster,litRoof,.04+rand()*.23);
    const tint=rand()>.23?mix(roof,litRoof,rand()*.52):mix(cedar,ink,.38);
    const cap=tall?w*1.45:w*(.69+rand()*.3);
    const ridge=h+cap,beam=w*.033;
    for(const s of [-1,1]){
      const flank=shade(wall,s*cs<0?.58:.85);
      m.quad(q(b*s,0,d),q(b*s,0,-d),q(b*s,h,-d),q(b*s,h,d),flank);
      m.quad(q(b,0,s*d),q(-b,0,s*d),q(-b,h,s*d),q(b,h,s*d),s*sn<0?wall:shade(wall,.76));
      m.tri(q(b,h,s*d),q(-b,h,s*d),q(0,ridge,s*d),wall);
      for(const a of [-1,1]){
        m.rod(q(a*b,0,s*d),q(a*b,h,s*d),beam,charcoal);
        m.rod(q(a*b,h,s*d),q(0,ridge,s*d),beam,charcoal);
        m.rod(q(a*b,h,s*d),q(0,h*.56,s*d),beam*.65,timber);
      }
      const e=b*1.28,ext=d*1.19;
      const face=s*cs<0?shade(tint,1.14):shade(tint,.73);
      m.quad(q(0,ridge,-ext),q(e*s,h-.17*w,-ext),q(e*s,h-.17*w,ext),q(0,ridge,ext),face);
      for(let k=1;k<7;k++){
        const a=k/7;
        m.rod(q(s*e*a,ridge-(cap+.17*w)*a,-ext),q(s*e*a,ridge-(cap+.17*w)*a,ext),
          .012*w,shade(face,k%3===0?1.18:.87),3);
      }
      m.rod(q(s*e,h-.17*w,-ext),q(s*e,h-.17*w,ext),beam*1.4,charcoal);
      m.rod(q(0,ridge,s*ext),q(e*s,h-.17*w,s*ext),beam*1.16,shade(face,1.36));
      for(const y of [h*.13,h*.82]){
        m.rod(q(-b,y,d*s),q(b,y,d*s),beam,charcoal);
        m.rod(q(b*s,y,-d),q(b*s,y,d),beam,charcoal);
      }
      // Glowing windows with deep ink reveals and mullions.
      for(let i=-1;i<=1;i++)for(let k=0;k<2;k++){
        const f=(x,y)=>k?q(s*(b+.011*w),y,i*d*.53+x):q(i*b*.59+x,y,s*(d+.011*w));
        const a=f(0,.29*h),u=f(0,.66*h);
        m.rod(a,u,w*.127,charcoal,4);
        m.rod(at(a,0,h*.053,.06*w),at(u,0,-h*.023,.06*w),w*.08,rand()<.23?paper:amber,4,-1);
      }
      m.rod(q(0,h,d*s),q(0,ridge,d*s),beam,charcoal);
    }
    m.rod(q(0,ridge,-d*1.25),q(0,ridge,d*1.25),beam*1.25,litRoof);
    if(rand()>.32){
      const a=q(-b*.5,ridge-cap*.7,-d*.48),b0=at(a,0,cap*.65+.41*w);
      m.rod(a,b0,w*.085,charcoal);m.rod(b0,at(b0,0,.12*w),w*.119,timber);
      chimneys.push(b0);
    }
  }
  function platform(p,r,flowers=true){
    const n=30;
    m.taper(at(p,0,-r*.54),at(p,0,-.8),r*.55,r,charcoal,n);
    m.drum(p,r,.82,timber,n);
    m.disc(at(p,0,.01),r*.96,shade(timber,1.37),n);
    for(let i=0;i<n;i++){
      const t=i*turn/n,a=at(p,r*cos(t),0,r*sin(t));
      const b=at(p,r*cos(t+turn/n),0,r*sin(t+turn/n));
      m.rod(a,b,.13,plaster);
      if(i%2===0)m.rod(at(a,0,-.9),at(p,.26*r*cos(t),-r*1.1,.26*r*sin(t)),r*.035,bark);
      if(i%5!==0){
        m.rod(a,at(a,0,1.17),.092,ink);
        m.rod(at(a,0,1.08),at(b,0,1.08),.065,ink);
      }
      if(flowers&&i%4===0){
        cluster(at(a,0,-1.25),1.8+rand()*1.3,mix(cedar,canopy,.75),1);
        vine(at(a,1,-1),5+rand()*8,cedar);
      }
      if(i%5===1){
        m.rod(a,at(a,0,2.7),.1,ink);
        m.lobe(at(a,0,2.93),.37,.65,.37,amber,i,6,-1);
        m.taper(at(a,0,3.17),at(a,0,3.78),.53,0,roof);
      }
    }
  }
  function bridge(p,q,sag,width){
    const count=Math.ceil(Math.hypot(q[0]-p[0],q[2]-p[2])/.9);
    const yaw=Math.atan2(q[2]-p[2],q[0]-p[0]);
    const loc=(i,z,y)=>{
      const t=i/count;
      return at(lerp(p,q,t),-z*sin(yaw),y-sag*4*t*(1-t),z*cos(yaw));
    };
    for(let i=0;i<count;i++){
      const r=width;
      m.quad(loc(i,-r,0),loc(i+.96,-r,0),loc(i+.96,r,0),loc(i,r,0),shade(plaster,.61+rand()*.33));
      for(const side of [-1,1]){
        m.rod(loc(i,r*side,-.26),loc(i+1,r*side,-.26),.26,charcoal);
        m.rod(loc(i,r*side,1.55),loc(i+1,r*side,1.55),.094,ink);
        if(i%3===0)m.rod(loc(i,r*side,-.36),loc(i,r*side,1.76),.099,charcoal);
      }
      if(i%9===0){
        m.rod(loc(i,r,0),loc(i,r,3.32),.105,bark);
        m.lobe(loc(i,r,3.39),.36,.62,.36,amber,i,6,-1);
      }
    }
    {
      const point=i=>loc(i,width,6+2.8*cos(turn*i/count));
      for(let i=0;i<count;i++){
        m.rod(point(i),point(i+1),.071,ink,3);
        if(i%2===0)m.tri(point(i),point(i+1),at(point(i+.5),0,-1.27),i%4?roof:paper,2);
      }
      for(const i of [0,count])m.rod(loc(i,width,0),point(i),.19,charcoal);
    }
  }
  function tower(p,r,h){
    m.taper(p,at(p,0,h),r,r*.7,plaster,8);
    for(const f of [.05,.44,.75,.97]){
      m.drum(at(p,0,h*f),r*(1.13-f*.23),.54,charcoal,12);
      if(f>.2)m.taper(at(p,0,h*f),at(p,0,h*f+.88),r*1.3,r*.81,roof,10);
    }
    for(let j=0;j<8;j++){
      const a=turn*j/8;
      m.rod(at(p,r*cos(a),.2,r*sin(a)),at(p,r*.75*cos(a),h,r*.75*sin(a)),.15,bark);
      for(let k=0;k<2;k++){
        const b=at(p,r*.92*cos(a+.39),h*(.22+.32*k),r*.92*sin(a+.39));
        m.rod(b,at(b,0,h*.123),.28,charcoal,5);
      }
    }
    m.taper(at(p,0,h),at(p,0,h+1.2),r*1.55,r,litRoof,10);
    m.taper(at(p,0,h+1.1),at(p,0,h+r*2.85),r*1.25,.15,roof,10);
    pennant(at(p,0,h+r*2.85),1.4);
  }
  platform(home,16);
  const mill=at(home,1,0,0);
  tower(mill,3.38,15);
  const hub=at(mill,0,11.7,4.8);
  m.rod(at(mill,0,11.7),hub,.54,charcoal);
  for(let i=0;i<11;i++){
    const a=turn*i/11+.14;
    const p=at(home,11.8*cos(a),0,11.8*sin(a));
    house(p,3.3+rand()*1.22,3.9+rand()*2,camera.yaw+(i%2?0:-turn/4),i===6);
  }
  const lower=at(home,-6,-11,8);
  platform(lower,9.8);
  for(let j=0;j<4;j++)house(at(lower,(j-1.5)*3.5,0,j%2?1:-1),2.75,3+rand(),camera.yaw);
  platform(watch,11);tower(at(watch,2,0,-1),2.3,11);
  house(at(watch,-4,0,1),4.35,4,-camera.yaw);
  platform(spire,7,false);tower(spire,2,11);
  house(at(spire,3,0,2),2,2.4,camera.yaw);
  bridge(at(spire,5,0,2),at(home,-12,0,-9),v.bridgeSag,1.35);
  bridge(at(home,13,0,6),at(watch,-9,0,2),v.bridgeSag*.7,1.48);
  bridge(at(lower,-7,0,4),at(pos(...forest.trees[v.landing]),2,0,-3),v.bridgeSag,1.35);
  for(let i=0;i<v.beacons;i++){
    const p=pos(-24+i*17,30+rand()*14,-59);
    const r=3.5+rand()*1.6;
    m.taper(at(p,0,-48),p,3,1.6,cedar,5);m.drum(p,r,.7,bark);
    if(i%2) tower(p,1.2+rand()*.39,5+rand()*9);
    else house(p,3+rand()*2,4+rand()*2,camera.yaw);
    cluster(at(p,0,-1),r*1.8,cedar,0);
    vine(at(p,0,0,r),22,cedar);
    pineTree(at(p,2,0),8,cedar);
  }
  return {hub,flags,chimneys};
}
