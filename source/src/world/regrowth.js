// One rest advances a work shift. A grove contains several cohorts, so
// shifts change the dominant growth visible at the wound in the trunk.
// Derive this from saved state. Loading or rendering never advances time.
export const phases=['New shoots','Twined boughs','Windfall','Fruiting shelves'];
const ages=[0,0,1,1,1,2,3,3];
export function growthPhase(day,id){
  return ages[((day-1)%ages.length+id*3)%ages.length];
}
export function forestYield(s,i){
  if(i===0&&s.relays?.includes(5)&&growthPhase(s.day,5)===2)return 1;
  if(i===1&&s.relays?.includes(6)&&growthPhase(s.day,6)===3)return 1;
  return 0;
}
