import {sea,point,pitch} from '../living/ocean-floor.js'
import {column,hydrology} from '../living/fungal-ocean.js'
import {Joinery,tint} from './village-mesh.js'

const tets=[[0,1,3,7],[0,1,5,7],[0,2,3,7],[0,2,6,7],[0,4,5,7],[0,4,6,7]]
const cuts=[[0,1],[1,2],[2,0]]
const water=tint(0x318787,41)
function cut(a,b){
 const t=a[3]/(a[3]-b[3])
 return [0,1,2].map(i=>a[i]+(b[i]-a[i])*t)
}
function wall(m,a,b,c,air,color){
 const [x,y,z]=a,u=b[0]-x,v=b[1]-y,w=b[2]-z,r=c[0]-x,s=c[1]-y,t=c[2]-z
 const d=(v*t-w*s)*(air[0]-x)+(w*r-u*t)*(air[1]-y)+(u*s-v*r)*(air[2]-z)
 if(d>0)m.tri(a,b,c,color)
 else m.tri(a,c,b,color)
}
function surface(m,v,colour){
 for(const tet of tets){
   const air=[],mat=[]
   for(const i of tet)(v[i][3]>0?air:mat).push(v[i])
   if(!air.length||!mat.length)continue
   const [a,b]=air,[c,d]=mat
   if(air.length===2){
     const ac=cut(a,c),bd=cut(b,d)
     wall(m,ac,cut(a,d),bd,a,colour)
     wall(m,ac,bd,cut(b,c),a,colour)
   }else{
     const [one,many]=air.length===1?[a,mat]:[c,air]
     wall(m,cut(one,many[0]),cut(one,many[1]),cut(one,many[2]),a,colour)
   }
 }
}
function pool(m,pts){
 const poly=[]
 for(const [i,j] of cuts){
   const a=pts[i],b=pts[j]
   if(a[3]>0)poly.push(a)
   if((a[3]>0)!==(b[3]>0))poly.push(cut(a,b))
 }
 for(let i=2;i<poly.length;i++)m.tri(poly[0],poly[i-1],poly[i],water)
}
const span=256
export function oceanPayload(config,{i,j,k,origin}){
 const o=sea(config.seed),m=new Joinery(),width=span/pitch+1
 const fields=Array.from({length:width*width},(_,n)=>column(o,i*span+n%width*pitch,k*span+Math.floor(n/width)*pitch))
 let prev
 for(let h=j*128-64;h<=(j+1)*128-64;h+=pitch){
   const section=hydrology(o,h)
   const here=fields.map(c=>point(o,c,h,section))
   for(let z=0;z<width-1;z++)for(let x=0;x<width-1;x++){
     const n=z*width+x
     const corners=[n,n+1,n+width,n+width+1]
     if(prev){
       const cube=corners.map(b=>prev[b]).concat(corners.map(b=>here[b]))
       if(cube.some(a=>a[3]>0)&&cube.some(a=>a[3]<=0)){
         const {food,heat}=fields[n]
         surface(m,cube,[.65+.24*food,.435+.22*heat,40,.265+.104*food])
       }
     }
     if(section.h===0){
       const fold=a=>a-Math.round(a/section.pitch)*section.pitch
       const [a,b,c,d]=corners.map(q=>{
         const [X,Y,Z,w]=here[q]
         return [X,Y,Z,Math.min(w,Math.hypot(fold(X-section.sx),fold(Z-section.sz))-55)]
       })
       pool(m,[a,c,d]);pool(m,[a,d,b])
     }
   }
   prev=here
 }
 const data=m.finish()
 for(let n=0;n<data.length;n+=10)for(let d=0;d<3;d++)data[n+d]-=origin[d]
 return {data}
}

export function basinTiles(config,p,origin,frustum,track=[p]){
 if(!config.living)return []
 const o=sea(config.seed)
 if(track.every(t=>t.y-o.datum>920))return []
 const out=new Map()
 for(const t of track){
   const a=Math.floor(t.x/span),y=t.y-o.datum,b=Math.round(Math.min(y,0)/128),c=Math.floor(t.z/span)
   for(let j=b-1;j<=Math.min(0,b+1);j++){
     if(j*128< -o.network.tier*o.network.levels-64)continue
     // Extend the top skin toward the horizon. Keep subsurface work local.
     const radius=j===0&&t===p&&y>0?3:1
     for(let i=a-radius;i<=a+radius;i++)for(let k=c-radius;k<=c+radius;k++){
       const x=(i+.5)*span,z=(k+.5)*span
       const d=Math.hypot(x-t.x,z-t.z,j*128-y)
       if(d>246&&!frustum.visible(x-frustum.x,j*128+o.datum-frustum.y,z-frustum.z,186,80))continue
       const id='basin/'+[i,j,k].join('/')
       const priority=t===p?d:d+72
       if(priority<(out.get(id)?.d??Infinity))out.set(id,{kind:'basin',i,j,k,id,origin,d:priority})
     }
   }
 }
 // Bound work even if the two predictions diverge across a section.
 return Array.from(out.values()).sort((a,b)=>a.d-b.d).slice(0,40)
}
