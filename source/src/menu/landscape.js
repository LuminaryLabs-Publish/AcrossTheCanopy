import {offset as at,lerp,mix,shade,layout,dice,sin,cos,turn} from './mesh.js';

export function forestPainter(m,rand,colors){
  const {bark,cedar,canopy,pine,sunlit}=colors;
  function pineTree(p,h,ink,full=true){
    const tip=at(p,.035*h,h);
    if(full)m.taper(p,tip,.036*h,0,shade(ink,.56),4);
    const count=full?6:3;
    for(let j=0;j<count;j++){
      const u=j/count,r=(.2-.126*u)*h;
      const root=lerp(p,tip,.14+.65*u),peak=lerp(p,tip,Math.min(1,.46+.72*u));
      const shadeA=shade(ink,.8+.35*u),shadeB=shade(ink,1.02+.36*u);
      if(!full){
        m.tri(at(root,-r,0),peak,at(root,r,0),shadeA,1);
        continue;
      }
      let last;
      for(let i=0;i<=10;i++){
        const a=turn*i/10+j;
        const branch=at(root,r*cos(a),i%2?0:.095*h,r*sin(a));
        if(last)m.tri(last,branch,peak,cos(a-.2)<-.28?shadeB:shadeA,1);
        last=branch;
      }
    }
  }
  function spray(p,w,ink,n,lit=false){
    for(let j=0;j<n;j++){
      const a=rand()*turn;
      const leaf=at(p,w*cos(a)*rand(),w*(rand()-.36)*.65,w*sin(a)*rand());
      const length=(.06+rand()*.16)*w;
      const end=at(leaf,length*cos(a),length*(rand()-.18),length*sin(a));
      const mid=lerp(leaf,end,.56);
      const l=at(mid,-length*.32*sin(a),length*.33,length*.32*cos(a));
      const r=at(mid,length*.32*sin(a),-length*.21,-length*.32*cos(a));
      const c=lit&&rand()<.27?mix(ink,sunlit,.48):shade(ink,.82+rand()*.4);
      m.quad(leaf,l,end,r,c,1);
    }
  }
  function cluster(p,w,ink,detail=1){
    m.lobe(p,w,w*.57,w*.87,shade(ink,.78),rand()*turn,10);
    for(let i=0;i<(detail?15:6);i++){
      const a=i*2.4+rand()*.4,r=Math.sqrt(rand())*.95;
      const q=at(p,w*r*cos(a),w*(.33-.34*r+rand()*.19),w*r*sin(a));
      const s=w*(.23+.23*rand()),c=shade(ink,.88+.24*rand()-.095*cos(a));
      m.lobe(q,s,s*(.7+.38*rand()),s,c,rand()*turn,7);
      if(detail===2||detail===1&&i%2===0){
        spray(at(q,0,.37*s),s,c,detail===2?22:8,true);
        if(i%3===0)pineTree(at(q,0,s*.39),w*(.62+rand()*.64),mix(cedar,pine,rand()*.9));
      }
    }
  }
  function vine(p,h,ink){
    let a=p;
    for(let i=1;i<=6;i++){
      const q=at(p,.23*sin(p[0]+i),-i*h/6,.18*cos(i));
      m.rod(a,q,.065,ink,3,1);
      if(i<5)m.lobe(q,.36,.67,.3,ink,i,4);
      a=q;
    }
  }
  function giant(p,w,ink,fine=false){
    const height=90+rand()*25;
    const foot=at(p,(rand()-.5)*w,-height,rand()*6);
    let prev=foot;
    const n=fine?10:4;
    for(let j=1;j<=n;j++){
      const t=j/n;
      const c=lerp(foot,p,t);c[0]+=sin(t*6)*w*.27;c[2]+=sin(t*turn)*w*.22;
      const r=w*(1.19-.42*t);
      m.taper(prev,c,r+w*.42/n,r,ink,fine?14:7);
      if(fine){
        for(let i=0;i<15;i++){
          const a=i*turn/15;
          const u=at(prev,cos(a)*(r+w*.42/n),0,sin(a)*(r+w*.42/n));
          const v=at(c,cos(a+.08)*r,0,sin(a+.08)*r);
          m.taper(u,v,.07*w,.12*w,shade(ink,.67+rand()*.47),4);
        }
      }
      prev=c;
    }
    m.disc(p,w*.79,ink);
  }
  function limb(base,end,w,ink=bark){
    const q=lerp(base,end,.48);q[1]-=w*1.2;
    m.taper(base,q,w,.62*w,ink);
    m.taper(q,end,.67*w,.22*w,ink);
    return q;
  }
  return {pineTree,cluster,spray,vine,giant,limb};
}

export function paintLandscape(scene,m){
  const {MenuLandscape:a,StorybookMaterials:c,IsometricCamera:camera}=scene;
  const pos=layout(camera),rand=dice(a.seed),{pineTree,cluster,vine,giant,limb}=forestPainter(m,rand,c);
  const {pine,canopy,cedar,bark,ink,sunlit}=c;
  // Descending terraces of cloud forest. No floor or skybox ring caps the well.
  for(let row=0;row<a.farRows;row++){
    for(let i=0;i<a.farDensity;i++){
      const x=(i+rand()*.83)*240/a.farDensity-120;
      const v=62-10*row+sin(i*.62+row*1.8)*6+rand()*11;
      const z=-180+row*24+rand()*9;
      const p=pos(x,v,z);
      const w=6+5*rand();
      const tint=mix(cedar,pine,rand());
      giant(p,w*.33,tint);
      cluster(p,w,tint,0);
      for(let j=0;j<5;j++)pineTree(at(p,(rand()-.5)*w,1,rand()*3),w*(rand()+.4),tint,false);
    }
  }
  for(let i=0;i<a.understory;i++){
    const x=rand()*200-100;
    const p=pos(x,12+rand()*32-Math.exp(-(((x-a.skywellOffset)/20)**2))*20,-61+rand()*12);
    const r=rand()*7+6;
    const tint=mix(cedar,canopy,.16+.33*rand());
    giant(p,.37*r,mix(ink,bark,.3));
    cluster(p,r,tint,0);
    for(let j=0;j<4;j++)pineTree(at(p,(rand()-.5)*r,1,rand()*6),rand()*14+7,mix(cedar,pine,rand()));
  }
  // The left bank frames the title and the right bank catches the sunset.
  for(const [i,[x,v,z,s]]of a.trees.entries()){
    const o=pos(x,v,z);
    giant(o,6.4*s,bark,i<2||i===4);
    for(let j=0;j<8;j++){
      const ang=j*2.4+.7;
      const r=(10+rand()*14)*s;
      const end=at(o,cos(ang)*r,-(17+rand()*40)*s,sin(ang)*r);
      const trunk=at(o,0,end[1]-o[1]-s*(9+rand()*14));
      limb(trunk,end,s*(2.5+rand()*1.2));
      cluster(end,s*(5+rand()*5),mix(cedar,canopy,rand()*.81),i<2?2:1);
      if(i<2)for(let k=0;k<3;k++)vine(at(end,k-1,0,4*s),4+rand()*10,pine);
    }
    if(i>2){
      cluster(o,s*16,mix(pine,canopy,.35),1);
      pineTree(at(o,0,3),s*22,cedar);
    }
  }
  // The inhabited tree forks behind the roofs. Smaller trees take root on the boughs.
  const hero=pos(...a.trees[scene.MenuCivilization.village]);
  for(let i=0;i<8;i++){
    const x=[-12,-4,8,16,21,25,30,26][i];
    const pt=at(hero,x,8+rand()*10,-14+rand()*4);
    limb(at(hero,0,-14),pt,3+rand()*2);
    cluster(pt,6+rand()*5,mix(canopy,sunlit,rand()*.54),2);
    pineTree(at(pt,1,3),9+rand()*16,mix(cedar,pine,rand()));
  }
  for(const [x,v,z,h] of [[107,-10,7,66],[-98,0,30,94],[110,-10,37,41],[-20,-58,31,27],[66,-64,38,32],[-40,-37,26,62]]){
    const p=pos(x,v,z);giant(p,h*.093,ink);
    pineTree(p,h,mix(ink,cedar,.4));
    cluster(p,h*.3,cedar,1);
  }
  // Overhanging leaves and moss break the printed border.
  for(let i=0;i<47;i++){
    const x=-102+rand()*204;
    const v=-62+9*Math.cos(x*.085)+rand()*11;
    const p=pos(x,v,52+rand()*8);
    cluster(p,5+rand()*9,mix(ink,cedar,rand()),1);
    if(i%3===0)pineTree(p,rand()*18+9,mix(ink,cedar,.37));
  }
  for(let i=0;i<15;i++){
    const x=i<8?78+rand()*32:-98+rand()*56;
    const p=pos(x,56+rand()*9,58);
    cluster(p,9+rand()*7,cedar,1);
    if(i%2)vine(at(p,0,-4),10+rand()*15,cedar);
  }
  // A continuous cool valley below the sunlit canopy. Keep parallax gaps
  // between the silhouettes rather than exposing the clear colour.
  m.quad(pos(-180,31,-204),pos(180,31,-204),pos(180,-122,-204),pos(-180,-122,-204),pine);
  for(let j=0;j<3;j++){
    for(let i=0;i<26;i++){
      const x=-109+i*9,v=-27+rand()*22-13*j+sin(x*.2)*6;
      const p=pos(x,v,-75+j*17);
      giant(p,4,cedar);
      cluster(p,7+rand()*7,mix(cedar,pine,rand()),0);
      for(let k=0;k<4;k++)pineTree(at(p,k*2-3,1,2),6+rand()*12,cedar,false);
    }
  }
  // A layered sloping left silhouette behind the printed menu.
  for(let i=0;i<13;i++){
    const p=pos(-95+i*5,-36+rand()*22,41+i);
    pineTree(p,96-i*5+rand()*25,mix(ink,cedar,rand()*.52));
  }
}
