// A gilt glider, sunrise and borders made for this title. The illustrated
// forest behind them lives on the WebGL canvas, independent of the controls.
const wings=`<path fill="currentColor" stroke="none" d="M0 0L-88 21 -64 24Z M-3 5L-57 25 -38 27Z M-4 10L-32 28 -19 28Z M-3 14L-14 29 -6 27Z"/>
  <path d="M-41 7A43 43 0 0 1 0 -25 M-35 7A37 37 0 0 1 0 -19 M-94 17L-1 -6 M-21 35L-84 28"/>
  ${Array.from({length:10},(_,i)=>'<path transform="rotate('+(-8-i*7)+' 0 18)" d="M0 -28V-'+(31+(i%3?3:9))+'"/>').join('')}`;
const crest=`<svg class="crest" viewBox="0 0 260 112" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
  <g transform="translate(130 55)">${wings}<g transform="scale(-1 1)">${wings}</g>
  <path fill="currentColor" stroke="none" d="M0 -55L3 -33 13 -27 3 -24 0 -11 -3 -24 -13 -27 -3 -33Z M0 9L4 31 0 47 -4 31Z M-99 15L-105 21 -99 26 -93 21Z M99 15L105 21 99 26 93 21Z"/>
  </g></svg>`;
export const ornaments=`<div class="frame" aria-hidden="true">${[0,1,2,3].map(()=>`<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1">
  <path d="M2 98V21L21 2H98 M2 65L8 41V8H41L65 2 M16 37L16 16H37 M25 2Q10 29 2 35 M2 25Q29 10 35 2"/>
  <path fill="currentColor" d="M2 2L12 5 5 12Z M14 26Q24 25 26 14Q17 15 14 26Z"/></svg>`).join('')}</div>`;
export function title(text){
  const split=text.lastIndexOf(' ');
  const h=document.createElement('h1');
  h.innerHTML=crest+'<span></span><b></b><i class="rule" aria-hidden="true">✦</i>';
  h.querySelector('span').textContent=text.slice(0,split);
  h.querySelector('b').textContent=text.slice(split+1);
  return h;
}
export function corner(place){
  const footer=document.createElement('footer');
  footer.innerHTML=`<span class="hints"><kbd>↑</kbd><kbd>↓</kbd> Move <kbd>Enter</kbd> Select</span>
    <span class="place"><svg aria-hidden="true" viewBox="0 0 40 40" stroke="currentColor" fill="none">
      <circle cx="20" cy="20" r="14"/><path d="M20 0L24 16 40 20 24 24 20 40 16 24 0 20 16 16Z"/>
      <path fill="currentColor" d="M20 2L24 16 20 20 2 20 16 16Z M20 38L16 24 20 20 38 20 24 24Z"/>
    </svg><span></span></span>`;
  footer.querySelector('.place span').textContent=place;
  return footer;
}
