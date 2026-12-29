// A jittered forest in world space. Remove the collapse footprint before
// assigning host limbs. Every younger tree roots at a retained fork.
import {hash} from '../regions/spatial-noise.js'
export const growth={pitch:116,reach:1510,tiers:2,lobes:[7,6,4]}
const {sin,cos,hypot,abs,PI}=Math
export function orchard(w,paths,boundary,add){
  const forks=Array.from({length:w.stems},(_,n)=>paths[3*n][14])
  const roots=[],trees=[]
  const p=growth.pitch
  for(let i=-14;i<=14;i++)for(let k=-14;k<=14;k++){
    const roll=t=>hash(w.seed,i,k,103+t)
    const x=w.x+p*(i+.66*(roll(1)-.5)),z=w.z+p*(k+.66*(roll(2)-.5))
    const d=hypot(x-w.x,z-w.z)
    const h=w.top+286+75*roll(3)+33*sin(x/224)*cos(z/168)
    const edge=boundary(w,x,h,z)+46*sin(x/76+z/83)-34*w.regrowth
    if(d<edge||d>growth.reach||abs(z-w.z)<59)continue
    roots.push({x,z,d,h,r:85+41*roll(4),a:roll(5)*2*PI,key:i+'/'+k})
  }
  roots.sort((a,b)=>a.d-b.d)
  for(const {x,z,h,r,a,key} of roots){
    let parent,score=Infinity
    for(const f of forks){
      if((f[2]-w.z)*(z-w.z)<=0)continue
      const dist=hypot(f[0]-x,f[2]-z)
      if(dist<score){score=dist;parent=f}
    }
    const join=[x,h-82,z,5]
    const mid=[.5*(x+parent[0]),Math.max(w.top+145,parent[1]*.5+join[1]*.5-23),.5*(z+parent[2]),6]
    add([[...parent.slice(0,3),6],mid,join])
    forks.push(join)
    const tip=[x+11*cos(a),h,z,2]
    const elbow=[x+9*sin(a),h-48,z,4]
    add([join,elbow,tip])
    trees.push({key,parent:join,tip,r,a,overhang:Math.sign(w.z-z)*Math.max(0,166-abs(z-w.z))*.84})
    const bud=[x+54*cos(a),h-32,w.z+Math.sign(z-w.z)*Math.max(63,abs(z-w.z)+48*sin(a)),2]
    const top=[bud[0]+7,h+22+19*sin(a),bud[2],.8]
    add([[...elbow.slice(0,3),3],bud,top])
    trees.push({key:key+'/child',parent:bud,tip:top,r:r*.52,a:a+2})
  }
  return trees
}

// Rounded, scalloped crown shells. All pitches retain the central mass.
// Surface coordinates encode height and stable pigment variation.
export function crowns(m,trees,lod){
 for(const {tip:[x,y,z],r,a,distant,overhang=0} of trees){
  for(let j=0;j<(distant?1:growth.lobes[lod]);j++){
   const b=a+j*2.4,span=j?r*(.72+.15*sin(5*b)):0
   const X=x+cos(b)*span,Z=z+sin(b)*span+overhang*(j?.88:1),Y=y+span*.47*cos(b*3)
   const R=j?r*(.55+.16*sin(b*4)):r,H=Math.min(94,R*(.67+.18*sin(b)))
   const paint=[.5+.48*sin(6*a+j*.36),.5+.49*cos(a*8),39,1]
   const sides=distant?5:j?6:9
   const start=m.used
   let last
   for(let k=0;k<=sides;k++){
    const t=b+k%sides*2*PI/sides,q=R*(1+.15*cos(3*t+a)+.078*sin(5*t-b))
    const ring=[X+cos(t)*q,Y+H*.14*sin(t*3),Z+sin(t)*q]
    const upper=[X+cos(t)*q*.7,Y+H*(.63+.12*cos(4*t+a)),Z+sin(t)*q*.7]
    if(last){
     if(distant||j>2)m.tri([X,Y+H,Z],ring,last.ring,paint)
     else{
      m.tri([X,Y+H,Z],upper,last.upper,paint)
      m.quad(last.upper,upper,ring,last.ring,paint)
     }
     m.tri([X,Y-H*.7,Z],last.ring,ring,paint)
    }
    last={ring,upper}
   }
   for(let k=start;k<m.used;k+=10){
    const u=(m.data[k]-X)/R,v=(m.data[k+1]-Y)/H,w=(m.data[k+2]-Z)/R
    const d=hypot(u,v*1.5,w)||1
    m.data[k+3]=u/d;m.data[k+4]=v*1.5/d;m.data[k+5]=w/d;m.data[k+9]=v
   }
  }
 }
}

// Coarse crown clusters continue the profile outside the playable host lattice.
export function horizon(w){
 const out=[]
 for(const [pitch,inner,outer] of [[116,growth.reach,2280],[224,2200,4030],[440,3940,6360]]){
  const n=Math.ceil(outer/pitch)
  for(let i=-n;i<=n;i++)for(let k=-n;k<=n;k++){
   const rand=t=>hash(w.seed,i,k,103+t)
   const x=w.x+pitch*(i+.66*(rand(1)-.5)),z=w.z+pitch*(k+.66*(rand(2)-.5))
   const d=hypot(x-w.x,z-w.z)
   if(d<=inner||d>outer)continue
   const y=w.top+286+75*rand(3)+33*sin(x/224)*cos(z/168)
   out.push({tip:[x,y,z],r:pitch*(.93+.32*rand(4)),a:rand(5)*2*PI,distant:true})
  }
 }
 return out
}
