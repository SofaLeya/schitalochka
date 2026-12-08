/* Each row: neck x/y, fit scale, cape tilt, tuft x/y, shape, highlight/shadow. */
var GLOSSY_EARLY_FIT={
 fluff:[157,213,1.04,-9,153,75,'curl','#d4b8ff','#843ed2'],puff:[165,217,.91,8,157,96,'sweep','#ffb9e8','#dd479d'],
 slime:[152,226,.87,-8,158,76,'drop','#e6ff81','#62a22b'],rat:[166,174,.65,-12,140,91,'side','#eab8f0','#7e3a8b'],
 mouse:[154,181,.74,-9,167,81,'split','#f4e3e3','#ad8299'],frog:[161,168,1.02,0,168,88,'sweep','#e7ff83','#79b837'],
 duck:[166,202,.93,6,163,75,'crest','#ffe996','#e9a326'],cat:[176,191,.78,-11,185,83,'side','#ffdc9b','#d77d50'],
 skel:[173,199,.59,0,171,54,'split','#fff4ba','#cfa064'],skelf:[168,199,.64,-4,161,53,'curl','#e9b5ff','#993cc9'],
 straw:[154,229,.91,5,172,78,'leaf','#dbf975','#6ca931'],cher:[188,232,.62,14,145,145,'split','#ffacbb','#dd314d'],
 octopus:[79,178,.82,-21,159,55,'curl','#f3acff','#a344c8'],listik:[159,211,.87,3,166,107,'leaf','#e1ff80','#68b842'],
 rozhastik:[112,211,.98,-10,137,109,'split','#ffcedc','#dc6790'],one_eye:[157,216,.98,-8,164,92,'sweep','#e1f3ff','#809dd5'],
 tonguey:[173,221,.76,9,134,116,'crest','#ffecd5','#ce9876'],puhlik:[166,217,.92,8,168,96,'curl','#e7c7ff','#9276ce'],
 rozhok:[157,219,1,7,164,112,'drop','#ebff9d','#8cb839'],ushastik:[157,209,.96,-5,151,121,'leaf','#e7ff96','#71b53e']
};
// Pin sits off-centre on a stable shoulder or side patch, away from the face.
var GLOSSY_BROOCH_FIT={
 fluff:[84,204,1.02,-13],puff:[88,206,1,-9],slime:[76,203,1.04,-10],rat:[174,184,.74,-14],
 mouse:[130,203,.81,-9],frog:[85,190,.93,-10],duck:[119,207,.94,-12],cat:[177,214,.88,-10],
 skel:[139,199,.77,-14],skelf:[142,204,.76,-10],straw:[94,221,.91,-11],cher:[218,232,.72,13],
 octopus:[79,183,.94,-16],listik:[83,197,.95,-10],rozhastik:[106,206,.92,-13],one_eye:[218,204,.92,10],
 tonguey:[187,222,.86,13],puhlik:[87,202,.97,-10],rozhok:[100,209,.95,-11],ushastik:[86,204,1,-8]
};
var GLOSSY_EARLY_HAIR={
 curl:['M-26 5 C-26-10-11-15-9-24 C-6-36 11-40 20-30 C28-20 18-11 9-16 C19-17 16-25 9-23 C2-22-3-10 5-6 C13-6 21-4 26 5 C9 13-11 12-26 5Z','M-16 2 Q-13-9-3-14 Q1-27 12-29'],
 sweep:['M-27 5 C-30-10-18-22-5-25 Q7-27 20-34 Q22-24 13-15 Q23-15 26-9 Q24 10 5 10 Q-10 13-27 5Z','M-17 2 Q-11-15 12-23'],
 drop:['M-22 6 C-25-10-7-13-2-34 C17-30 26-11 25 3 C17 14-13 18-22 6Z','M-13 2 Q0-3 3-20'],
 side:['M-26 5 C-25-11-11-22 7-24 Q23-26 30-17 Q17-18 17-11 Q22-8 26-8 Q16 10 2 7 Q-13 12-26 5Z','M-14 3 Q-4-16 19-17'],
 split:['M-25 5 C-29-8-19-20-19-27 Q-4-26 2-17 Q8-28 15-33 Q27-22 26-5 Q22 11 2 10 Q-13 14-25 5Z','M-16 2 Q-14-10-13-16 M7 4 Q12-8 15-21'],
 crest:['M-26 5 C-25-4-21-10-12-13 Q-15-25-9-31 Q0-28 2-19 Q4-36 15-39 Q17-28 13-19 Q23-27 29-19 Q24-10 20-6 Q17 14-26 5Z','M-18 3 Q-4 0 2-9 M8-10 Q12-18 13-27'],
 leaf:['M-24 6 C-28-2-22-16-13-23 Q-5-19 0-13 Q3-29 19-32 C29-28 28-11 18 2 Q8 15-24 6Z','M-14 4 Q-16-4-15-12 M4 3 Q8-13 18-23']
};
// x/y is the outer shoulder. The fifth value mirrors just the one-shoulder fabric.
var GLOSSY_CAPE_FIT={
 fluff:[240,209,1.04,1,1],puff:[235,207,1.03,-2,1],slime:[241,210,1.00,0,1],rat:[111,178,.80,4,-1],
 mouse:[112,195,.84,0,-1],frog:[246,198,.98,4,1],duck:[232,205,.90,6,1],cat:[88,209,.94,-5,-1],
 skel:[197,184,.66,2,1],skelf:[192,185,.69,3,1],straw:[228,218,.87,2,1],cher:[66,227,.74,-4,-1],
 octopus:[228,203,1.0,2,1],listik:[241,205,1.00,2,1],rozhastik:[63,212,.94,-3,-1],one_eye:[79,211,1,-2,-1],
 tonguey:[69,217,.84,-5,-1],puhlik:[242,207,.96,2,1],rozhok:[235,207,1.01,3,1],ushastik:[234,206,.92,2,1]
};
var glossyEarlyUID=0;
function glossyEarlyArt(kind,id,layer,u){
 var f=GLOSSY_EARLY_FIT[kind]||GLOSSY_EARLY_FIT.fluff;
 function grad(name,light,mid,dark){return '<defs><linearGradient id="'+u+name+'" x2="24%" y2="100%"><stop stop-color="'+light+'"/><stop offset=".52" stop-color="'+mid+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient></defs>'}
 function p(d,fill,stroke,w){return '<path d="'+d+'" fill="'+fill+'"'+(stroke?' stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"':'')+'/>'}
 function paint(name){return 'url(#'+u+name+')'}
 if(id==='pet-hair'&&layer==='front'){
   var h=GLOSSY_EARLY_HAIR[f[6]];
   return grad('h',f[7],f[8],f[8])+p(h[0],paint('h'),f[8],2.2)+p(h[1],'none',f[7],2.3);
 }
 if(id==='star-brooch'&&layer==='front'){
   return grad('gold','#fff6c1','#e9b65d','#9c6238')+grad('mint','#e9fff0','#84dec0','#3d9b8e')+
     p('M0-20 L6.5-7.5 20-5.8 10.1 3.8 12.6 17.4 0 11.1-12.6 17.4-10.1 3.8-20-5.8-6.5-7.5Z',paint('gold'),'#785145',2.4)+
     p('M0-13.4 L4.5-4.9 13.5-3.6 6.7 2.8 8.4 11.5 0 7.3-8.4 11.5-6.7 2.8-13.5-3.6-4.5-4.9Z',paint('mint'),'#9c815d',.9)+
     p('M-3.7-5 Q-1.6-9 .7-9 M-10-2 L-6-2','none','#f8fff2',1.45);
 }
 if(id==='velvet-cape'&&layer==='back'){
   return '<g class="gl-cape-fold">'+grad('c','#aa80dc','#72469f','#3d255c')+
     p('M-22-9 C-7-20 18-14 32 5 C44 22 49 44 61 61 C52 75 28 80 1 74 C3 53-4 24-22-9Z',paint('c'),'#49305e',2.4)+
     p('M14 3 C28 22 35 51 49 69 L35 73 C26 57 20 31 14 3Z','#b28ad6','',0)+
     p('M-3 19 C7 39 9 55 10 69 M34 24 C43 46 46 57 54 62','none','#ac82cd',2)+
     p('M3 70 Q37 77 57 63','none','#dcc0e7',2.7)+'</g>';
 }
 if(id==='velvet-cape'&&layer==='front'){
   return grad('f','#bc98e5','#9063b8','#593878')+
     p('M-25-8 C-18-15-6-14 5-11 C21-7 28 3 30 16 C33 28 34 39 41 50 C27 50 20 45 13 38 C12 25 7 15-3 10 C-14 8-20 1-25-8Z',paint('f'),'#684787',2.1)+
     p('M-18-7 C-7-8 9-5 16 6 Q23 19 27 33','none','#ead0ef',2.1)+
     p('M-8 4 Q3 8 9 15 Q18 30 19 38','none','#654682',1.45);
 }
 return '';
}
function glossyEarlyFit(kind,id){
 var f=GLOSSY_EARLY_FIT[kind]||GLOSSY_EARLY_FIT.fluff,model=glossyFitModel(kind);
 if(id==='star-brooch')return GLOSSY_BROOCH_FIT[kind]||GLOSSY_BROOCH_FIT.fluff;
 if(id==='pet-hair')return [f[4],f[5],model.hat[2],model.hat[3]];
 if(id==='velvet-cape')return GLOSSY_CAPE_FIT[kind]||GLOSSY_CAPE_FIT.fluff;
 return f.slice(0,4);
}
function glossyEarlyAnchor140(kind,id){var f=glossyEarlyFit(kind,id);return [f[0]*GLOSSY_ACC_SCALE,f[1]*GLOSSY_ACC_SCALE,f[2],f[3]]}
function glossyEarlyClothes(kind,it,layer){
 if(!it)return '';
 var art=glossyEarlyArt(kind,it.id,layer,'gl-early-'+(++glossyEarlyUID)+'-');if(!art)return '';
 var f=glossyEarlyFit(kind,it.id),n=function(x){return Math.round(x*100)/100};
 var side=f[4]===-1?-1:1,size=f[2]*(it.s==null?1:it.s);
 return '<g class="gl-acc gl-early gl-early-'+layer+'" data-acc="'+it.id+'"><g transform="scale('+GLOSSY_ACC_SCALE+')"><g data-fit="'+it.id+'" transform="translate('+n(f[0]+(it.x||0)*GLOSSY_ACC_INV)+' '+n(f[1]+(it.y||0)*GLOSSY_ACC_INV)+') rotate('+n(f[3]+(it.r||0))+') scale('+n(size*side)+' '+n(size)+')">'+art+'</g></g></g>';
}
function glossyEarlyIcon(kind,id){var u='gl-early-'+(++glossyEarlyUID)+'-',art=glossyEarlyArt(kind,id,'back',u)+glossyEarlyArt(kind,id,'front',u),box=id==='velvet-cape'?'-40 -26 105 129':id==='pet-hair'?'-36 -45 72 65':'-25 -25 50 50';return art?'<svg viewBox="'+box+'" aria-hidden="true">'+art+'</svg>':''}
