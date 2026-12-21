// Die Kulisse bleibt auch ohne Bilderdienst, WebGL und externe Ressourcen animiert.
import {character,palette} from './crew.js?v=24';
const stars=(()=>{
  let seed=509381;
  function rand(){seed=Math.imul(48271,seed)>>>0;return seed/4294967296}
  let d=['','',''],nova='';
  for(let i=0;i<368;i++){
    const x=Math.round(rand()*1600),y=Math.round(rand()*960);
    const r=(rand()*1.8+.6).toFixed(1);
    d[i%3]+=`M${x} ${y}a${r} ${r} 0 1 0 ${r*2} 0a${r} ${r} 0 1 0 -${r*2} 0`;
  }
  for(let i=0;i<31;i++){
    const x=Math.round(rand()*1600),y=Math.round(rand()*960),k=(.4+rand()*.84).toFixed(2);
    nova+=`<path transform="translate(${x} ${y}) scale(${k})" fill="${['#ffe398','#a9e2ff','#fbf9ff'][i%3]}" d="M0 -12Q1 -1 9 0Q1 1 0 12Q-2 1 -9 0Q-1 -1 0 -12"/>`
  }
  return `<svg class="stars" viewBox="0 0 1600 960" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#828abb" opacity=".7" d="${d[0]}"/><path fill="#dadfff" opacity=".84" d="${d[1]}"/>
    <path fill="#fffcf6" d="${d[2]}"/><g class="nova">${nova}</g></svg>`
})();
const moon=`<svg class="moon" viewBox="0 0 620 620" aria-hidden="true">
  <circle cx="310" cy="310" r="302" fill="#4e4689" stroke="#15102a" stroke-width="11"/>
  <path fill="#7068bb" d="M25 400A299 299 0 0 1 531 108Q472 330 238 431Q131 462 25 400Z"/>
  <path fill="#958be3" d="M9 285A302 302 0 0 1 436 37Q303 43 236 87Q63 182 9 285"/>
  <path d="M81 117Q155 20 287 10" fill="none" stroke="#cbc8ff" stroke-linecap="round" stroke-width="9"/>
  <g fill="#504793" stroke="#342d6d" stroke-width="5">
    <ellipse cx="128" cy="159" rx="44" ry="22" transform="rotate(-46 128 159)"/>
    <ellipse cx="129" cy="254" rx="14" ry="22" transform="rotate(20 129 254)"/>
    <ellipse cx="261" cy="191" rx="57" ry="45" transform="rotate(-24 261 191)"/>
    <ellipse cx="325" cy="96" rx="19" ry="13"/><ellipse cx="87" cy="361" rx="28" ry="41"/><ellipse cx="369" cy="375" rx="31" ry="20"/>
    <ellipse cx="212" cy="321" rx="16" ry="17"/><ellipse cx="366" cy="216" rx="13" ry="11"/>
  </g>
  <path stroke="#a697ef" stroke-width="7" stroke-linecap="round" fill="none" d="M219 232Q270 261 315 201M128 186L164 152M307 107Q325 123 344 101M390 373Q383 393 361 395"/>
</svg>`;
export const planet=`<svg class="planet" viewBox="0 0 300 225" aria-hidden="true" stroke-linejoin="round">
 <g transform="rotate(-23 150 112)" stroke="#160f2b" stroke-width="6">
 <ellipse cx="150" cy="119" rx="144" ry="29" fill="#e98549"/>
 <ellipse cx="150" cy="119" rx="107" ry="13" fill="#131126"/>
 <circle cx="150" cy="110" r="93" fill="#ea7553"/>
 <path d="M60 107A90 90 0 0 1 210 43Q231 146 122 169Q83 170 60 107" stroke="none" fill="#ffad4e"/>
 <path d="M67 78Q83 29 139 22Q73 69 93 123L70 143Q52 109 67 78Z" fill="#ffd580" stroke="none"/>
 <path d="M67 75Q93 85 113 70T164 69M132 44Q154 39 175 43M74 149Q104 164 170 155M213 61H191" stroke="#d46547" stroke-width="9" fill="none" stroke-linecap="round"/>
 <path d="M43 112Q-5 130 155 130Q301 131 256 112L259 99Q302 110 293 125C274 160 13 152 7 121Q4 109 39 101Z" fill="#ffe290"/>
 <path d="M83 57Q95 42 115 32" fill="none" stroke="#fff0ae" stroke-linecap="round"/>
 </g></svg>`;
const satellite=`<svg class="drifter" viewBox="0 0 204 130" aria-hidden="true" stroke="#17142c" stroke-width="5" stroke-linejoin="round">
 <g transform="rotate(15 100 68)">
 <path fill="#7988c0" d="M49 60H168V74H49Z"/>
 <path fill="#4f66bd" d="M10 40H59V92H10ZM145 40H194V92H145Z"/>
 <path fill="none" stroke="#87a6ff" stroke-width="2" d="M12 66H56M147 66H192M27 43V89M42 43V89M162 43V89M178 43V89"/>
 <path fill="#aabde2" d="M77 46H126V93H77Z"/><path fill="#ffd769" d="M79 58H124V77H79Z"/>
 <path stroke-linecap="round" d="M103 49V25M96 93V113M112 93V107"/>
 <path d="M71 18Q86 64 136 30Z" fill="#dce7ff"/>
 <path d="M104 24L109 12" stroke-width="4"/><circle cx="110" cy="11" r="6" fill="#ff6c68"/>
 </g></svg>`;
const cable=`<svg viewBox="0 0 400 265" class="cable" aria-hidden="true">
  <path d="M118 40C139 157 271 164 283 109C296 50 164 100 226 207S365 200 436 227" fill="none" stroke="#0a0716" stroke-linecap="round" stroke-width="14"/>
  <path d="M118 40C139 157 271 164 283 109C296 50 164 100 226 207S365 200 436 227" fill="none" stroke="#9197c0" stroke-linecap="round" stroke-width="7"/>
  <path d="M118 40C139 157 271 164 283 109C296 50 164 100 226 207S365 200 436 227" fill="none" stroke="#393557" stroke-dasharray="4 13" stroke-width="7"/>
</svg>`;
export const sky=(full=false)=>`<div class="space" aria-hidden="true">${stars}${full?planet+moon+satellite:''}
    ${full?`<div class="orbit cyan">${character(palette[0],0,320,'wave','pilotArt')}</div>
    <div class="orbit coral">${cable}${character(palette[1],2,300,'jump','pilotArt')}</div>
    <div class="orbit gold">${character(palette[3],5,132,'idle','pilotArt')}</div>
    <i class="shoot"></i>`:''}</div>`;
export function wordmark(){
  return `<h1 aria-label="Nullsignal" class="wordmark"><span>NULL</span><span>SIGNAL</span><svg aria-hidden="true" viewBox="0 0 110 85" class="transmit"><g fill="none" stroke-linecap="round" stroke-width="10" stroke="#fff"><path d="M17 50Q34 47 40 64"/><path d="M21 30Q57 24 63 61"/><path d="M24 10Q83 4 87 60"/></g></svg></h1>`
}

export const hangar=`<svg viewBox="0 0 720 460" preserveAspectRatio="none" class="hangar" aria-hidden="true" stroke-linejoin="round" stroke="#141627" stroke-width="5">
  <path fill="#48506a" d="M1 1H719V459H1Z"/>
  <path fill="#222640" d="M0 0H720V58H0Z"/>
  <path fill="#737f9a" d="M24 80H696L720 410L670 455H42L2 413Z"/>
  <path fill="#56617a" d="M117 100H599L648 420H62Z"/>
  <path d="M104 124H619M88 200H632M75 291H646M59 393H662M188 96L157 420M262 96L246 420M360 96V420M454 96L470 420M540 96L571 420" stroke="#3e445b" stroke-width="3" fill="none"/>
  <path d="M88 399L127 106H590L630 399Z" fill="none" stroke="#dcb577" stroke-width="6"/>
  <path d="M105 419L96 439M126 419L117 439M147 419L138 439M168 419L159 439M558 419L549 439M579 419L570 439M600 419L591 439M621 419L612 439" stroke="#fcd06a" stroke-width="12"/>
  <path fill="#8a98b6" d="M0 0H720V75L679 99H45L0 70Z"/>
  <path fill="#48536b" d="M0 48H720V73L682 102H42L0 74Z"/>
  <path fill="#262b47" d="M258 0H462L486 99H234Z"/>
  <path fill="#778aa6" d="M282 6H438L454 94H266Z"/>
  <path d="M360 7V94M272 63H447" fill="none" stroke="#343c52"/>
  <path fill="#28f0db" d="M309 13H412V23H309Z"/>
  <path fill="#292d42" d="M40 12H222L216 63H52ZM496 12H683L672 63H505Z"/>
  <path fill="#171834" d="M49 18H215L209 57H59ZM503 18H675L664 57H511Z"/>
  <g fill="#d2e4ff" stroke="none"><circle cx="80" cy="30" r="2"/><circle cx="120" cy="47" r="3"/><circle cx="155" cy="38" r="2"/><circle cx="201" cy="25" r="2"/><circle cx="564" cy="39" r="2"/><circle cx="618" cy="51" r="2"/><circle cx="659" cy="25" r="3"/></g>
  <path fill="#8b73cf" stroke="#d5c8ff" d="M517 57Q573 5 634 57Z"/>
  <path d="M129 14L134 60M585 14V60"/>
  <path fill="#384259" d="M0 16L44 62L26 391L0 411ZM720 16L675 62L696 391L720 411Z"/>
  <path fill="#96d7ea" d="M15 105H29L22 226H7ZM690 102H704L712 226H697Z"/>
  <path fill="#1d2032" d="M216 461L226 417H494L504 461Z"/>
  <path fill="#546682" d="M236 446H483V435H236Z"/>
  <path stroke="#313956" d="M63 88H189M522 88H653"/>
  <path stroke="#b0c3dc" d="M69 83H194M526 83H653"/>
</svg>`
