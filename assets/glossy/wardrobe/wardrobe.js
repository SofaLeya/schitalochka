/* Glossy wardrobe v4 — materials, fit, renderer */
var GLOSSY_ACC_MATERIALS={"bow":{"type":"head","name":"Бантик","width":78,"anchor":0.74,"w":300,"h":232},"flower":{"type":"head","name":"Цветок","width":66,"anchor":0.76,"w":300,"h":273},"coin":{"type":"head","name":"Монетка","width":52,"anchor":0.78,"dynamicCurrency":true,"w":292,"h":300},"party":{"type":"head","name":"Колпак","width":62,"anchor":0.91,"w":242,"h":300},"halo":{"type":"head","name":"Нимб","width":90,"anchor":0.87,"w":300,"h":120},"chef":{"type":"head","name":"Повар","width":81,"anchor":0.93,"w":300,"h":248},"top":{"type":"head","name":"Цилиндр","width":82,"anchor":0.93,"w":300,"h":259},"witch":{"type":"head","name":"Ведьма","width":94,"anchor":0.91,"w":300,"h":269},"crown":{"type":"head","name":"Корона","width":82,"anchor":0.92,"w":300,"h":268},"santa":{"type":"head","name":"Зимняя","width":84,"anchor":0.94,"w":300,"h":219},"round":{"type":"face","name":"Круглые","rim":"#b77a65","tint":"#f2dbc6","alpha":0.06,"w":294,"h":300},"mask":{"type":"face","name":"Шпион","rim":"#3f2a59","tint":"#372d48","alpha":0.1,"render":"domino-svg"},"sun":{"type":"face","name":"Солнечные","rim":"#44434e","tint":"#302d49","alpha":0.31,"w":300,"h":213},"d3":{"type":"face","name":"3D","rim":"#eadac8","tint":"#15cfee","alpha":0.36,"w":300,"h":198},"heart":{"type":"face","name":"Сердечки","rim":"#d76f91","tint":"#dd6896","alpha":0.14,"w":300,"h":261},"star":{"type":"face","name":"Звёзды","rim":"#d5a74a","tint":"#ffcf69","alpha":0.14,"w":300,"h":270},"moon-beret":{"type":"head","name":"Лунный берет","width":104,"anchor":0.88,"w":300,"h":155,"asset":"moon-beret.svg"},"cloud-cap":{"type":"head","name":"Тучка","width":100,"anchor":0.87,"w":300,"h":170,"asset":"cloud-cap.svg"},"dragon-cap":{"type":"head","name":"Шапка дракончика","width":99,"anchor":0.94,"w":300,"h":175,"asset":"dragon-cap.svg"}};
var GLOSSY_FIT={"fluff":{"name":"Мохнатик","hat":[151,75,0.93,-3],"pin":[101,83,0.73,-17],"pin2":[222,87,0.73,15],"eyes":[[195,136,51,46,7,1]],"base":"horns"},"skelf":{"name":"Скелетесса","hat":[158,41,0.69,2],"pin":[111,73,0.62,-14],"pin2":[212,71,0.62,13],"eyes":[[166,127,23,22,-9,1],[221,117,15,20,-11,0.8]],"base":"crown"},"octopus":{"name":"Осьминожка","hat":[157,43,0.91,0],"pin":[104,61,0.72,-15],"pin2":[203,62,0.72,13],"eyes":[[141,134,30,31,9,1],[230,125,17,25,-9,0.84]]},"listik":{"name":"Листик","hat":[164,103,0.81,0],"pin":[115,104,0.7,-15],"pin2":[218,106,0.7,13],"eyes":[[132,143,23,25,11,1],[225,143,18,24,-10,0.9]],"base":"sprout"},"puff":{"name":"Пушистик","hat":[157,93,0.88,2],"pin":[107,97,0.71,-16],"pin2":[226,94,0.71,15],"eyes":[[144,155,33,32,5,1],[234,149,20,30,-12,0.85]],"base":"horns"},"slime":{"name":"Слизень","hat":[158,61,0.74,0],"pin":[111,105,0.65,-19],"pin2":[215,108,0.65,19],"eyes":[[185,156,53,48,-10,1]],"base":"droplet"},"frog":{"name":"Лягушонок","hat":[166,96,0.72,0],"pin":[79,91,0.59,-12],"pin2":[242,86,0.58,12],"eyes":[[111,106,35,34,-8,1],[232,104,30,34,-11,1]],"base":"wide"},"duck":{"name":"Утёнок","hat":[164,72,0.77,-4],"pin":[119,82,0.63,-15],"pin2":[216,85,0.63,14],"eyes":[[134,132,27,27,9,1],[209,126,22,28,-15,0.93]],"base":"tuft"},"rat":{"name":"Крыска","hat":[152,89,0.68,-7],"pin":[111,96,0.61,-18],"pin2":[178,76,0.57,10],"eyes":[[167,105,19,18,-8,1],[209,91,7,9,-23,0.49]],"base":"ears"},"mouse":{"name":"Мышка","hat":[166,77,0.77,-3],"pin":[109,94,0.67,-15],"pin2":[240,76,0.66,15],"eyes":[[165,114,24,21,6,1],[224,109,14,18,-17,0.72]],"base":"ears"},"cat":{"name":"Котик","hat":[183,77,0.78,-7],"pin":[123,100,0.65,-14],"pin2":[229,79,0.59,14],"eyes":[[177,128,30,29,9,1],[252,114,15,24,-20,0.75]],"base":"ears"},"skel":{"name":"Скелетон","hat":[171,39,0.71,0],"pin":[133,60,0.63,-14],"pin2":[213,66,0.62,14],"eyes":[[142,118,22,25,9,1],[212,115,17,21,-4,0.92]],"base":"hood"},"straw":{"name":"Клубничка","hat":[166,68,0.72,2],"pin":[102,84,0.62,-15],"pin2":[232,92,0.62,15],"eyes":[[154,172,29,30,11,1],[248,156,14,25,-11,0.74]],"base":"crown"},"cher":{"name":"Вишенка","hat":[155,141,0.66,-3],"pin":[131,146,0.58,-16],"pin2":[236,145,0.58,15],"eyes":[[88,201,23,22,6,1],[156,196,10,19,-13,0.72],[215,198,23,22,8,1],[275,189,12,19,-18,0.72]],"base":"pair"},"rozhastik":{"name":"Рожастик","hat":[137,107,0.69,0],"pin":[86,117,0.59,-16],"pin2":[203,116,0.6,17],"eyes":[[63,160,20,20,8,1],[136,162,20,21,3,1]],"base":"horns"},"one_eye":{"name":"Одноглазик","hat":[165,82,0.81,-3],"pin":[114,111,0.67,-14],"pin2":[225,108,0.68,15],"eyes":[[181,146,52,47,10,1]]},"tonguey":{"name":"Языкастик","hat":[137,111,0.73,-12],"pin":[88,146,0.58,-16],"pin2":[177,120,0.57,12],"eyes":[[48,184,18,18,-10,0.82],[138,193,25,18,8,1]],"base":"spikes"},"puhlik":{"name":"Пухлик","hat":[165,91,0.85,0],"pin":[111,116,0.67,-13],"pin2":[226,110,0.65,13],"eyes":[[129,151,23,28,8,1],[220,151,21,26,-8,0.9]],"base":"horns"},"rozhok":{"name":"Рожок","hat":[164,108,0.79,1],"pin":[114,116,0.63,-16],"pin2":[226,115,0.62,16],"eyes":[[137,159,31,33,7,1],[223,155,21,31,-13,0.85]],"base":"horns"},"ushastik":{"name":"Ушастик","hat":[150,121,0.75,2],"pin":[99,121,0.69,-13],"pin2":[217,124,0.67,16],"eyes":[[97,156,21,25,11,1],[184,158,22,25,-8,0.94]],"base":"tuft"}};
/* Reference renderer: positions in the glossy sprites' 320×320 space, anatomy from fit-data.json. */
function makeGlossyWardrobe(materials,src){
 const MINI=new Set(['bow','flower','coin']);
 const FACES=new Set(Object.keys(materials).filter(k=>materials[k].type==='face'));
 const n=x=>Math.round(x*100)/100;
 let uid=0;
 function image(id,x,y,w,h,attrs=''){
  return '<image href="'+src(id)+'" x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" preserveAspectRatio="none" '+attrs+'/>';
 }
 function spy(model){
  const eyes=model.eyes, groups=eyes.length===4?[eyes.slice(0,2),eyes.slice(2)]:[eyes];
  return groups.map(group=>{
   const l=group[0],r=group[group.length-1],pair=group.length===2, mx=(l[0]+r[0])/2,my=(l[1]+r[1])/2;
   const nearL=(l[5]||1)>=.86,nearR=(r[5]||1)>=.86;
   const el=l[0]-l[2]-(nearL?12:6),er=r[0]+r[2]+(nearR?12:6);
   const ul=l[1]-l[3]-8,ur=r[1]-r[3]-8,ll=l[1]+l[3]+7,lr=r[1]+r[3]+7;
   const mo=n(my-(pair?9:l[3]+8)),mb=n(my+(pair?9:l[3]+8));
   const a=pair?Math.max(l[0]+l[2]*.75,mx-8):l[0],z=pair?Math.min(r[0]-r[2]*.75,mx+8):r[0];
   const p=(x,y)=>n(x)+' '+n(y);
   const path='M'+p(el,l[1]-4)+' C'+p(el+1,ul+3)+' '+p(l[0]-l[2]*.58,ul)+' '+p(l[0],ul)+
    ' C'+p(a,ul)+' '+p(mx-3,Number(mo)-3)+' '+p(mx,mo)+
    ' C'+p(mx+3,Number(mo)-3)+' '+p(z,ur)+' '+p(r[0],ur)+
    ' C'+p(r[0]+r[2]*.58,ur)+' '+p(er-1,ur+3)+' '+p(er,r[1]-4)+
    ' C'+p(er,lr-4)+' '+p(r[0]+r[2]*.61,lr)+' '+p(r[0],lr)+
    ' C'+p(z,lr)+' '+p(mx+3,Number(mb)+2)+' '+p(mx,mb)+
    ' C'+p(mx-3,Number(mb)+2)+' '+p(a,ll)+' '+p(l[0],ll)+
    ' C'+p(l[0]-l[2]*.61,ll)+' '+p(el,ll-4)+' '+p(el,l[1]-4)+' Z';
   const holes=group.map(([cx,cy,rx,ry,ang=0,vis=1])=>{
    let xx=rx+(vis<.7?1.5:2.5),yy=ry+2.5;
    if(pair)xx=Math.min(xx,Math.max(7,(r[0]-l[0])/2-2));
    const a=ang*Math.PI/180,u=xx*Math.cos(a),v=xx*Math.sin(a);
    return ' M'+p(cx-u,cy-v)+'A'+p(xx,yy)+' '+ang+' 0 1 '+p(cx+u,cy+v)+'A'+p(xx,yy)+' '+ang+' 0 1 '+p(cx-u,cy-v)+'Z';
   }).join('');
   const id='domino-mask-'+(++uid);
   return '<g data-domino="mask"><defs><linearGradient id="'+id+'" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#6f547e"/><stop offset=".46" stop-color="#392445"/><stop offset="1" stop-color="#24192e"/></linearGradient></defs>'+
    '<path d="'+path+holes+'" fill="url(#'+id+')" fill-rule="evenodd" stroke="#271835" stroke-width="1.7" stroke-linejoin="round"/>'+
    '<path d="M'+p(el+4,l[1]-8)+'Q'+p(el+8,ul+4)+' '+p(l[0]-3,ul+2)+'" fill="none" stroke="#e0bfea" stroke-opacity=".35" stroke-linecap="round" stroke-width="1.8"/></g>';
  }).join('');
 }
 function glass(id,model){
  if(id==='mask')return spy(model);
  const eyes=model.eyes, groups=eyes.length===4?[eyes.slice(0,2),eyes.slice(2)]:[eyes];
  const m=materials[id],base=++uid;
  const shape=(e,i,pair)=>{const [cx,cy,a,b,angle=0,vis=1]=e;
   const amp=id==='d3'?1.13:id==='star'?1.32:id==='heart'?1.18:1.075;
   const pad=vis>=.9?9:vis>=.7?5:3;
   let w=Math.max(12,(2*a+pad)*amp),h=Math.max(12,(2*b+pad)*amp);
   if(id==='d3')h*=.93;
   const x=cx-w/2,y=cy-h/2,elR=w*(id==='star'?.26:id==='heart'?.31:.37),elY=h*(id==='star'?.25:id==='heart'?.32:.36);
   let tint='';
   if(id==='d3'&&eyes.length===1){
    const c='lensglass-'+base+'-'+i;tint='<clipPath id="'+c+'"><rect x="'+n(cx-elR)+'" y="'+n(cy-elY)+'" width="'+n(elR*2)+'" height="'+n(elY*2)+'" rx="8"/></clipPath><g clip-path="url(#'+c+')" opacity="'+m.alpha+'"><path d="M'+n(cx-elR)+' '+n(cy-elY)+'h'+n(elR)+'v'+n(elY*2)+'h'+n(-elR)+'Z" fill="#ff426c"/><path d="M'+n(cx)+' '+n(cy-elY)+'h'+n(elR)+'v'+n(elY*2)+'h'+n(-elR)+'Z" fill="'+m.tint+'"/></g>';
   }else if(id==='d3'){
    tint='<rect x="'+n(cx-elR)+'" y="'+n(cy-elY)+'" width="'+n(elR*2)+'" height="'+n(elY*2)+'" rx="7" fill="'+(i%2?m.tint:'#ff426c')+'" opacity="'+m.alpha+'"/>';
   }else if(m.alpha){
    tint='<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+n(elR)+'" ry="'+n(elY)+'" fill="'+m.tint+'" opacity="'+m.alpha+'"/>';
   }
   const aRim=image(id,x,y,w,h);
   return {cx,cy,w,h,vis,content:'<g data-lens="'+i+'" transform="rotate('+n(angle)+' '+n(cx)+' '+n(cy)+')">'+tint+aRim+'</g>'};
  };
  return groups.map((group,g)=>{
   const lenses=group.map((e,i)=>shape(e,2*g+i,group.length===2)), L=lenses[0],R=lenses[lenses.length-1], y=(L.cy+R.cy)/2;
   let p='';
   if(group.length>1){
    const innerA=L.cx+L.w*.43,innerB=R.cx-R.w*.43;
    if(L.vis>=.87)p+='M'+n(L.cx-L.w*.43)+' '+n(L.cy-1)+'l-5 -2 ';
    if(R.vis>=.87)p+='M'+n(R.cx+R.w*.43)+' '+n(R.cy-1)+'l5 -2 ';
    if(innerA<innerB)p+=' M'+n(innerA)+' '+n(L.cy-1)+'Q'+n((innerA+innerB)/2)+' '+n(y-5)+' '+n(innerB)+' '+n(R.cy-1);
   }
   return '<path d="'+p+'" stroke="'+m.rim+'" stroke-width="'+(id==='d3'?4.7:3.8)+'" stroke-linecap="round" fill="none"/><path d="'+p+'" stroke="#fff6ec" stroke-opacity="'+(id==='d3'?'.35':'.29')+'" stroke-width="1.2" fill="none"/>'+lenses.map(e=>e.content).join('');
  }).join('');
 }
 function render(model,id,options={}){
  const m=materials[id];if(!m||!model)return '';
  const {pinIndex=0,dx=0,dy=0,scale=1,rotation=0,currency='₽'}=options;
  if(m.type==='face'){
   const xs=model.eyes.map(x=>x[0]),ys=model.eyes.map(x=>x[1]), x=xs.reduce((a,b)=>a+b)/xs.length,y=ys.reduce((a,b)=>a+b)/ys.length;
   return '<g data-fit="'+id+'" transform="translate('+n(x+dx)+' '+n(y+dy)+') rotate('+n(rotation)+') scale('+n(scale)+') translate('+n(-x)+' '+n(-y)+')">'+glass(id,model)+'</g>';
  }
  let [x,y,s,r]=(MINI.has(id)?(pinIndex%2&&model.pin2||model.pin):model.hat);
  if(id==='halo')y-=12;
  if(model.base==='pair'&&id==='halo'){x=164;y=68;}
  if(model.base==='sprout'&&id==='halo')y=52;
  if(model.base==='pair'&&!MINI.has(id)&&id!=='halo'){x=122;y=150;s*=.9;}
  if(model.base==='crown'&&!MINI.has(id)&&id!=='halo')s*=.93;
  const width=m.width*s*scale,height=width*m.h/m.w;
  let art=image(id,-width/2,-height*m.anchor,width,height);
  if(m.dynamicCurrency){
   const sym=/^[\p{Sc}¤]$/u.test(currency)?currency:'¤';
   art+='<text x="0" y="'+n(height*(.5-m.anchor))+'" fill="#774515" font-size="'+n(width*.38)+'" font-weight="800" dominant-baseline="central" text-anchor="middle" font-family="system-ui,sans-serif">'+sym+'</text>';
  }
  return '<g data-fit="'+id+'" transform="translate('+n(x+dx)+' '+n(y+dy)+') rotate('+n(r+rotation)+')">'+art+'</g>';
 }
 return {render,MINI,FACES};
}


var GLOSSY_WARDROBE_BASE='assets/glossy/wardrobe/';
function glossyWardrobeSrc(id){
  if(id==='mask')return GLOSSY_WARDROBE_BASE+'mask.svg';
  return GLOSSY_WARDROBE_BASE+(GLOSSY_ACC_MATERIALS[id]?.asset||id+'.webp');
}
var GLOSSY_WARDROBE=makeGlossyWardrobe(GLOSSY_ACC_MATERIALS,glossyWardrobeSrc);
var GLOSSY_ACC_SCALE=140/320;
var GLOSSY_ACC_INV=320/140;
function glossyFitModel(kind){return GLOSSY_FIT[kind]||GLOSSY_FIT.fluff}
function glossyHeadAnchor140(kind,hd){
  var m=glossyFitModel(kind),pt=(hd==='bow'||hd==='flower'||hd==='coin')?(m.pin||m.hat):m.hat;
  return [pt[0]*GLOSSY_ACC_SCALE,pt[1]*GLOSSY_ACC_SCALE,pt[2],pt[3]||0];
}
function glossyEyeCenter140(kind){
  var eyes=glossyFitModel(kind).eyes||[[160,160,20,20,0,1]],sx=0,sy=0,i;
  for(i=0;i<eyes.length;i++){sx+=eyes[i][0];sy+=eyes[i][1]}
  return [sx/eyes.length*GLOSSY_ACC_SCALE,sy/eyes.length*GLOSSY_ACC_SCALE];
}
function glossyAccMarkup(kind,it,opts){
  opts=opts||{};
  var w=GLOSSY_WARDROBE,model=glossyFitModel(kind);
  if(!w||!model||!it||!it.id||!GLOSSY_ACC_MATERIALS[it.id])return '';
  var html=w.render(model,it.id,{
    dx:(it.x||0)*GLOSSY_ACC_INV,
    dy:(it.y||0)*GLOSSY_ACC_INV,
    scale:it.s==null?1:it.s,
    rotation:it.r||0,
    currency:opts.currency||'₽',
    pinIndex:opts.pinIndex||0
  });
  if(!html)return '';
  var cls=GLOSSY_ACC_MATERIALS[it.id].type==='face'?'gl-acc gl-face':'gl-acc gl-head';
  return '<g class="'+cls+'" data-acc="'+it.id+'"><g transform="scale('+GLOSSY_ACC_SCALE+')">'+html+'</g></g>';
}
