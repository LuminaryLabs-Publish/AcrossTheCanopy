// Browser timestamps can straddle the half-tick boundary on alternating
// refreshes. Preserve fractional debt, including on a capped catch-up.
// Never present an unchanged extra frame or change the simulation step.
export function displayClock(delta,maxInterval=.25){
  let previous,debt=0;
  return now=>{
    if(previous===undefined){previous=now;return 0;}
    const interval=Math.min(maxInterval,Math.max(0,(now-previous)/1000))/delta;
    previous=now;
    debt+=interval;
    const stable=interval>.65 && interval<1.35 && Math.abs(debt-1)<.8;
    const count=stable?1:Math.max(0,Math.round(debt));
    debt-=count;
    return count;
  };
}
