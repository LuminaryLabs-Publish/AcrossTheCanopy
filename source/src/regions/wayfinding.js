import { districts, metric, planTown, siteFor } from './civilization.js';
import { lots } from './plots.js';
import { button } from './chart.js';

export function directions(p,a) {
  const d=metric(a,p), delta=Math.round(a.y-p.y);
  const distance=d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m';
  const direction=['N','NE','E','SE','S','SW','W','NW'][(8+Math.round(4*Math.atan2(a.x-p.x,p.z-a.z)/Math.PI))%8];
  return (Math.hypot(a.x-p.x,a.z-p.z)>8?direction+' · ':'')+distance+' · '+
    (Math.abs(delta)<2?'same level':Math.abs(delta)+' m '+(delta>0?'above':'below'));
}

// Isometric elevation of the real connected landings. Use cell coordinates
// so charting a distant capital never has to generate its forests and lots.
export function elevation(cfg,here,target){
  const town=here.town, {list,cells}=planTown(cfg,town);
  const scale=Math.min(248/(town.radius*2.72+1),112/(town.depth+town.radius*.7+1),44);
  const dot=w=>[152+scale*(w.i-town.i-(w.k-town.k)*.36),
    19+scale*(town.j-w.j+.34*(w.k-town.k+town.radius))].map(n=>+n.toFixed(1));
  let paths='',lifts='',points='',highlight='';
  for(const w of list){
    const [x,y]=dot(w);
    for(const [i,j,k] of [[1,0,0],[0,1,0],[0,0,1]]){
      const v=cells.get([w.i+i,w.j+j,w.k+k].join(':'));
      if(!v)continue;
      const part='M'+x+','+y+'L'+dot(v);
      if(j)lifts+=part;
      else paths+=part;
    }
    const active=w.id===here.id || w.id===target?.id;
    if(active)highlight+='<circle cx="'+x+'" cy="'+y+'" r="6" fill="#142c27" stroke="'+(w.id===here.id?'#ffce82':'#96ffff')+'" stroke-width="2"/>';
    points+='<circle cx="'+x+'" cy="'+y+'" r="'+(town.blocks>300?1.24:2.58)+'" fill="'+(w.district===here.district?'#ffcf81':'#aed5c8')+'"/>';
  }
  return '<figure class="elevation"><svg viewBox="0 0 304 149" role="img" aria-label="Landings in '+town.name+'. Gold marks your district.">'+
    '<path d="'+paths+'" stroke="#72968e" stroke-width="1.3"/><path d="'+lifts+'" stroke="#e2a458" stroke-dasharray="2 1"/>'+points+highlight+
    '</svg><figcaption>Gold · your district &nbsp; / &nbsp; Dashes · lifts &nbsp; / &nbsp; Ring · here</figcaption></figure>';
}

export function directory(cfg,ward,canRide){
  const {list}=planTown(cfg,ward.town);
  const items=lots(siteFor(cfg,ward));
  const entrances=items.filter(l=>l.shop||l.workshop).map(l=>{
    const face=l.arm===0?'North':l.arm===1?'East':'West';
    return '<li><b>'+l.label+'</b> · '+face+' walk, '+(l.side<0?'left':'right')+' · '+Math.round(l.at)+' m</li>';
  });
  const groups=Array.from({length:ward.town.districts},()=>[]);
  for(const w of list)groups[w.district].push(w);
  return (entrances.length?'<details><summary>Shops and workshops here</summary><ul>'+entrances.join('')+'</ul></details>':'')+
    '<details><summary>All '+list.length+' landings</summary>'+groups.map((wards,i)=>
      '<details><summary>'+districts[i]+' · '+wards.length+'</summary>'+wards.map(w=>button('city-local-'+w.index,
        'Landing '+(w.index+1),'',!canRide||w.id===ward.id)).join('')+'</details>').join('')+'</details>';
}
