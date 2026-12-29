import {deflateRawSync,inflateRawSync} from 'node:zlib'
import {unit,planet} from './planet.js'
import atlas from '../../data/forest-atlas.json' with {type:'json'}
import {province,weather} from './forest-climate.js'
import {hash,noise3} from '../regions/spatial-noise.js'

export const width=256,height=128
const size=width*height
const u16=()=>new Uint16Array(size)
const f32=()=>new Float32Array(size)
export function cell(lon,lat){
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lat)>90)throw RangeError('Invalid coordinates')
 const band=Math.floor((Math.sin(lat*Math.PI/180)+1)*height*.5)
 return Math.min(height-1,band)*width+Math.floor(((lon+180)%360+360)%360*width/360)
}
export function readBands(keyframe){
 const bytes=inflateRawSync(Buffer.from(keyframe.bands,'base64'),{maxOutputLength:size*4})
 if(bytes.length!==size*4)throw Error('Short planetary layer')
 return bytes
}
// Longitude and sine latitude give equal-area census cells. Climate,
// drainage and biomass evolve simultaneously. One transfer per source and
// per generation. Texture channels are elevation, water, biomass and fire.
export function rollPlanet(seed,limit,local){
 const sites=[],east=u16(),down=u16(),flux=f32(),ash=f32()
 const frames=[],records=[],home=cell(0,0)
 let rain=f32(),wood=f32(),fire=f32(),next=f32(),initial=0
 const [a,b]=[atlas.climate.equator,atlas.climate.polar]
 if(!(a>b&&b>=0&&a<=1&&atlas.epochYears>0))throw Error('Invalid climate envelope')
 for(let i=0;i<size;i++){
   const x=i%width,y=Math.floor(i/width)
   const angle=(x+.5)/width*2*Math.PI-Math.PI
   const h=(y+.5)*2/height-1,d=Math.sqrt(1-h*h)
   const lon=angle*180/Math.PI,lat=Math.asin(h)*180/Math.PI
   const p=province(seed,lon,lat)
   const n=k=>noise3(seed+113,k*d*Math.sin(angle),k*h,k*d*Math.cos(angle))
   p.rock=unit(p.rock*.47+.24+.45*n(3.2)+.2*n(6.4)+.11*n(13)+.047*n(37))
   p.heat=unit(p.heat+.13*(.5-p.rock))
   p.wet=unit(p.wet*.82+.21*(1-p.rock))
   p.lon=lon;p.lat=lat
   sites.push(p)
   rain[i]=p.wet
   wood[i]=(.09+.37*hash(seed,i,51,93))*p.wet
   east[i]=x===width-1?i-width+1:i+1
   initial+=wood[i]
 }
 for(let i=0;i<size;i++){
   let low=i
   for(const j of [east[i],i%width?i-1:i+width-1,i-width,i+width]){
     if(sites[j]&&sites[j].rock<sites[low].rock)low=j
   }
   down[i]=low
 }
 const stocks=f32()
 for(let g=1;g<=limit;g++){
   const storm=atlas.events.find(e=>e.generation===g)
   let burning=0,coverage=0,moisture=0,runoff=0
   flux.fill(0)
   for(let i=0;i<size;i++)if(down[i]!==i){
      const exportWater=rain[i]*(.038+.12*sites[i].drain)
      flux[i]-=exportWater;flux[down[i]]+=exportWater
      runoff+=exportWater
   }
   for(let i=0;i<size;i++){
     const p=sites[i],w=weather(seed,p.lon,p.lat,g,i,p,storm)
     const wet=rain[i]=unit(.68*(rain[i]+flux[i])+.32*w.rain-.019*p.heat+.028*wood[i])
     const lightning=wet<.52&&hash(seed,i,g,76)>.992 ? .48 : 0
     const scar=ash[i]=unit(Math.max(.79*fire[i],(1-.4*wet)*Math.max(w.fire,lightning,fire[east[i]]*w.wind*.94)))
     const growth=unit((.65+p.heat)*wet*(.93-.36*p.rock)+.21*stocks[i]+.088*wood[east[i]])
     const mortality=wood[i]*(.067+.09*(1-wet)+.44*scar+.07*w.wind)
     stocks[i]=unit(.92*stocks[i]+mortality*(.42+.33*wet))
     next[i]=unit(wood[i]+.42*growth*(1-wood[i])-mortality)
     if(scar>.2)burning++
     coverage+=next[i];moisture+=wet
   }
   ;[wood,next]=[next,wood]
   fire.set(ash)
   // Blend the detailed historical survey into its coarser planetary sample.
   const census=local.get(g)
   if(census)wood[home]=.85*wood[home]+.15*census
   records.push({generation:g,biomass:Math.round(coverage),water:Math.round(moisture),burning,runoff:Math.round(runoff),
     rim:[rain[home],wood[home],fire[home]],...(storm?{event:storm.kind}:{})})
   if([1,10,30,47,100,116,limit].includes(g)){
     const pixels=Buffer.alloc(size*4)
     for(let i=0;i<size;i++){
       pixels[4*i]=Math.round(255*sites[i].rock)
       pixels[4*i+1]=Math.round(255*rain[i])
       pixels[4*i+2]=Math.round(255*wood[i])
       pixels[4*i+3]=Math.round(255*fire[i])
     }
     frames.push({generation:g,bands:deflateRawSync(pixels).toString('base64')})
   }
 }
 return {projection:'longitude / sine latitude',radius:planet.radiusMetres,width,height,
   initial:Math.round(initial),frames,records}
}