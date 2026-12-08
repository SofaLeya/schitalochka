/* Each row: neck x/y, fit scale, scarf tilt, tuft x/y, shape, highlight/shadow. */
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
var GLOSSY_EARLY_HAIR={
 curl:['M-26 5 C-26-10-11-15-9-24 C-6-36 11-40 20-30 C28-20 18-11 9-16 C19-17 16-25 9-23 C2-22-3-10 5-6 C13-6 21-4 26 5 C9 13-11 12-26 5Z','M-16 2 Q-13-9-3-14 Q1-27 12-29'],
 sweep:['M-27 5 C-30-10-18-22-5-25 Q7-27 20-34 Q22-24 13-15 Q23-15 26-9 Q24 10 5 10 Q-10 13-27 5Z','M-17 2 Q-11-15 12-23'],
 drop:['M-22 6 C-25-10-7-13-2-34 C17-30 26-11 25 3 C17 14-13 18-22 6Z','M-13 2 Q0-3 3-20'],
 side:['M-26 5 C-25-11-11-22 7-24 Q23-26 30-17 Q17-18 17-11 Q22-8 26-8 Q16 10 2 7 Q-13 12-26 5Z','M-14 3 Q-4-16 19-17'],
 split:['M-25 5 C-29-8-19-20-19-27 Q-4-26 2-17 Q8-28 15-33 Q27-22 26-5 Q22 11 2 10 Q-13 14-25 5Z','M-16 2 Q-14-10-13-16 M7 4 Q12-8 15-21'],
 crest:['M-26 5 C-25-4-21-10-12-13 Q-15-25-9-31 Q0-28 2-19 Q4-36 15-39 Q17-28 13-19 Q23-27 29-19 Q24-10 20-6 Q17 14-26 5Z','M-18 3 Q-4 0 2-9 M8-10 Q12-18 13-27'],
 leaf:['M-24 6 C-28-2-22-16-13-23 Q-5-19 0-13 Q3-29 19-32 C29-28 28-11 18 2 Q8 15-24 6Z','M-14 4 Q-16-4-15-12 M4 3 Q8-13 18-23']
};
// Extra spread is behind the wide bodies only; clasp and feet stay unchanged.
var GLOSSY_CAPE_SPREAD={fluff:1.16,puff:1.30,slime:1.48,mouse:1.23,frog:1.35,duck:1.23,straw:1.14,octopus:1.27,listik:1.50,one_eye:1.22,puhlik:1.33,rozhok:1.24,ushastik:1.36};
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
 if(id==='neck-scarf'&&layer==='front'){
   var side=kind==='octopus'||kind==='cher'||kind==='tonguey';
   var fold=side?'<g transform="scale(.86) rotate(-8)">':'<g>';
   return fold+grad('s','#d9ffed','#8adbbc','#4ead92')+
     p('M-42-13 Q-15 2 6 0 Q28-1 42-11 C38 3 29 11 21 21 Q10 37-1 42 Q-7 45-14 40 Q-27 31-37 16 Q-43 5-42-13Z',paint('s'),'#428d78',2.2)+
     p('M-40-10 Q-20 1 4 1 Q26 1 39-9 Q36 2 27 7 Q2 16-23 8 Q-35 3-40-10Z','#9ae1c5','',0)+
     p('M-30 6 Q-25 16-16 20 M-23 22 Q-16 33-5 38 Q4 35 13 27','none','#defbed',1.8)+
     p('M4 13l1.9 4.7 5 .4-3.8 3.2 1.2 5-4.3-2.7-4.3 2.7 1.2-5-3.8-3.2 5-.4Z','#fff2c2','#68a790',.85)+'</g>';
 }
 if(id==='velvet-cape'&&layer==='back'){
   return '<g class="gl-cape-fold">'+grad('c','#a674dd','#5e2e8a','#301747')+p('M-31-17 C-62-27-91-18-105 12 Q-115 30-126 43 Q-101 56-77 43 Q-47 55-22 42 Q9 48 33 41 Q71 55 95 39 Q120 47 129 25 Q112 14 106-2 C94-25 55-28 32-17 Z',paint('c'),'#38204c',3)+p('M-39-13 Q-90-12-114 39 Q-105 42-99 39 Q-81 3-39-13Z M45-12 Q94-15 119 27 Q112 37 108 33 Q91 3 45-12Z','#c597f0','',0)+p('M-115 46Q-96 48-77 42m171-3Q118 43 124 29','none','#eab7b4',2)+'</g>';
 }
 if(id==='velvet-cape'&&layer==='front'){
   return '<g transform="translate(13 -2)">'+grad('f','#fff2ab','#e9a750','#ad622f')+p('M16-8 Q29-26 40-22 L50-13 Q37-9 21 3Z','#69408d','#412452',2)+p('M31-13l9-4 7 5-4 10-10 2-6-6Z',paint('f'),'#8e5c34',1.5)+p('M33-11l5-3','none','#fffbcf',2)+'</g>';
 }
 return '';
}
function glossyEarlyFit(kind,id){
 var f=GLOSSY_EARLY_FIT[kind]||GLOSSY_EARLY_FIT.fluff,model=glossyFitModel(kind);
 if(id==='pet-hair')return [f[4],f[5],model.hat[2],model.hat[3]];
 if(id==='velvet-cape'){
   if(kind==='octopus')return [154,183,1.03,0];
   if(kind==='cher')return [171,228,1.1,0];
   return [f[0],f[1],f[2],f[3]*.28];
 }
 return f.slice(0,4);
}
function glossyEarlyAnchor140(kind,id){var f=glossyEarlyFit(kind,id);return [f[0]*GLOSSY_ACC_SCALE,f[1]*GLOSSY_ACC_SCALE,f[2],f[3]]}
function glossyEarlyClothes(kind,it,layer){
 if(!it)return '';
 var art=glossyEarlyArt(kind,it.id,layer,'gl-early-'+(++glossyEarlyUID)+'-');if(!art)return '';
 var f=glossyEarlyFit(kind,it.id),n=function(x){return Math.round(x*100)/100};
 var spread=it.id==='velvet-cape'&&layer==='back'?(GLOSSY_CAPE_SPREAD[kind]||1):1,size=f[2]*(it.s==null?1:it.s);
 return '<g class="gl-acc gl-early gl-early-'+layer+'" data-acc="'+it.id+'"><g transform="scale('+GLOSSY_ACC_SCALE+')"><g data-fit="'+it.id+'" transform="translate('+n(f[0]+(it.x||0)*GLOSSY_ACC_INV)+' '+n(f[1]+(it.y||0)*GLOSSY_ACC_INV)+') rotate('+n(f[3]+(it.r||0))+') scale('+n(size*spread)+' '+n(size)+')">'+art+'</g></g></g>';
}
function glossyEarlyIcon(kind,id){var u='gl-early-'+(++glossyEarlyUID)+'-',art=glossyEarlyArt(kind,id,'back',u)+glossyEarlyArt(kind,id,'front',u),box=id==='velvet-cape'?'-120 -31 245 90':id==='pet-hair'?'-36 -45 72 65':'-47 -19 94 68';return art?'<svg viewBox="'+box+'" aria-hidden="true">'+art+'</svg>':''}
