// The inspection page embeds these exact samplers. Coordinates are absolute
// metres, Y up. Time is a model year with each short fall expanded for replay.
export function trunkAt(t,year){
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  const growth=smooth((year-t.sprout)/(t.mature-t.sprout))
  const rot=smooth((year-t.death)/(t.fall-t.death))
  const u=clamp((year-t.fall)/(t.down-t.fall))
  const drop=u*u*(1.32-.32*u)
  const age=Math.max(0,year-t.down)
  const mantle=clamp(age/t.reclaim)
  const phase=year<t.sprout?'root':year<t.mature?'growing':year<t.death?'standing':
    year<t.fall?'dead':year<t.down?'falling':age<t.reclaim?'fallen':'reclaimed'
  return {phase,growth,rot,drop,age,mantle}
}

export function trunkLine(t,state){
  const {growth,drop,age}=state
  if(growth<=0)return []
  const size=Math.sqrt(growth)
  const angle=t.rest.angle*drop
  const c=Math.cos(angle),s=Math.sin(angle),h=t.socket[1]+(t.rest.height-t.socket[1])*drop
  const dx=Math.cos(t.direction),dz=Math.sin(t.direction)
  return t.axis.map(([rise,side,lean,r],i)=>{
    const along=(s*rise+c*lean)*growth
    const spread=Math.max(0,Math.min(1,(age-t.arrival[i])/t.bloom))
    return [t.socket[0]+dx*along-dz*side*growth,h+(c*rise-s*lean)*growth,
      t.socket[2]+dz*along+dx*side*growth,r*size,spread]
  })
}
