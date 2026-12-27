import seasons from '../../data/seasons.json' with {type:'json'};
import {DAY_SECONDS} from '../regions/trade-community.js';
export {DAY_SECONDS};
export const yearDays=seasons.reduce((sum,s)=>sum+s.days,0);
export function season(day){
  let offset=Math.max(0,day-1)%yearDays;
  for(const span of seasons){
    if(offset<span.days)return span;
    offset-=span.days;
  }
  throw Error('Invalid growing season');
}

// Calculate retained harvest from the most recent few seasons. A full
// storehouse puts an upper bound on catch-up work even after years away.
export function harvest(site,from,day){
  const limit=6;
  let units=0;
  for(let d=day;d>Math.max(from,day-yearDays)&&units<limit;d--){
    if(d%3===0)units+=season(d).food+(site.moisture>.57?1:0);
  }
  return Math.min(limit,units);
}

export function districtState(site,book,chronicle){
  const day=book.day,year=1+Math.floor((day-1)/yearDays);
  const nursery=chronicle?.gardens?.[site.id];
  const signal=chronicle?.masts?.[site.id]??0;
  const supply=nursery?harvest(site,nursery.last,day):0;
  const aid=book.sites[site.id]?.received??0;
  return {season:season(day).name,year,signal,supply,nursery,
    support:(signal?1:0)+(nursery?1:0)+Math.min(2,aid),
    residentsHelped:nursery?.donated??0};
}
