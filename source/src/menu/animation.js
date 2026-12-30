import {offset as at,lerp,sin,cos,turn,layout} from './mesh.js';

function glider(m,o,roll){
  const p=(x,y,z)=>at(o,x*cos(roll)-y*sin(roll),y*cos(roll)+x*sin(roll),z);
  const nose=p(-.82,1.28,6),keel=p(.5,-.28,-.18),pilot=p(0,-1.74,1.19);
  for(const k of [-1,1]){
    const tip=p(k*8,1.1,-3.7),wing=p(k*4,-.09,-.82);
    m.tri(nose,tip,wing,k>0?0xd23f1d:0xff7b24);
    m.tri(nose,wing,keel,0xffcd68);
    m.tri(nose,lerp(keel,wing,.66),lerp(keel,wing,.4),0xeb4b27);
    m.rod(nose,tip,.107,0x552e1a);
    m.rod(nose,wing,.057,0x682b1b);
    m.rod(tip,wing,.052,0x52261c);
    m.rod(lerp(nose,tip,.62),pilot,.048,0x312a22);
    m.rod(pilot,p(k*.41,-2.65,.15),.15,0x232529);
  }
  m.rod(nose,keel,.15,0x48241b);
  m.rod(keel,pilot,.1,0x3c2821);
  m.lobe(pilot,.53,.82,.45,0x332022,0);
  m.lobe(at(pilot,0,.62),.32,.38,.43,0x70311e,0);
  m.tri(pilot,at(pilot,.42,.38),at(pilot,2.6,.02,-.34),0xf15422);
}

export function animate(scene,town,t,m,fog){
  const a=scene.LivingAnimation,c=scene.StorybookMaterials,pos=layout(scene.IsometricCamera);
  const {hub,flags,chimneys}=town;
  for(let i=0;i<4;i++){
    const r=t*turn/a.sailSeconds+.54+i*turn/4;
    const local=(u,v)=>at(hub,u*cos(r)-v*sin(r),u*sin(r)+v*cos(r),.24);
    m.rod(hub,local(8,0),.135,c.bark);
    for(let j=0;j<7;j++){
      const u=2+.83*j,w=1.03+.128*j;
      m.quad(local(u,.07),local(u,w),local(u+.79,w+.13),local(u+.79,.07),j===5?c.roof:c.paper);
      m.rod(local(u,.03),local(u,w),.044,c.bark);
    }
  }
  m.lobe(at(hub,0,0,.26),.76,.83,.7,c.amber,0,10,0);
  for(const [p,s]of flags){
    const f=(i,y)=>at(p,i*s*.58,y*s,.34*s*sin(t*3.3-i+p[0]));
    for(let i=0;i<4;i++){
      const h=i=>Math.sin(i-3.3*t+p[0])*.21;
      m.quad(f(i,h(i)),f(i,h(i)-1.34+.24*i),f(i+1,h(i+1)-1.1+.24*i),f(i+1,h(i+1)),i===2?c.amber:c.roof);
    }
  }
  const u=t*turn/a.glideSeconds;
  glider(m,pos(6-22*sin(u),-.6+4*cos(u*2)+.55*sin(t),23+13*sin(u)),.19+.33*sin(u+.12));
  for(let i=0;i<a.flock;i++){
    const x=6+sin(u*.61+i*.078)*43+(i%3)*4;
    const q=pos(x,28+6*sin(1.5*u+i*.68)+sin(i*4),-18+i);
    const w=.54+.41*cos(i*1.7)**2;
    for(const s of [-1,1]){
      const mid=at(q,s*w*.47,w*.44,0);
      m.tri(q,at(q,s*w*.36,w*.19,-.16),mid,c.ink);
      m.tri(q,mid,at(q,s*w,w*(.33+.42*cos(t*3+i)),0),c.ink);
    }
  }
  for(let i=0;i<a.leaves;i++){
    const k=i*12.34;
    const q=pos(94*sin(t*.086+k),54*cos(t*.14+k*6)+1.4*cos(k+t),34+28*sin(k*17));
    m.quad(q,at(q,.15,.25),at(q,.4*cos(t*2+k),.55,.61),at(q,-.14,.16,-.17),i%3?c.amber:c.canopy);
  }
  for(const p of chimneys){
    for(let i=0;i<a.smoke;i++){
      const f=(i/a.smoke+t*(.108+a.lift*.009)+Math.abs(sin(p[0])))%1;
      const r=.23+f*1.19;
      const q=at(p,f*f*4.7*a.eddy+.23*sin(8*f+t),f*8.5,.4*f);
      fog.lobe(q,r,r*.8,r,c.paper,i,7,3+.32*(1-f));
    }
  }
}
