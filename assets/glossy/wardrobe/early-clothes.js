// Pin sits off-centre on a stable shoulder or side patch, away from the face.
var GLOSSY_BROOCH_FIT={
 fluff:[84,204,1.02,-13],puff:[88,206,1,-9],slime:[76,203,1.04,-10],rat:[174,184,.74,-14],
 mouse:[130,203,.81,-9],frog:[85,190,.93,-10],duck:[119,207,.94,-12],cat:[177,214,.88,-10],
 skel:[139,199,.77,-14],skelf:[142,204,.76,-10],straw:[94,221,.91,-11],cher:[218,232,.72,13],
 octopus:[79,183,.94,-16],listik:[83,197,.95,-10],rozhastik:[106,206,.92,-13],one_eye:[218,204,.92,10],
 tonguey:[187,222,.86,13],puhlik:[87,202,.97,-10],rozhok:[100,209,.95,-11],ushastik:[86,204,1,-8]
};
var glossyEarlyUID=0;
function glossyEarlyArt(kind,id,layer,u){
 function grad(name,light,mid,dark){return '<defs><linearGradient id="'+u+name+'" x2="24%" y2="100%"><stop stop-color="'+light+'"/><stop offset=".52" stop-color="'+mid+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient></defs>'}
 function p(d,fill,stroke,w){return '<path d="'+d+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"':'')+'/>'}
 function paint(name){return 'url(#'+u+name+')'}
 if(id==='star-brooch'&&layer==='front'){
   return grad('gold','#fff6c1','#e9b65d','#9c6238')+grad('mint','#e9fff0','#84dec0','#3d9b8e')+
     p('M0-20 L6.5-7.5 20-5.8 10.1 3.8 12.6 17.4 0 11.1-12.6 17.4-10.1 3.8-20-5.8-6.5-7.5Z',paint('gold'),'#785145',2.4)+
     p('M0-13.4 L4.5-4.9 13.5-3.6 6.7 2.8 8.4 11.5 0 7.3-8.4 11.5-6.7 2.8-13.5-3.6-4.5-4.9Z',paint('mint'),'#9c815d',.9)+
     p('M-3.7-5 Q-1.6-9 .7-9 M-10-2 L-6-2','none','#f8fff2',1.45);
 }
 return '';
}
function glossyEarlyFit(kind,id){
 return GLOSSY_BROOCH_FIT[kind]||GLOSSY_BROOCH_FIT.fluff;
}
function glossyEarlyAnchor140(kind,id){var f=glossyEarlyFit(kind,id);return [f[0]*GLOSSY_ACC_SCALE,f[1]*GLOSSY_ACC_SCALE,f[2],f[3]]}
function glossyEarlyClothes(kind,it){
 var layer='front';
 if(!it)return '';
 var art=glossyEarlyArt(kind,it.id,layer,'gl-early-'+(++glossyEarlyUID)+'-');if(!art)return '';
 var f=glossyEarlyFit(kind,it.id),n=function(x){return Math.round(x*100)/100};
 var size=f[2]*(it.s==null?1:it.s);
 return '<g class="gl-acc gl-early gl-early-'+layer+'" data-acc="'+it.id+'"><g transform="scale('+GLOSSY_ACC_SCALE+')"><g data-fit="'+it.id+'" transform="translate('+n(f[0]+(it.x||0)*GLOSSY_ACC_INV)+' '+n(f[1]+(it.y||0)*GLOSSY_ACC_INV)+') rotate('+n(f[3]+(it.r||0))+') scale('+n(size)+')">'+art+'</g></g></g>';
}
function glossyEarlyIcon(kind,id){var u='gl-early-'+(++glossyEarlyUID)+'-',art=glossyEarlyArt(kind,id,'back',u)+glossyEarlyArt(kind,id,'front',u),box='-25 -25 50 50';return art?'<svg viewBox="'+box+'" aria-hidden="true">'+art+'</svg>':''}

/* Same orbit in two depth layers; the motion and depth switch share one clock. */
function glossyOrbitShape(){
 return '<circle r="9" fill="#ffda91" opacity=".17"/><circle r="6" fill="#ffe1a0" opacity=".27"/>'+
  '<path d="M0-6.4Q1.5-2.2 6.4 0Q1.5 2.2 0 6.4Q-1.5 2.2-6.4 0Q-1.5-2.2 0-6.4Z" fill="#ffe09a" stroke="#fff1ba" stroke-width=".55"/>'+
  '<path d="M0-3.1Q.6-1 3.1 0Q.6 1 0 3.1Q-.6 1-3.1 0Q-.6-1 0-3.1Z" fill="#fffdf3"/>'+
  '<circle cx="-8" cy="3" r="1.1" fill="#fff2b0" opacity=".76"/><circle cx="7.5" cy="-4.8" r=".75" fill="#fff8d2" opacity=".55"/>';
}
function glossyOrbitStar(layer){return '<g class="pet-orbit pet-orbit-'+layer+'" aria-hidden="true">'+glossyOrbitShape()+'</g>'}
function glossyOrbitIcon(){return '<svg viewBox="-12 -12 24 24" aria-hidden="true">'+glossyOrbitShape()+'</svg>'}

// A companion effect, separate from the outfit limit and from the level-seven star.
var FIREFLY_COLORS={
  mint:['Мятный','#8ef7cf','#34b891','#e5fff5'],honey:['Медовый','#ffe894','#eea54a','#fff8ce'],
  pink:['Розовый','#ffabdf','#d767ad','#fff0f8'],blue:['Голубой','#9ecfff','#5088df','#f2faff']
};
var glossyFireflyUID=0;
function fireflyColor(id){return Object.prototype.hasOwnProperty.call(FIREFLY_COLORS,id)?id:'mint'}
function glossyFireflyShape(id){
 var c=FIREFLY_COLORS[fireflyColor(id)],u=String(++glossyFireflyUID);
 var art=`<defs><radialGradient id="bulb-UID" cx=".28" cy=".29" r=".75"><stop stop-color="var(--core)"/><stop offset=".52" stop-color="var(--shine)"/><stop offset="1" stop-color="var(--shade)"/></radialGradient>
<linearGradient id="shell-UID" x2=".85" y2="1"><stop stop-color="#b58bd9"/><stop offset=".65" stop-color="#624883"/><stop offset="1" stop-color="#3a2a57"/></linearGradient>
<linearGradient id="glass-UID" x2=".4" y2="1"><stop stop-color="#fff5ff" stop-opacity=".95"/><stop offset=".5" stop-color="#d8bbf4" stop-opacity=".8"/><stop offset="1" stop-color="#9adadd" stop-opacity=".7"/></linearGradient></defs>
<g class="firefly-wing-l"><path d="M32 27C21 29 5 25 6 16c1-8 15-6 26 11Z" fill="url(#glass-UID)" stroke="#f4dcff" stroke-width="1.25"/><path d="M11 17c5-3 13 1 17 6" fill="none" stroke="#fff9ff" stroke-width="1.05" stroke-linecap="round"/></g>
<g class="firefly-wing-r"><path d="M33 25C27 16 26 3 35 4c9 1 7 11-2 21Z" fill="url(#glass-UID)" stroke="#f4dcff" stroke-width="1.25"/><path d="M35 8c5 1 3 7 0 10" fill="none" stroke="#fff9ff" stroke-width="1.05" stroke-linecap="round"/></g>
<path d="M36 25c-8-4-21 2-23 13-2 8 6 13 14 9 10-4 14-14 9-22Z" fill="url(#bulb-UID)" stroke="var(--shade)" stroke-width="1.5"/><path d="M17 37c1-3 5-6 8-7" fill="none" stroke="var(--core)" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>
<path d="M30 31c-1-2-2-4-2-6m-2 18c5-2 8-7 9-11" fill="none" stroke="var(--shade)" stroke-width="1.4" opacity=".5" stroke-linecap="round"/>
<path d="M28 34c-2-4 0-9 5-12l6 3-3 7c-3 4-6 4-8 2Z" fill="url(#shell-UID)" stroke="#403052" stroke-width="1.3"/>
<path d="M41 17c2-5 4-6 7-6m0 8c3-4 6-4 8-3" stroke="#664479" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="48" cy="11" r="1.4" fill="var(--shine)"/><circle cx="56" cy="16" r="1.4" fill="var(--shine)"/>
<ellipse cx="42" cy="24" rx="10" ry="8" transform="rotate(-25 42 24)" fill="url(#shell-UID)" stroke="#3b2851" stroke-width="1.35"/>
<circle cx="45" cy="23" r="1.7" fill="#211530"/><circle cx="45.4" cy="22.4" r=".59" fill="#fff"/><path d="M47 26q2 .5 2-1" fill="none" stroke="#241934" stroke-width=".8" stroke-linecap="round"/>`;
 return '<g style="--shine:'+c[1]+';--shade:'+c[2]+';--core:'+c[3]+'">'+
  '<ellipse cx="22" cy="38" rx="19" ry="15" fill="'+c[1]+'" opacity=".15"/>'+art.replace(/UID/g,u)+'</g>';
}
function glossyFirefly(id){return '<g class="pet-firefly" data-firefly-color="'+fireflyColor(id)+'" aria-hidden="true"><g transform="scale(.56) translate(-30 -27)">'+glossyFireflyShape(id)+'</g></g>'}
function glossyFireflyIcon(id){return '<svg viewBox="1 1 57 53" aria-hidden="true">'+glossyFireflyShape(id)+'</svg>'}
