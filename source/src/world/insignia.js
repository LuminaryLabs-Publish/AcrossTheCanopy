// Original line stamps, sized to stay crisp on a handheld journal.
const paths={
  town:'M2 15L16 3l14 12M6 12v15h20V12M13 27V17h6v10M4 29h24M22 7V4h3v6',
  journal:'M16 9Q9 3 2 6v20q7-3 14 2 7-5 14-2V6q-7-3-14 3v19M7 11l5 2M7 16l5 2M21 17q-1-6 5-6-1 6-5 6z',
  bag:'M5 14q0-9 11-9t11 9v13H5zM3 12q13 11 26 0M12 5Q16-2 20 5M13 17h6v5h-6zM9 24h3M20 24h3',
  help:'M4 8h24M4 16h24M4 24h24M11 5v6M21 13v6M14 21v6',
  skills:'M16 29V10m0 14L6 17m10 1 8-8M16 10Q9 7 16 2q7 5 0 8zM7 18q-6 0-5-8 7 1 5 8zm16-7q0-8 7-8 0 8-7 8zm-7 15q2-8 12-7-1 8-12 7zM7 29h18',
  people:'M11 17a6 6 0 1 0 0-12 6 6 0 1 0 0 12M2 28q0-11 9-11t9 11zM21 7q11 5 0 11 9 0 9 10h-6',
  craft:'M5 8l7-5 11 9-6 7zM4 12l7 6M15 16 5 26l3 3 11-11M22 22l6 6M21 5l3 3',
  map:'M3 6l9-3 8 3 9-3v23l-9 3-8-3-9 3zM12 3v23m8-20v23M5 21l5-6 7 3 8-8m-3 0h4v4',
  freight:'M3 5h26v22H3zM9 6v20m14-20v20M16 11l5 5-5 5-5-5z',
  leaf:'M16 29V8M9 29h14M16 5Q14 16 3 16 2 5 16 3q12 2 13 13-11 0-13-11zM16 12Q14 24 2 24q1-3 4-5m10-7q2 12 14 12l-4-5',
  compass:'M16 3a13 13 0 1 0 .01 0M16 1v5m0 20v5M1 16h5m20 0h5M9 23l4-10 10-4-4 10zM13 13l6 6',
};
export const stamp=id=>`<svg class="stamp" viewBox="0 0 32 32" aria-hidden="true"><path d="${paths[id]||paths.leaf}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
export function sketch(s,sites){
 const loc=site=>[49+site.id*112,148-site.y*.86];
 return `<svg class="sketch" viewBox="0 0 550 146" aria-label="Route elevations" role="img">
 <g stroke="#557455" stroke-width="1.5" fill="none" opacity=".65">
 ${Array.from({length:27},(_,i)=>`<path transform="translate(${i*21} 140) scale(${.45+Math.sin(i*9)*.16})" d="M0 0v-98M-21-11L-6-30H-18L-4-55H-14L0-98L14-55H5L17-30H7L23-11Z"/>`).join('')}</g>
 <path d="M${sites.map(loc).join(' L')}" fill="none" stroke="#9b6033" stroke-dasharray="5 3" stroke-width="2"/>
 ${sites.map(t=>{const [x,y]=loc(t);return `<g transform="translate(${x} ${y})"><path d="M-14 0H14L3 7V${141-y}H-3V7Z" fill="#796342"/><path d="M-10-1V-10L0-17L10-10V-1Z" fill="${s.seen.includes(t.id)?'#215747':'#d8ac71'}"/><text y="-20" text-anchor="middle" fill="#493120" font-size="13">${t.name}</text></g>`}).join('')}</svg>`;
}
