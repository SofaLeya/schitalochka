/* Extracted from index.html for Magic Edition Stage-1 preview. Do not edit monsters. */
(function(global){
'use strict';
var S = global.MAGIC_PET_STATE || {pet:{kind:'fluff',name:'Копейка',size:'m',bg:'night',bgo:100}};
var SCENE = 'cloud';
function coinS(){return '₽'}
function esc(s){var d=document.createElement('div');d.textContent=s==null?'':String(s);return d.innerHTML}
function petName(){var n=S&&S.pet&&S.pet.name;return n&&String(n).trim()?String(n).trim():'Копейка'}
var MONS=[
 {id:'fluff',name:'Мохнатик',about:'один глаз, рожки, 4 лапки'},
 {id:'puff',name:'Пушистик',about:'розовый, рожки'},
 {id:'slime',name:'Слизень',about:'мятный, один глаз'},
 {id:'rat',name:'Крыска',about:'серый, хвостик'},
 {id:'mouse',name:'Мышка',about:'бежевый, усы'},
 {id:'frog',name:'Лягушонок',about:'зелёный, пятнышки'},
 {id:'duck',name:'Утёнок',about:'жёлтый, хохолок'},
 {id:'cat',name:'Котик',about:'рыжий, полоски'},
 {id:'skel',name:'Скелетон',about:'чёрный, кровь и золото'},
 {id:'skelf',name:'Скелетесса',about:'веночек, фиолет и серебро'},
 {id:'straw',name:'Клубничка',about:'красная, зелёные листики'},
 {id:'cher',name:'Вишенка',about:'бордовая, хвостик с листиком'}
];
function petKind(){var k=S&&S.pet&&S.pet.kind;return MONS.some(function(m){return m.id===k})?k:'fluff'}
function monsVisible(cur){return MONS.filter(function(m){return !m.hidden||m.id===cur})}
/* ---------- цветовая тема под монстрика ---------- */
var PTHEME={puff:{spark:'#ffd5ed',h:330,s:88,h2:345},slime:{spark:'#c1fff0',h:162,s:70,h2:180,la:30},
 rat:{spark:'#47576f',h:215,s:9,h2:210,force:1,gt:30,hl:1,silver:1},fluff:{spark:'#e5c9ff',h:260,s:85,h2:268},mouse:{spark:'#fff0c9',h:30,s:28,h2:20,la:36,hl:1},frog:{spark:'#d4ffb5',h:128,s:62,h2:150,la:30},
 duck:{spark:'#93701d',h:50,s:70,h2:42,la:32,hl:1},cat:{spark:'#ffddb3',h:10,s:70,h2:24,la:40},
 skel:{spark:'#fff2c0',h:350,s:70,h2:42,force:1,gt:20,ov:{accent:'#e6bd45','accent-ink':'#1a0c0e',hero1:'#caa032',hero2:'#f3dc8c',heroink:'#1a0c0e'}},
 skelf:{spark:'#74618f',h:272,s:52,h2:285,force:1,gt:30,ov:{hero1:'#a99bd0',hero2:'#ece7f8',heroink:'#1d1230'}},
 straw:{spark:'#ffc4cf',h:355,s:82,h2:138,force:1,gt:18,ov:{accent:'#ff8d99','accent-ink':'#3a0a10',hero1:'#e8283f',hero2:'#8f1226',heroink:'#ffffff'}},
 cher:{spark:'#ffafc9',h:343,s:78,h2:352,force:1,gt:24,ov:{accent:'#f06a8c','accent-ink':'#2e0814',hero1:'#c0143a',hero2:'#6a0b24',heroink:'#ffffff'}}};
function hsl(h,s,l){return 'hsl('+Math.round(h)+','+Math.round(Math.min(100,s))+'%,'+Math.round(l)+'%)'}
function hslHex(h,s,l){s=Math.min(100,s)/100;l/=100;var a=s*Math.min(l,1-l),f=function(n){var k=(n+h/30)%12,c=l-a*Math.max(-1,Math.min(k-3,9-k,1));return ('0'+Math.round(c*255).toString(16)).slice(-2)};return '%23'+f(0)+f(8)+f(4)}
function petVars(p,dark,graf){
  var h=p.h,s=p.s,h2=p.h2,v;
  if(dark){
    var hero1=p.hl?hsl(h,s*.8,62):hsl(h,s*.8,45),hero2=p.hl?hsl(h2,s*.85,76):hsl(h2,s*.85,60);
    v={bg:hsl(h,s*.75,9),surface:hsl(h,s*.65,17),surface2:hsl(h,s*.65,24),ink:hsl(h,60,96),muted:hsl(h,s*.4+10,78),line:hsl(h,s*.55,31),accent:hsl(h,s+5,72),'accent-ink':hsl(h,50,10),hero1:hero1,hero2:hero2,heroink:p.hl?hsl(h,60,12):'#ffffff',
     grad:'linear-gradient(165deg,'+hsl(h2,s*.7,p.gt||24)+' 0%,'+hsl(h,s*.75,9)+' 50%,'+hsl(h,s*.75,5)+' 100%)',gc:hslHex(h,s+5,72)};
  }else{
    var la=p.la||46;
    v={bg:hsl(h,s,95),surface:'#ffffff',surface2:hsl(h,s*.9,90),ink:hsl(h,60,16),muted:hsl(h,s*.35+8,36),line:hsl(h,s*.7,84),accent:hsl(h,s,la),'accent-ink':'#ffffff',hero1:p.hl?hsl(h,s*.75,62):hsl(h,s,la+2),hero2:p.hl?hsl(h2,s*.85,78):hsl(h2,s,66),heroink:p.hl?hsl(h,60,12):'#ffffff',
     grad:'linear-gradient(165deg,'+hsl(h2,s,97)+' 0%,'+hsl(h,s,95)+' 50%,'+hsl(h,s,90)+' 100%)',gc:hslHex(h,s,la)};
  }
  if(p.ov)for(var q in p.ov)v[q]=p.ov[q];
  v['tile-sparkle']=p.spark||v.heroink;
  var o='';for(var k in v){if(k==='gc')continue;o+='--'+k+':'+v[k]+';'}
  if(graf)o+='--graf:'+graf.replace(/%23[0-9a-fA-F]{6}/g,v.gc)+';';
  return o+(dark?'color-scheme:dark;':'')}
function petThemeCss(graf){
  var css='.cheer[data-pet] body,:root.cheer[data-pet] body{background-image:var(--graf),var(--grad);background-size:360px 520px,100% 100%}';
  Object.keys(PTHEME).forEach(function(k){var p=PTHEME[k],d=petVars(p,true,graf),l=d,sel=':root.cheer[data-pet="'+k+'"]';
    css+=sel+'{'+l+'}@media (prefers-color-scheme: dark){'+sel+':not([data-theme="light"]){'+d+'}}:root[data-theme="dark"].cheer[data-pet="'+k+'"]{'+d+'}';
    if(p.force)css+=':root[data-theme="light"].cheer[data-pet="'+k+'"]{'+d+'}'});
  css+=':root.cheer[data-pet="rat"] .hero,:root.cheer[data-pet="rat"] .tabs .plus{background:linear-gradient(135deg,#8b929c 0%,#eef1f5 38%,#aab1ba 62%,#e4e8ed 100%)}:root.cheer[data-pet="rat"] .tabs .plus{color:#14161a}:root.cheer[data-pet="rat"] .btn:not(.ghost):not(.danger){background:linear-gradient(135deg,#c9ced6,#f3f5f8 50%,#b4bbc4)}';
  css+=':root.cheer[data-pet="skel"] .hero,:root.cheer[data-pet="skel"] .tabs .plus{background:linear-gradient(135deg,#9c7a1e 0%,#f6e29a 40%,#c9a02e 65%,#f2d878 100%)}:root.cheer[data-pet="skel"] .tabs .plus{color:#1a0c0e}:root.cheer[data-pet="skel"] .btn:not(.ghost):not(.danger){background:linear-gradient(135deg,#b8902a,#f6e29a 50%,#c9a02e)}';
  css+=':root.cheer[data-pet="skelf"] .hero,:root.cheer[data-pet="skelf"] .tabs .plus{background:linear-gradient(135deg,#7f6fa6 0%,#f1edfa 38%,#b3a6d0 62%,#e7e1f5 100%)}:root.cheer[data-pet="skelf"] .tabs .plus{color:#1d1230}:root.cheer[data-pet="skelf"] .btn:not(.ghost):not(.danger){background:linear-gradient(135deg,#b9aedb,#f4f1fb 50%,#a597c9)}';
  css+=':root.cheer[data-pet="straw"] .hero,:root.cheer[data-pet="straw"] .tabs .plus{background:linear-gradient(135deg,#e8283f 0%,#a01a2e 55%,#5e0c1b 100%)}:root.cheer[data-pet="straw"] .tabs .plus{color:#fff}:root.cheer[data-pet="straw"] .btn:not(.ghost):not(.danger){background:linear-gradient(135deg,#e8283f,#8f1226);color:#fff}';
  css+=':root.cheer[data-pet="cher"] .hero,:root.cheer[data-pet="cher"] .tabs .plus{background:linear-gradient(135deg,#c0143a 0%,#7a0d2b 55%,#3f0618 100%)}:root.cheer[data-pet="cher"] .tabs .plus{color:#fff}:root.cheer[data-pet="cher"] .btn:not(.ghost):not(.danger){background:linear-gradient(135deg,#c0143a,#6a0b24);color:#fff}';
  return css}
function petTheme(){var k=S&&S.pet&&S.pet.theme;return k&&PTHEME[k]?k:petKind()}
// цвет системных полосок (статус-бар сверху, навигация снизу) = фон выбранной темы, в apk красит обёртка
function paintBars(){try{var c=(getComputedStyle(document.documentElement).getPropertyValue('--bg')||'').trim()||'#14111c',m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',c);if(window.AndroidApp&&AndroidApp.setBars)AndroidApp.setBars(c)}catch(e){}}
function previewPetTheme(){try{var k=sh&&sh.d&&(sh.d.theme||sh.d.kind);if(k&&PTHEME[k]){document.documentElement.setAttribute('data-pet',k);paintBars()}}catch(e){}}
function themeDot(k){var p=PTHEME[k]||{h:260,s:60};return (p.ov&&p.ov.hero1)||hsl(p.h,p.s*.8,50)}
/* три кружка под карточкой монстрика: главный цвет, второй цвет и акцент (как в светлой теме приложения) */
function themeSwatch(k){var p=PTHEME[k];if(!p)return '';var la=p.la||46,o=p.ov||{},
  c=[o.hero1||(p.hl?hsl(p.h,p.s*.75,62):hsl(p.h,p.s,la+2)),o.hero2||(p.hl?hsl(p.h2,p.s*.85,78):hsl(p.h2,p.s,66)),o.accent||hsl(p.h,p.s,la)];
  return '<span class="msw" aria-hidden="true">'+c.map(function(x){return '<i style="background:'+x+'"></i>'}).join('')+'</span>'}

/* ---------- наряды монстриков: головной убор, очки, цвет, размер, фон, трюки ---------- */
/* lv - с какого уровня доступно, season - только зимой (декабрь и до 20 января) */
var HEADS=[{id:'',name:'Авто'},{id:'none',name:'Без убора'},{id:'bow',name:'Бантик',lv:0},{id:'flower',name:'Цветок',lv:1},{id:'coin',name:'Монетка',lv:2},{id:'party',name:'Колпак',lv:3},{id:'halo',name:'Нимб',lv:4},{id:'chef',name:'Повар',lv:5},{id:'top',name:'Цилиндр',lv:6},{id:'witch',name:'Ведьма',lv:7},{id:'crown',name:'Корона',lv:8},{id:'santa',name:'Зимняя',season:1}];
var FACES=[{id:'',name:'Без очков'},{id:'round',name:'Круглые',lv:1},{id:'mask',name:'Шпион',lv:3},{id:'sun',name:'Солнечные',lv:4},{id:'d3',name:'3D',lv:5},{id:'heart',name:'Сердечки',lv:6},{id:'star',name:'Звёзды',lv:9}];
var HUES=[0,50,110,170,230,290];
var THNAME={fluff:'Фиолетовые',puff:'Розовые',slime:'Мятные',rat:'Серебристые',mouse:'Бежевые',frog:'Зелёные',duck:'Шампань',cat:'Рыжие',skel:'Чёрно-золотые',skelf:'Готические',straw:'Клубничные',cher:'Вишнёвые'};
function hueName(kind,shift){var p=PTHEME[kind]||{h:260,s:60};if(!shift)return 'Родной';if(p.s<25)return 'Оттенок';var h=((p.h+shift)%360+360)%360;
  return h<15||h>=345?'Красный':h<40?'Оранжевый':h<65?'Жёлтый':h<95?'Салатовый':h<150?'Зелёный':h<185?'Мятный':h<210?'Бирюзовый':h<250?'Синий':h<280?'Фиолетовый':h<300?'Сиреневый':'Розовый'}
var PSIZES=[{id:'s',name:'Маленький',px:84},{id:'m',name:'Средний',px:104},{id:'l',name:'Большой',px:132}];
/* макушка у каждого вида: x, y, масштаб, наклон по скату головы (подобрано по замерам на сетке) */
var TOPP={fluff:[70,31,1,0],puff:[70,25,1,0],slime:[50,40,.95,-22],rat:[66,38,.95,-6],mouse:[70,56,1,0],frog:[70,40,.8,0],duck:[62,24,1,-10],cat:[70,31,1,0],skel:[70,21,.9,0],skelf:[70,16,.62,0],straw:[70,28,.85,0],cher:[44,62,.8,-8],};
var SMALLH={bow:1,flower:1,coin:1};
var EARP={fluff:[41,30,.9,-15],puff:[40,24,.9,-18],slime:[67,17,.85,0],rat:[34,40,.85,-20],mouse:[34,26,.9,-15],frog:[36,28,.8,-12],duck:[60,20,.85,-8],cat:[36,24,.9,-18],straw:[50,31,.85,-12],cher:[44,62,.8,-8]};
var TILT={bow:-12,flower:6,coin:8,party:-8,santa:-6,top:-4,witch:-6,crown:-6};
/* глаза по видам: центры линз, высота, радиус глаза */
var EYEG={puff:[[54,86],62,12],slime:[[70],64,19],rat:[[54,86],62,10],fluff:[[70],60,19],mouse:[[54,86],72,11],frog:[[46,94],44,12],duck:[[52,88],62,11],cat:[[52,88],72,11],straw:[[54,86],66,11],cher:[[44,96],90,12],skel:[[55.4,84.6],48.4,8.5],skelf:[[55.4,84.6],48.4,8.5]};
function inSeason(){var d=new Date(),m=d.getMonth();return m===11||(m===0&&d.getDate()<=20)}
function itemOpen(it,L){return it.season?inSeason():(it.lv==null||L>=it.lv)}
function itemLock(it){return it.season?'Зимняя шапка доступна с декабря до 20 января':'Откроется на '+it.lv+' уровне'}
function petSize(){var z=S&&S.pet&&S.pet.size;return PSIZES.some(function(x){return x.id===z})?z:'m'}
function headAnchor(kind,hd){var tp=TOPP[kind]||[70,28,1,0];if(SMALLH[hd]&&EARP[kind])tp=EARP[kind];return tp}
function petBgOp(){var o=S&&S.pet&&S.pet.bgo!=null?+S.pet.bgo:NaN;return o>=0&&o<=100?o/100:1}
function petBgOn(){return !(S&&S.pet&&S.pet.bg===0)}
var BGKEY='podkopka-bgimg';
function bgImg(){try{return localStorage.getItem(BGKEY)||''}catch(e){return ''}}
var BGS=['sun','cloud','rain','dusk','night','snow'];
function petBgMode(){var b=S&&S.pet&&S.pet.bg;if(b===0)return 0;if(b===2)return 2;if(b===3&&bgImg())return 3;if(typeof b==='string'&&BGS.indexOf(b)>=0)return b;return 1}
function bgTall(){try{return petSize()==='l'&&matchMedia('(max-width:520px)').matches}catch(e){return false}}
function bgHtml(mode,img,sc,tall){if(!mode)return '';if(typeof mode==='string')return bgSvg(mode,tall);if(mode===2)return bgSvg('space',tall);if(mode===3&&img)return '<img class="mbg" alt="" src="'+img+'">';return bgSvg(sc,tall)}
function accDef(id){for(var i=0;i<HEADS.length;i++)if(HEADS[i].id===id&&id&&id!=='none')return HEADS[i];for(i=0;i<FACES.length;i++)if(FACES[i].id===id&&id)return FACES[i];return null}
function accIsHead(id){return !!ITEM[id]}
function petLook(){var p=(S&&S.pet)||{},u=+p.hue||0,kind=petKind(),acc=[],auto=false,cl=function(v,a,b){v=+v||0;return Math.max(a,Math.min(b,v))};
  if(HUES.indexOf(u)<0)u=0;
  if(Array.isArray(p.acc)){var same=p.accK===kind;
    p.acc.forEach(function(o){if(!o||!accDef(o.id)||acc.length>=3)return;if(o.id==='santa'&&!inSeason())return;acc.push({id:o.id,x:same?cl(o.x,-60,60):0,y:same?cl(o.y,-60,60):0,s:same?cl(o.s||1,.5,2):1,r:same?cl(o.r,-180,180):0})})}
  else{var h=p.head,f=p.face,pp=function(o){return (o&&o.k===kind)?{x:cl(o.x,-60,60),y:cl(o.y,-60,60),s:cl(o.s||1,.5,2),r:0}:{x:0,y:0,s:1,r:0}};
    if(h&&h!=='none'&&accDef(h)&&!(h==='santa'&&!inSeason())){var q=pp(p.hp);q.id=h;acc.push(q)}
    if(f&&accDef(f)){var q2=pp(p.fp);q2.id=f;acc.push(q2)}
    auto=!h||h==='';}
  return {acc:acc,auto:auto,hue:u}}
function pc(x,y,r){return 'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0Z'}
/* наклейка: сначала белая обводка всех частей, потом цвет с тёмным контуром */
function stkG(parts,sw){var w='',c='';parts.forEach(function(p){w+='<path d="'+p[0]+'" fill="#fff" stroke="#fff" stroke-width="'+(sw||5)+'" stroke-linejoin="round"/>';c+='<path d="'+p[0]+'" '+(p[1].indexOf('(')>0?'style="fill:'+p[1]+'"':'fill="'+p[1]+'"')+' stroke="'+INK+'" stroke-width="1.8" stroke-linejoin="round"/>'});return w+c}
var ITEM={
 bow:function(){var L='M0 -2C-3 -15-19 -17-17 -5C-16 3-5 3 0 -2Z',R='M0 -2C3 -15 19 -17 17 -5C16 3 5 3 0 -2Z';
  return stkG([['M-1 -1L-9 6.2L-5 5.4L-2.8 7.8L1.6 0Z','#e0356a'],['M1 -1L9 6.2L5 5.4L2.8 7.8L-1.6 0Z','#e0356a'],[L,'#ff5c8a'],[R,'#ff5c8a'],[pc(0,-3,3.8),'#ff3d78']])
   +'<path d="M-3.2 -4C-6 -11-12 -12-13 -7" fill="none" stroke="#ffc2d6" stroke-width="1.3" stroke-linecap="round"/><path d="M3.2 -4C6 -11 12 -12 13 -7" fill="none" stroke="#ffc2d6" stroke-width="1.3" stroke-linecap="round"/>'
   +'<path d="M-6.6 -2.2L-14 -4.5M-6.4 -5.5L-13.6 -9M6.6 -2.2L14 -4.5M6.4 -5.5L13.6 -9" stroke="'+INK+'" stroke-width=".7" opacity=".35" stroke-linecap="round"/>'
   +'<circle cx="-11" cy="-3" r="1.1" fill="#fff"/><circle cx="-8" cy="-9" r="1" fill="#fff"/><circle cx="11" cy="-3" r="1.1" fill="#fff"/><circle cx="8" cy="-9" r="1" fill="#fff"/><circle cx="-1" cy="-4.4" r="1.1" fill="#fff" opacity=".85"/>'},
 flower:function(){var p=[['M-1 4Q-9 3-12 -3Q-5 -2 -1 4Z','#4cc46a'],['M1 4Q9 3 12 -3Q5 -2 1 4Z','#4cc46a']],i,a,r;
  for(i=0;i<7;i++){a=i*Math.PI*2/7-Math.PI/2;p.push([pc(+(Math.cos(a)*8.2).toFixed(1),+(-8+Math.sin(a)*8.2).toFixed(1),5.8),'#ff9cc6'])}
  for(i=0;i<5;i++){a=i*Math.PI*2/5-Math.PI/2+.3;p.push([pc(+(Math.cos(a)*4.6).toFixed(1),+(-8+Math.sin(a)*4.6).toFixed(1),4.8),'#ff72a8'])}
  for(i=0;i<3;i++){a=i*Math.PI*2/3-Math.PI/2+.6;p.push([pc(+(Math.cos(a)*2).toFixed(1),+(-8+Math.sin(a)*2).toFixed(1),3.4),'#ff4f93'])}
  return stkG(p)+'<path d="M-3 -9Q0 -13 3 -9Q4 -5 0 -5" fill="none" stroke="'+INK+'" stroke-width="1.1" stroke-linecap="round"/><circle cx="0" cy="-8" r="1.3" fill="#ffd23f"/>'},
 coin:function(){return '<circle cx="0" cy="-7" r="11.5" fill="#fff"/><circle cx="0" cy="-7" r="9.5" fill="#f5c542" stroke="'+INK+'" stroke-width="1.8"/><circle cx="0" cy="-7" r="6.4" fill="none" stroke="#d89a1a" stroke-width="1.1"/><text x="0" y="-3.4" font-size="11" font-weight="800" text-anchor="middle" fill="'+INK+'" font-family="sans-serif">'+coinS()+'</text><path d="M-6 -12q2 -3 5 -3.4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".85"/>'},
 party:function(){var C='M-12 5L0 -25L12 5Q0 9-12 5Z';
  return stkG([[C,'#7c5cff'],['M-12.8 5.2Q0 10 12.8 5.2L11.8 0.6Q0 4.6-11.8 0.6Z','#ffd23f'],[pc(0,-26,4.4),'#ffd23f']])
   +'<clipPath id="pcl"><path d="'+C+'"/></clipPath><g clip-path="url(#pcl)"><path d="M-14 -3L14 -13M-14 -11L14 -21M-14 5L14 -5" stroke="#ff5c8a" stroke-width="3.2"/></g>'
   +'<path d="'+C+'" fill="none" stroke="'+INK+'" stroke-width="1.8" stroke-linejoin="round"/><path d="M-12.8 5.2Q0 10 12.8 5.2L11.8 0.6Q0 4.6-11.8 0.6Z" fill="none" stroke="'+INK+'" stroke-width="1.4" stroke-linejoin="round"/>'
   +'<circle cx="-4" cy="-6" r="1.5" fill="#ffd23f"/><circle cx="4.5" cy="-2" r="1.4" fill="#7ff0ff"/><circle cx="1" cy="-13" r="1.3" fill="#fff"/><circle cx="-1.5" cy="-21" r="1" fill="#7ff0ff"/>'
   +'<path d="M-2.2 -27.4q1 -1.6 3 -1.2M2.6 -24.8q.6 .8 .2 1.8" stroke="#fff" stroke-width="1" fill="none" stroke-linecap="round" opacity=".9"/>'},
 halo:function(){var e='<ellipse cx="0" cy="-13" rx="13" ry="4.2" fill="none" stroke="';return '<g class="bobx">'+e+'#fff" stroke-width="8"/>'+e+INK+'" stroke-width="5.6"/>'+e+'#ffd23f" stroke-width="3"/></g>'},
 chef:function(){return stkG([['M-11 4L-11 -5C-20 -7-18 -23-6 -21C-4 -30 7 -30 9 -21C20 -23 20 -7 11 -5L11 4Q0 8-11 4Z','#ffffff']])+'<path d="M-11 -1Q0 3 11 -1" fill="none" stroke="'+INK+'" stroke-width="1.4"/>'},
 top:function(){var BR='M-17.5 3C-17.5 -1 -9 -3 0 -3S17.5 -1 17.5 3C17.5 7 9 8.5 0 8.5S-17.5 7-17.5 3Z',CR='M-10.5 3L-11 -19Q0 -23 11 -19L10.5 3Q0 6.6-10.5 3Z';
  return stkG([[BR,'#2b2b3a'],[CR,'#2b2b3a']])
   +'<path d="M-10.6 -3.4Q0 0 10.6 -3.4L10.8 -9.2Q0 -5.8-10.8 -9.2Z" fill="#e63946" stroke="'+INK+'" stroke-width="1.4" stroke-linejoin="round"/>'
   +'<path d="M-3.4 -7.6H3.4V-3.2H-3.4Z" fill="#ffc94a" stroke="'+INK+'" stroke-width="1.1" stroke-linejoin="round"/><path d="M-1.6 -6.2H1.6V-4.6H-1.6Z" fill="none" stroke="'+INK+'" stroke-width=".9"/>'
   +'<path d="M-11 -19Q0 -15.4 11 -19" fill="none" stroke="#5a5a72" stroke-width="1.2" opacity=".8"/>'
   +'<path d="M-7 -16L-7.3 -11M-7.2 -1L-7.3 1" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".35"/><path d="M-15 3.4Q-9 6 -3 6.8" stroke="#fff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".3"/>'},
 witch:function(){return stkG([['M-22 5Q0 12 22 5Q12 -1 -22 5Z','#4b2a7a'],['M-12 4Q-9 -12 -4 -22Q1 -30 11 -29Q6 -24 7 -19Q10 -8 13 4Q0 8 -12 4Z','#5b2d91']])+'<path d="M-11.5 -2Q0 2.5 12 -2L13 4Q0 8.5 -12 4Z" fill="#ffd23f" stroke="'+INK+'" stroke-width="1.4" stroke-linejoin="round"/><rect x="-3" y="-1.6" width="6" height="5" rx="1" fill="none" stroke="'+INK+'" stroke-width="1.2"/>'},
 santa:function(){return stkG([['M-13 4Q-12 -14 4 -22Q16 -18 13 4Z','#e63946'],['M-15 -1H15Q17 5 13 7H-13Q-17 5-15 -1Z','#ffffff'],[pc(6,-23,4.3),'#ffffff']])},
 crown:function(){return '<path d="M-14 6L-10 -10L-4 -1L0 -14L4 -1L10 -10L14 6Z" fill="#ffc94a" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/><path d="M-14 6L-10 -10L-4 -1L0 -14L4 -1L10 -10L14 6Z" fill="none" stroke="'+INK+'" stroke-width="1.2" stroke-linejoin="round"/><circle cx="0" cy="-14" r="2.5" fill="#fff"/>'}
};
function accHead(id,x,y,k,r){var f=ITEM[id];if(!f)return '';return '<g class="acc" transform="translate('+x+' '+y+') rotate('+((r||0)+(TILT[id]||0))+') scale('+(k||1)+')">'+f()+'</g>'}
function accFace(id,kind){
  if(!id)return '';
  var e=EYEG[kind]||EYEG.puff,cs=e[0],y=e[1],r=e[2],two=cs.length>1,rl=two?Math.min(r*1.35+2,(cs[1]-cs[0])/2+1):r+5,w='',l='',x0=cs[0],x1=cs[cs.length-1],ar='';
  function star(cx,cy,R){var p=[];for(var i=0;i<10;i++){var a=-Math.PI/2+i*Math.PI/5,q=i%2?R*.5:R;p.push((cx+Math.cos(a)*q).toFixed(1)+' '+(cy+Math.sin(a)*q).toFixed(1))}return 'M'+p.join('L')+'Z'}
  function heart(cx,cy,k){return 'M'+cx+' '+(cy+6*k)+'C'+(cx-9*k)+' '+cy+' '+(cx-9*k)+' '+(cy-8*k)+' '+(cx-3.5*k)+' '+(cy-8*k)+'C'+(cx-1.5*k)+' '+(cy-8*k)+' '+cx+' '+(cy-6.5*k)+' '+cx+' '+(cy-5*k)+'C'+cx+' '+(cy-6.5*k)+' '+(cx+1.5*k)+' '+(cy-8*k)+' '+(cx+3.5*k)+' '+(cy-8*k)+'C'+(cx+9*k)+' '+(cy-8*k)+' '+(cx+9*k)+' '+cy+' '+cx+' '+(cy+6*k)+'Z'}
  function shape(d,fill,sw,op){w+='<path d="'+d+'" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/>';l+='<path d="'+d+'" fill="'+fill+'" fill-opacity="'+(op==null?1:op)+'" stroke="'+INK+'" stroke-width="'+sw+'" stroke-linejoin="round"/>'}
  function rect(cx,cy,hw,hh,rd){return 'M'+(cx-hw+rd)+' '+(cy-hh)+'H'+(cx+hw-rd)+'Q'+(cx+hw)+' '+(cy-hh)+' '+(cx+hw)+' '+(cy-hh+rd)+'V'+(cy+hh-rd)+'Q'+(cx+hw)+' '+(cy+hh)+' '+(cx+hw-rd)+' '+(cy+hh)+'H'+(cx-hw+rd)+'Q'+(cx-hw)+' '+(cy+hh)+' '+(cx-hw)+' '+(cy+hh-rd)+'V'+(cy-hh+rd)+'Q'+(cx-hw)+' '+(cy-hh)+' '+(cx-hw+rd)+' '+(cy-hh)+'Z'}
  if(id==='round'||id==='sun'){cs.forEach(function(x){
      w+='<circle cx="'+x+'" cy="'+y+'" r="'+rl+'" fill="none" stroke="#fff" stroke-width="7"/>';
      l+='<circle cx="'+x+'" cy="'+y+'" r="'+rl+'" fill="'+(id==='sun'?'#17151f':'#bfe8ff')+'" fill-opacity="'+(id==='sun'?'.5':'.28')+'" stroke="'+INK+'" stroke-width="3"/>';
      if(id==='sun')l+='<path d="M'+(x-rl*.55)+' '+(y-rl*.25)+'Q'+(x-rl*.35)+' '+(y-rl*.6)+' '+(x-rl*.05)+' '+(y-rl*.62)+'" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".8"/>'});
    ar='M'+(x0-rl)+' '+y+'L'+(x0-rl-9)+' '+(y-4)+'M'+(x1+rl)+' '+y+'L'+(x1+rl+9)+' '+(y-4);
    if(two)ar+='M'+(x0+rl*.85)+' '+(y-rl*.2)+'Q'+((x0+x1)/2)+' '+(y-rl*.55)+' '+(x1-rl*.85)+' '+(y-rl*.2)}
  else if(id==='heart'||id==='star'){cs.forEach(function(x){
      if(id==='heart'){shape(heart(x,y,rl/8.5),'#ff4d79',2,.5);l+='<path d="M'+(x-rl*.5)+' '+(y-rl*.5)+'q'+(rl*.2)+' '+(-rl*.2)+' '+(rl*.4)+' '+(-rl*.05)+'" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>'}
      else shape(star(x,y,rl*1.08),'#ffd23f',2,.55)});
    ar='M'+(x0-rl)+' '+y+'L'+(x0-rl-9)+' '+(y-4)+'M'+(x1+rl)+' '+y+'L'+(x1+rl+9)+' '+(y-4);
    if(two)ar+='M'+(x0+rl*.85)+' '+(y-rl*.2)+'Q'+((x0+x1)/2)+' '+(y-rl*.55)+' '+(x1-rl*.85)+' '+(y-rl*.2)}
  else if(id==='d3'){var hw=rl*.95,hh=rl*.78;
    if(two){cs.forEach(function(x,i){var d=rect(x,y,hw,hh,rl*.3);shape(d,i?'#2ee6ff':'#ff3b3b',2.2,.5)})}
    else{var dl=rect(x0,y,rl+4,hh+2,rl*.3);shape(dl,'#2ee6ff',2.2,.5);l+='<path d="M'+(x0-rl-4+rl*.3)+' '+(y-hh-2)+'Q'+(x0-rl-4)+' '+(y-hh-2)+' '+(x0-rl-4)+' '+(y-hh-2+rl*.3)+'V'+(y+hh+2-rl*.3)+'Q'+(x0-rl-4)+' '+(y+hh+2)+' '+(x0-rl-4+rl*.3)+' '+(y+hh+2)+'H'+x0+'V'+(y-hh-2)+'Z" fill="#ff3b3b" fill-opacity=".5" stroke="'+INK+'" stroke-width="2.2" stroke-linejoin="round"/>'}
    var ex=two?hw:rl+4;ar='M'+(x0-ex)+' '+y+'L'+(x0-ex-9)+' '+(y-4)+'M'+(x1+ex)+' '+y+'L'+(x1+ex+9)+' '+(y-4);
    if(two)ar+='M'+(x0+hw)+' '+(y-2)+'L'+(x1-hw)+' '+(y-2)}
  else if(id==='mask'){var mh=r*1.18+4,L0=x0-rl-5,R0=x1+rl+5,my=y,mm=(L0+R0)/2,holes='';
    var band='M'+(L0-3)+' '+(my-1)+'Q'+(L0+4)+' '+(my-mh-2)+' '+(x0+rl*.4)+' '+(my-mh)+'Q'+mm+' '+(my-mh+(two?6:3))+' '+(x1-rl*.4)+' '+(my-mh)+'Q'+(R0-4)+' '+(my-mh-2)+' '+(R0+3)+' '+(my-1)+'Q'+(R0-2)+' '+(my+mh)+' '+(x1+rl*.3)+' '+(my+mh)+'Q'+mm+' '+(my+mh-(two?4:2))+' '+(x0-rl*.3)+' '+(my+mh)+'Q'+(L0+2)+' '+(my+mh)+' '+(L0-3)+' '+(my-1)+'Z';
    cs.forEach(function(x){var ex=r*1.2+1,ey=r*1.28+1;holes+='M'+(x-ex)+' '+my+'a'+ex+' '+ey+' 0 1 0 '+(2*ex)+' 0a'+ex+' '+ey+' 0 1 0 '+(-2*ex)+' 0Z'});
    var tie='M'+(L0-3)+' '+(my-2)+'L'+(L0-12)+' '+(my-6)+'M'+(R0+3)+' '+(my-2)+'L'+(R0+12)+' '+(my-6);
    return '<g class="gls"><path d="'+tie+'" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/><path d="'+tie+'" stroke="'+INK+'" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="'+band+holes+'" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="'+band+holes+'" fill="#1d1a2b" fill-rule="evenodd" stroke="'+INK+'" stroke-width="1.6" stroke-linejoin="round"/><path d="M'+(L0+4)+' '+(my-mh*.55)+'Q'+(x0)+' '+(my-mh*.95)+' '+(x0+rl*.5)+' '+(my-mh*.8)+'" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".35"/></g>'}
  else return '';
  return '<g class="gls">'+(ar?'<path d="'+ar+'" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>':'')+w+(ar?'<path d="'+ar+'" stroke="'+INK+'" stroke-width="2.6" fill="none" stroke-linecap="round"/>':'')+l+'</g>'}
/* иконки предметов для плиток меню */
function itemIcon(kind,id){
  if(kind==='head'){if(!id)return '<span class="oic">✨</span>';if(id==='none')return '<span class="oic">∅</span>';return '<svg viewBox="-26 -38 52 46" aria-hidden="true">'+accHead(id,0,0,1,0)+'</svg>'}
  if(!id)return '<span class="oic">∅</span>';return '<svg viewBox="24 42 92 40" aria-hidden="true">'+accFace(id,'puff')+'</svg>'}
/* фон за монстриком: сцена зависит от настроения и времени суток */
function bgScene(mood,hr){
  if(hr<7||hr>=23)return 'night';
  if(inSeason()&&mood!=='sad'&&mood!=='worried')return 'snow';
  if(mood==='sad'||mood==='worried')return 'rain';
  if(hr>=19)return 'dusk';
  return (mood==='joy'||mood==='happy')?'sun':'cloud'}
function bgSvg(sc,tall){var X=tall?80:30,Y=tall?26:14;
  var G={space:['#07041a','#2a1458'],night:['#12122e','#2b2760'],dusk:['#3a2a6a','#ffa56b'],sun:['#5aa9ff','#c4e6ff'],cloud:['#7d8db3','#c1cde4'],rain:['#3e4a68','#6d7a97'],snow:['#34476f','#9db9dc']}[sc]||['#333','#666'],i,x,h='';
  function cl(x,y,k,c,o,dl){return '<g class="bgc" style="animation-delay:-'+dl+'s" opacity="'+o+'"><g transform="translate('+x+' '+y+') scale('+k+')" fill="'+c+'"><circle cx="0" cy="0" r="12"/><circle cx="14" cy="-6" r="15"/><circle cx="30" cy="0" r="12"/><rect x="-2" y="0" width="34" height="12" rx="6"/></g></g>'}
  h+='<defs><linearGradient id="bg-'+sc+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+G[0]+'"/><stop offset="1" stop-color="'+G[1]+'"/></linearGradient></defs><rect y="-30" width="300" height="230" fill="url(#bg-'+sc+')"/>';
  if(sc==='night'){
    [[22,38,1.4],[60,78,1],[95,32,1.6],[130,64,1.1],[160,28,1.3],[190,88,1],[255,32,1.5],[275,76,1.2],[40,118,1],[110,106,1.2],[205,48,1.1],[285,120,1],[150,124,1.3],[70,134,1]].forEach(function(p,n){h+='<circle class="bgs" cx="'+p[0]+'" cy="'+p[1]+'" r="'+p[2]+'" fill="#fff" style="animation-delay:-'+((n*.43)%3).toFixed(2)+'s"/>'});
    h+='<path transform="translate('+X+' '+(Y-2)+') scale(1.2) translate(-262 -45)" d="M258 30a17 17 0 1 0 15 30a13 13 0 1 1 -15 -30Z" fill="#fff3b0"/>'}
  else if(sc==='space'){
    [[18,30,1.2],[44,110,1],[70,22,1.5],[96,70,1],[120,130,1.3],[150,40,1],[176,108,1.4],[205,18,1],[238,92,1.2],[262,40,1.5],[285,120,1],[30,76,1.1],[140,90,.9],[190,140,1.1],[270,72,1],[56,146,1]].forEach(function(p,n){h+='<circle class="bgs" cx="'+p[0]+'" cy="'+p[1]+'" r="'+p[2]+'" fill="#fff" style="animation-delay:-'+((n*.37)%3).toFixed(2)+'s"/>'});
    h+='<defs><radialGradient id="bg-pl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffb86b"/><stop offset="1" stop-color="#c2410c"/></radialGradient></defs><g transform="translate('+X+' '+(Y+2)+') scale(.95) translate(-258 -36)"><ellipse cx="258" cy="36" rx="30" ry="7" fill="none" stroke="#f6d7a8" stroke-width="3" opacity=".7" transform="rotate(-18 258 36)"/><circle cx="258" cy="36" r="18" fill="url(#bg-pl)"/><path d="M229 43Q258 56 287 30" fill="none" stroke="#f6d7a8" stroke-width="3" opacity=".85" transform="rotate(-18 258 36)"/></g><circle cx="'+(tall?222:78)+'" cy="'+(tall?34:10)+'" r="9" fill="#9fb4ff"/><circle cx="'+(tall?220:76)+'" cy="'+(tall?32:8)+'" r="2.2" fill="#c9d6ff"/><g class="bgm"><path d="M0 0L-26 8" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/></g>'}
  else if(sc==='dusk'){
    h+='<circle cx="215" cy="150" r="52" fill="#ffd27a" opacity=".22"/><circle cx="215" cy="150" r="34" fill="#ffd27a" opacity=".9"/>';
    [[40,30,1.2],[100,22,1],[160,40,1.3],[260,26,1.1]].forEach(function(p,n){h+='<circle class="bgs" cx="'+p[0]+'" cy="'+p[1]+'" r="'+p[2]+'" fill="#fff" style="animation-delay:-'+(n*.7)+'s"/>'});
    h+=cl(30,92,1,'#ffc2c9',.55,2)+cl(150,70,.8,'#ffc2c9',.5,6)}
  else if(sc==='sun'){
    h+='<g class="bgr" style="transform-box:view-box;transform-origin:'+X+'px '+Y+'px">';
    for(i=0;i<10;i++){var a=i*Math.PI/5;h+='<line x1="'+(X+Math.cos(a)*21).toFixed(1)+'" y1="'+(Y+Math.sin(a)*21).toFixed(1)+'" x2="'+(X+Math.cos(a)*31).toFixed(1)+'" y2="'+(Y+Math.sin(a)*31).toFixed(1)+'" stroke="#ffd84a" stroke-width="4" stroke-linecap="round"/>'}
    h+='</g><circle cx="'+X+'" cy="'+Y+'" r="16" fill="#ffd84a"/>'+cl(175,112,1.4,'#fff',.95,3)+cl(110,42,1,'#fff',.9,7)}
  else if(sc==='cloud'){h+=cl(120,36,1.5,'#fff',.9,1)+cl(180,112,1.7,'#fff',.85,5)+cl(230,66,1.2,'#fff',.9,8)}
  else if(sc==='rain'){
    h+=cl(30,34,1.3,'#98a3bd',.95,2)+cl(150,26,1.5,'#8792ad',.95,6)+cl(240,40,1.1,'#98a3bd',.95,9);
    for(i=0;i<20;i++){x=(i*15+(i%3)*4)%300;h+='<path class="bgd" d="M'+x+' 0l-3 9" stroke="#d3e5ff" stroke-width="1.6" stroke-linecap="round" opacity=".8" style="animation-delay:-'+((i*.137)%.9).toFixed(2)+'s"/>'}}
  else if(sc==='snow'){
    for(i=0;i<20;i++){x=(i*15+(i%4)*3+6)%300;h+='<circle class="bgf" cx="'+x+'" cy="0" r="'+(1.2+(i%4)*.5).toFixed(1)+'" fill="#fff" opacity=".9" style="animation-duration:'+(6+(i%5)*1.3).toFixed(1)+'s;animation-delay:-'+((i*.9)%7).toFixed(1)+'s"/>'}
    h+='<path d="M0 190V142Q60 128 120 141T240 139T300 141V190Z" fill="#eef6ff" opacity=".95"/>'}
  return '<svg class="mbg" viewBox="0 -20 300 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'+h+'</svg>'}
function applyPetTheme(){
  try{var r=document.documentElement,k=petTheme(),pk=PTHEME[k]?k:'';
    if(!document.getElementById('petcss')){var g=(getComputedStyle(r).getPropertyValue('--graf')||'').trim(),st=document.createElement('style');st.id='petcss';st.textContent=petThemeCss(g);document.head.appendChild(st)}
    if(pk)r.setAttribute('data-pet',pk);else r.removeAttribute('data-pet');
    paintBars()}catch(e){}}
function petName(){var n=S&&S.pet&&S.pet.name;return n&&String(n).trim()?String(n).trim():'Копейка'}
var INK='#2b1a3f';
function mEyes(mood,xs,y,r,col){if(SKNOFACE)return '';
  var s='',one=xs.length===1;
  function brow(x,i,kind){var o=one?1:(i?-1:1);
    if(kind==='worry')return one?'<path d="M'+(x-r)+' '+(y-r*1.35)+' Q'+x+' '+(y-r*1.9)+' '+(x+r)+' '+(y-r*1.35)+'" stroke="'+INK+'" stroke-width="3.5" fill="none" stroke-linecap="round"/>':'<path d="M'+(x-o*r)+' '+(y-r*1.3)+' L'+(x+o*r*0.8)+' '+(y-r*1.8)+'" stroke="'+INK+'" stroke-width="3.5" stroke-linecap="round"/>';
    if(kind==='raise')return (one||i===1)?'<path d="M'+(x-r*0.9)+' '+(y-r*1.75)+' Q'+x+' '+(y-r*2.25)+' '+(x+r*0.9)+' '+(y-r*1.8)+'" stroke="'+INK+'" stroke-width="3.5" fill="none" stroke-linecap="round"/>':'<path d="M'+(x-r*0.9)+' '+(y-r*1.45)+' L'+(x+r*0.9)+' '+(y-r*1.45)+'" stroke="'+INK+'" stroke-width="3.5" stroke-linecap="round"/>';
    return ''}
  if(mood==='hungry'){xs.forEach(function(x){s+='<path d="M'+(x-r)+' '+y+' Q'+x+' '+(y+r*0.9)+' '+(x+r)+' '+y+'" stroke="'+INK+'" stroke-width="4" fill="none" stroke-linecap="round"/>'});return s}
  if(mood==='joy'){xs.forEach(function(x){s+='<path d="M'+(x-r)+' '+(y+r*0.3)+' Q'+x+' '+(y-r*1.1)+' '+(x+r)+' '+(y+r*0.3)+'" stroke="'+INK+'" stroke-width="4.5" fill="none" stroke-linecap="round"/>'});return s}
  var px=0,py=0,lid=false;
  if(mood==='sad'||mood==='worried')py=r*0.3;
  if(mood==='think'){px=r*0.3;py=-r*0.35}
  xs.forEach(function(x,i){var dir=one?0:(i?-1:1);
    s+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+(r*1.15)+'" fill="#fff"/>'+
      '<circle cx="'+(x+dir*r*0.18+px)+'" cy="'+(y+py+r*0.12)+'" r="'+(r*0.55)+'" fill="'+INK+'"/>'+
      '<circle cx="'+(x+dir*r*0.18+px+r*0.22)+'" cy="'+(y+py-r*0.14)+'" r="'+(r*0.2)+'" fill="#fff"/>';
    if(lid)s+='<path d="M'+(x-r*1.05)+' '+(y-r*0.15)+' Q'+x+' '+(y-r*1.5)+' '+(x+r*1.05)+' '+(y-r*0.15)+' Z" fill="'+(col||'#bbb')+'"/><path d="M'+(x-r*1.05)+' '+(y-r*0.15)+' Q'+x+' '+(y+r*0.15)+' '+(x+r*1.05)+' '+(y-r*0.15)+'" stroke="'+INK+'" stroke-width="3" fill="none" stroke-linecap="round"/>';
    if(mood==='sad'||mood==='worried')s+=brow(x,i,'worry');
    if(mood==='think')s+=brow(x,i,'raise');
  });
  if(mood==='sad'){var tx=xs[0]-r*0.6,ty=y+r*1.25;s+='<path d="M'+tx+' '+ty+' q-4 7 0 10 q4-3 0-10z" fill="#7cc7ff"/>'}
  return s;
}
var SKNOFACE=false;
function mMouth(mood,cx,cy,w,teeth){if(SKNOFACE)return '';
  if(mood==='happy'||mood==='joy'){
    var s='<path d="M'+(cx-w)+' '+cy+' Q'+cx+' '+(cy+w*1.7)+' '+(cx+w)+' '+cy+' Z" fill="'+INK+'"/><ellipse cx="'+cx+'" cy="'+(cy+w*0.6)+'" rx="'+(w*0.42)+'" ry="'+(w*0.2)+'" fill="#ff7ab8"/>';
    if(teeth==='up')s+='<path d="M'+(cx-w*0.35-5)+' '+(cy+w*0.74)+' l5 -11 l5 11z M'+(cx+w*0.35-5)+' '+(cy+w*0.74)+' l5 -11 l5 11z" fill="#fff"/>';
    else s+='<path d="M'+(cx-w*0.5-5)+' '+(cy+0.5)+' l5 9 l5 -9z M'+(cx+w*0.5-5)+' '+(cy+0.5)+' l5 9 l5 -9z" fill="#fff"/>';
    return s;
  }
  if(mood==='calm')return '<path d="M'+(cx-w*0.6)+' '+(cy+w*0.15)+' Q'+cx+' '+(cy+w*0.8)+' '+(cx+w*0.6)+' '+(cy+w*0.15)+'" stroke="'+INK+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  if(mood==='think')return '<path d="M'+(cx-w*0.5)+' '+(cy+w*0.45)+' q'+(w*0.25)+' -'+(w*0.25)+' '+(w*0.5)+' 0 t'+(w*0.5)+' 0" stroke="'+INK+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  if(mood==='worried')return '<path d="M'+(cx-w*0.45)+' '+(cy+w*0.55)+' q'+(w*0.22)+' -'+(w*0.2)+' '+(w*0.45)+' 0 t'+(w*0.45)+' 0" stroke="'+INK+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  if(mood==='sad')return '<path d="M'+(cx-w*0.7)+' '+(cy+w*0.55)+' Q'+cx+' '+(cy-w*0.25)+' '+(cx+w*0.7)+' '+(cy+w*0.55)+'" stroke="'+INK+'" stroke-width="4" fill="none" stroke-linecap="round"/>';
  return '<ellipse cx="'+cx+'" cy="'+(cy+w*0.3)+'" rx="'+(w*0.42)+'" ry="'+(w*0.52)+'" fill="'+INK+'"/>';
}
function mCheeks(xs,y,c){var u=SKUP;SKUP='';if(SKNOFACE)return u;return u+xs.map(function(x){return '<ellipse cx="'+x+'" cy="'+y+'" rx="7" ry="5" fill="'+c+'" opacity=".6"/>'}).join('')}
/* ---------- стикерные монстрики: белая обводка, тёмный контур ---------- */
var STKCROWN={puff:[34,22],slime:[38,40],rat:[40,24],fluff:[40,26],mouse:[40,22],frog:[36,18],duck:[38,20],cat:[40,22],skel:[40,26],skelf:[40,24],straw:[34,20],cher:[36,34]};
function autoLimb(t,a){var m,n;
  if(t==='ellipse'&&(m=a.match(/cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)"/))){var cx=+m[1],cy=+m[2],rx=+m[3];
    if(cy>=124&&rx<=16)return 'class="ft" style="animation-delay:-'+(cx<70?0.3:2.1)+'s"';
    if(/rotate/.test(a)&&(cx<30||cx>110))return 'class="'+(cx<70?'arl':'arr')+'" style="transform-origin:'+(cx<70?cx+6:cx-6)+'px '+(cy-10)+'px"'}
  if(t==='rect'&&(m=a.match(/x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/))){var x=+m[1],y=+m[2],wd=+m[3];
    if(y===114&&wd<=20)return 'class="ft" style="animation-delay:-'+(x<70?0.3:2.1)+'s"';
    if(y===66&&wd<=14)return 'class="'+(x<70?'arl':'arr')+'" style="transform-origin:'+(x+wd/2)+'px 68px"'}
  return ''}
var SKMID='';
function SK(shapes){var b='',f='',ft='';shapes.forEach(function(x){var t=x[0],a=x[1],c=x[2];if(!x[3])x=[t,a,c,autoLimb(t,a)];var w=x[3]?function(z){return '<g '+x[3]+'>'+z+'</g>'}:function(z){return z};
  /* поднятая ручка рисуется поверх тела, иначе её не видно за головой */
  var up=((t==='rect'||t==='path')&&/transform=/.test(a))||(t==='ellipse'&&/rotate\([^)]*\) rotate\(/.test(a));
  b+=w('<'+t+' '+a+' fill="#fff" stroke="#fff" stroke-width="14" stroke-linejoin="round"/>');
  var fl=w('<'+t+' '+a+' fill="'+c+'" stroke="'+INK+'" stroke-width="4" stroke-linejoin="round"/>');if(up)ft+=fl;else f+=fl});var mid=SKMID;SKMID='';SKUP+=ft;return b+mid+f}
/* поднятые лапки откладываются и рисуются после блеска на теле (перед щёчками и глазками), чтобы блик не ложился поверх лапок */
var SKUP='';
/* ушки и хвосты: ear(сторона,x,y) даёт атрибуты группы; tailG(мордочка, настроение) */
function EAR(side,ox,oy,d){return 'class="ear'+side+'" style="transform-origin:'+ox+'px '+oy+'px;animation-delay:-'+d+'s"'}
function tailG(inner,ox,oy,mood){var du={joy:.45,happy:.7,calm:1.6,think:2,worried:.25,sad:3.2,hungry:3.2}[mood]||1.2;
  return '<g class="tail" style="transform-origin:'+ox+'px '+oy+'px;animation-duration:'+du+'s">'+inner+'</g>'}
function blinkG(inner){return '<g class="bl" style="animation-duration:'+(4+Math.random()*3).toFixed(1)+'s;animation-delay:-'+(Math.random()*5).toFixed(1)+'s">'+inner+'</g>'}
function peekG(closed,open){var st='style="animation-duration:'+(14+Math.random()*3).toFixed(1)+'s;animation-delay:-'+(Math.random()*14).toFixed(1)+'s"';
  return '<g class="pkc" '+st+'>'+closed+'</g><g class="pko" '+st+'>'+open+'</g>'}
function sEyes(mood,xs,y,r,col){if(SKNOFACE)return '';var pre='';if(mood==='hungry')return mEyes(mood,xs,y,r,col);if(mood!=='hungry'&&mood!=='joy')xs.forEach(function(x){pre+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+(r+2.5)+'" ry="'+(r*1.15+2.5)+'" fill="'+INK+'"/>'});if(mood==='hungry'||mood==='joy'){var op='';xs.forEach(function(x){op+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+(r+2.5)+'" ry="'+(r*1.15+2.5)+'" fill="'+INK+'"/>'});return peekG(mEyes(mood,xs,y,r,col),op+mEyes('calm',xs,y,r,col))}
  var e=pre+mEyes(mood,xs,y,r,col);return blinkG(e)}
function whisk(y){if(SKNOFACE)return '';return '<path d="M56 '+y+' L32 '+(y-5)+' M56 '+(y+3)+' L32 '+(y+8)+' M84 '+y+' L108 '+(y-5)+' M84 '+(y+3)+' L108 '+(y+8)+'" stroke="'+INK+'" stroke-width="2.2" stroke-linecap="round"/>'}
function duckBeak(mood){
  var o='#ff9a3c';
  if(mood==='happy'||mood==='joy')return '<path d="M52 80 Q70 70 88 80 Q70 86 52 80Z" fill="'+o+'" stroke="'+INK+'" stroke-width="3" stroke-linejoin="round"/><path d="M55 84 Q70 104 85 84 Q70 90 55 84Z" fill="'+INK+'"/><path d="M58 86 Q70 100 82 86 Q70 92 58 86Z" fill="'+o+'" stroke="'+INK+'" stroke-width="2.5"/><ellipse cx="70" cy="93" rx="6" ry="3" fill="#ff7ab8"/>';
  if(mood==='sad')return '<path d="M52 88 Q70 76 88 88 Q70 96 52 88Z" fill="'+o+'" stroke="'+INK+'" stroke-width="3" stroke-linejoin="round"/>';
  if(mood==='hungry')return '<path d="M54 84 Q70 76 86 84 Q70 92 54 84Z" fill="'+o+'" stroke="'+INK+'" stroke-width="3" stroke-linejoin="round"/><circle cx="70" cy="95" r="4" fill="'+INK+'"/>';
  if(mood==='think')return '<path d="M54 84 Q72 74 88 82 Q72 92 54 84Z" fill="'+o+'" stroke="'+INK+'" stroke-width="3" stroke-linejoin="round"/>';
  return '<path d="M52 82 Q70 74 88 82 Q70 92 52 82Z" fill="'+o+'" stroke="'+INK+'" stroke-width="3" stroke-linejoin="round"/><path d="M60 84 Q70 87 80 84" stroke="'+INK+'" stroke-width="2" fill="none"/>';
}
/* ---------- скелетики: в кадре только верхняя половина (голова, рёбра, руки) ---------- */
function kEyes(mood,xs,y,r,pup,lc,ring,sock,bc,sh){if(SKNOFACE)return '';
  var s='',ry=r*1.15,SH=ry+4.2;
  if(sh)xs.forEach(function(x){s+='<ellipse cx="'+x+'" cy="'+(y+1)+'" rx="'+(r+5)+'" ry="'+(SH+1.5)+'" fill="'+sh+'" opacity=".38"/>'});
  xs.forEach(function(x){s+='<ellipse cx="'+x+'" cy="'+y+'" rx="'+(r+4.2)+'" ry="'+SH+'" fill="'+sock+'"'+(ring?' stroke="'+ring+'" stroke-width="2.5"':'')+'/>'});
  if(mood==='hungry'){xs.forEach(function(x){s+='<path d="M'+(x-r)+' '+y+' Q'+x+' '+(y+r*0.9)+' '+(x+r)+' '+y+'" stroke="'+lc+'" stroke-width="4" fill="none" stroke-linecap="round"/>'});return s}
  if(mood==='joy'){var cl='',op='';xs.forEach(function(x,i){var dir=i?-1:1;
    cl+=mood==='hungry'?'<path d="M'+(x-r)+' '+y+' Q'+x+' '+(y+r*0.9)+' '+(x+r)+' '+y+'" stroke="'+lc+'" stroke-width="4" fill="none" stroke-linecap="round"/>':'<path d="M'+(x-r)+' '+(y+r*0.3)+' Q'+x+' '+(y-r*1.1)+' '+(x+r)+' '+(y+r*0.3)+'" stroke="'+lc+'" stroke-width="4.5" fill="none" stroke-linecap="round"/>';
    op+='<circle cx="'+(x+dir*r*0.12)+'" cy="'+y+'" r="'+(r*0.6)+'" fill="'+pup+'"/>'});
    return s+peekG(cl,op)}
  var px=0,py=0;
  if(mood==='sad'||mood==='worried')py=r*0.3;
  if(mood==='think'){px=r*0.3;py=-r*0.35}
  var pz='';xs.forEach(function(x,i){var dir=i?-1:1;
    pz+='<circle cx="'+(x+dir*r*0.12+px)+'" cy="'+(y+py)+'" r="'+(r*0.6)+'" fill="'+pup+'"/>'});s+=blinkG(pz);
  var by=y-SH-2;
  xs.forEach(function(x,i){var o=i?-1:1,bs='stroke="'+bc+'" stroke-width="3.2" stroke-linecap="round" fill="none"';
    if(mood==='sad'||mood==='worried')s+='<path d="M'+(x-o*r)+' '+by+' L'+(x+o*r*0.8)+' '+(by-5)+'" '+bs+'/>';
    else if(mood==='think')s+=i?'<path d="M'+(x-r*0.9)+' '+(by-1)+' Q'+x+' '+(by-7)+' '+(x+r*0.9)+' '+(by-1)+'" '+bs+'/>':'<path d="M'+(x-r*0.9)+' '+by+' L'+(x+r*0.9)+' '+by+'" '+bs+'/>'});
  if(mood==='sad')s+='<path d="M'+(xs[0]-r*0.6)+' '+(y+r*1.25+3)+' q-4 7 0 10 q4-3 0-10z" fill="#7cc7ff"/>';
  return s}
function kMouth(mood,cx,cy,w,lc,fill,tc){
  var s='';
  function ticks(y0,y1){var t='';for(var k=0;k<=5;k++){var u=k/5,x=cx-w*0.6+1.2*w*u,y=y0+2*u*(1-u)*(y1-y0);t+='M'+x.toFixed(1)+' '+(y-3.5).toFixed(1)+' L'+x.toFixed(1)+' '+(y+3.5).toFixed(1)+' '}return t}
  var ln='stroke="'+lc+'" stroke-linecap="round" fill="none"';
  if(mood==='happy'||mood==='joy'){
    var dp=mood==='joy'?1.7:1.15;
    s+='<path d="M'+(cx-w)+' '+cy+' Q'+cx+' '+(cy+w*dp)+' '+(cx+w)+' '+cy+' Z" fill="'+fill+'" stroke="'+lc+'" stroke-width="2" stroke-linejoin="round"/>';
    for(var k=0;k<4;k++)s+='<rect x="'+(cx-w*0.58+k*w*0.3).toFixed(1)+'" y="'+(cy+0.6)+'" width="'+(w*0.26).toFixed(1)+'" height="4.5" rx="1.2" fill="'+tc+'"/>';
    return s}
  if(mood==='calm')return '<path d="M'+(cx-w*0.6)+' '+(cy+w*0.1)+' Q'+cx+' '+(cy+w*0.8)+' '+(cx+w*0.6)+' '+(cy+w*0.1)+'" '+ln+' stroke-width="3"/><path d="'+ticks(cy+w*0.1,cy+w*0.8)+'" '+ln+' stroke-width="2"/>';
  if(mood==='sad')return '<path d="M'+(cx-w*0.6)+' '+(cy+w*0.55)+' Q'+cx+' '+(cy-w*0.25)+' '+(cx+w*0.6)+' '+(cy+w*0.55)+'" '+ln+' stroke-width="3"/><path d="'+ticks(cy+w*0.55,cy-w*0.25)+'" '+ln+' stroke-width="2"/>';
  if(mood==='think')return '<path d="M'+(cx-w*0.5)+' '+(cy+w*0.45)+' q'+(w*0.25)+' -'+(w*0.25)+' '+(w*0.5)+' 0 t'+(w*0.5)+' 0" '+ln+' stroke-width="3"/>';
  if(mood==='worried')return '<g class="skchat"><path d="M'+(cx-w*0.6)+' '+(cy+w*0.4)+' Q'+cx+' '+(cy+w*0.05)+' '+(cx+w*0.6)+' '+(cy+w*0.4)+'" '+ln+' stroke-width="3"/><path d="'+ticks(cy+w*0.4,cy+w*0.05)+'" '+ln+' stroke-width="2"/></g>';
  return '<g class="skyawn"><ellipse cx="'+cx+'" cy="'+(cy+w*0.3)+'" rx="'+(w*0.46)+'" ry="'+(w*0.6)+'" fill="'+fill+'" stroke="'+lc+'" stroke-width="2"/></g>'}
function skRose(x,y,r,c){
  var d=function(n){return (n*r).toFixed(1)},X=function(n){return (x+n*r).toFixed(1)},Y=function(n){return (y+n*r).toFixed(1)};
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="'+INK+'" stroke-width="1.5"/>'+
    '<path d="M'+X(-.62)+' '+Y(.1)+' Q'+X(-.6)+' '+Y(-.62)+' '+X(0)+' '+Y(-.6)+' Q'+X(.68)+' '+Y(-.52)+' '+X(.58)+' '+Y(.12)+' Q'+X(.46)+' '+Y(.7)+' '+X(-.05)+' '+Y(.56)+' Q'+X(-.4)+' '+Y(.42)+' '+X(-.34)+' '+Y(.02)+' Q'+X(-.26)+' '+Y(-.3)+' '+X(.06)+' '+Y(-.22)+' Q'+X(.28)+' '+Y(-.12)+' '+X(.16)+' '+Y(.12)+'" stroke="#3b0a14" stroke-width="1.3" fill="none" stroke-linecap="round"/>'+
    '<path d="M'+X(-.85)+' '+Y(-.1)+' Q'+X(-.8)+' '+Y(-.6)+' '+X(-.35)+' '+Y(-.82)+'" stroke="#b5405a" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".55"/>'}
function skelChar(g,mood,act){
  var C=g?{bone:'#fbf9ff',cav:'#4b2a7c',pup:'#ffffff',lc:'#ffffff',bc:INK,ring:'',sock:INK,mline:INK,mfill:INK,tc:'#ffffff',nose:INK,cheek:'#b57cff',stud:'#d3d8e3',sh:'#b57cff'}
    :{bone:'#fbf8f3',cav:'#a3142b',pup:'#ffffff',lc:'#ffffff',bc:INK,ring:'',sock:INK,mline:INK,mfill:'#8f1024',tc:'#f5c542',nose:'#a3142b',cheek:'#d4263f',stud:'#f5c542',sh:''},
    bn=C.bone,s='<g transform="translate(0 -16)">';
  /* тонкая обводка: белая 4px снаружи, тёмная 2.5px */
  function SKt(shapes){var b='',f='';shapes.forEach(function(x){b+='<'+x[0]+' '+x[1]+' fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round"/>';f+='<'+x[0]+' '+x[1]+' fill="'+x[2]+'" stroke="'+INK+'" stroke-width="2.5" stroke-linejoin="round"/>'});return b+f}
  function st(d,W,white){var ln=' fill="none" stroke-linecap="round" stroke-linejoin="round"';
    return (white?'<path d="'+d+'" stroke="#fff" stroke-width="'+(W+8)+'"'+ln+'/>':'')+'<path d="'+d+'" stroke="'+INK+'" stroke-width="'+(W+3.5)+'"'+ln+'/><path d="'+d+'" stroke="'+bn+'" stroke-width="'+W+'"'+ln+'/>'}
  /* грудная клетка: тёмная пустота, рёбра, позвоночник */
  s+=SKt([['circle','cx="70" cy="96" r="8"',bn]]);
  s+=st('M70 104 Q50 97 32 108',5.5,0)+st('M70 104 Q90 97 108 108',5.5,0);
  [111,126,141].forEach(function(y){
    s+=st('M70 '+y+' C58 '+(y-7)+' 46 '+(y-4)+' 41 '+(y+9),5.5,0)+st('M70 '+y+' C82 '+(y-7)+' 94 '+(y-4)+' 99 '+(y+9),5.5,0)});
  [111,126,141].forEach(function(y){s+='<circle cx="70" cy="'+y+'" r="5" fill="'+bn+'" stroke="'+INK+'" stroke-width="2"/>'});
  s+='</g><g transform="translate(70 14) scale(.86) translate(-70 -14)"><g class="skhead">';
  /* череп */
  var SKB='M70 16 C98 16 110 34 109 54 C108 66 102 72 99 76 L99 85 C99 89 95 91 90 91 L50 91 C45 91 41 89 41 85 L41 76 C38 72 32 66 31 54 C30 34 42 16 70 16Z',
    SKG='M70 16 C94 16 105 33 104 53 C103 65 96 72 91 77 L88 87 C86 91 82 92 78 92 L62 92 C58 92 54 91 52 87 L49 77 C44 72 37 65 36 53 C35 33 46 16 70 16Z';
  s+=SKt([['path','d="'+(g?SKG:SKB)+'"',bn]]);
  s+='<path d="M41 44 C43 32 51 24 61 20" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity="'+(g?.5:.3)+'"/>';
  if(g){
    s+='<path d="M37 44 C37 26 52 20 70 20 C88 20 103 26 103 44" stroke="'+INK+'" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M37 44 C37 26 52 20 70 20 C88 20 103 26 103 44" stroke="#6b4a2f" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
    [[44,33,-35],[60,22,-10],[80,22,10],[96,33,35]].forEach(function(l){s+='<ellipse cx="'+l[0]+'" cy="'+l[1]+'" rx="6" ry="3" transform="rotate('+l[2]+' '+l[0]+' '+l[1]+')" fill="#6a5a34" stroke="'+INK+'" stroke-width="1.2"/>'});
    s+=skRose(40,39,9.5,'#6a1424')+skRose(100,39,9.5,'#7d1a2b')+skRose(51,24,12,'#7d1a2b')+skRose(89,24,12,'#6a1424')+skRose(70,17,13,'#93222f');
  }else s+='<path d="M72 16 L68 25 L75 29 L70 36" stroke="#c8102e" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M70 37 q-2.6 4.6 0 7.4 q2.6 -2.8 0 -7.4z" fill="#c8102e" stroke="'+INK+'" stroke-width="1"/>';
  s+=kEyes(mood,[53,87],54,9,C.pup,C.lc,C.ring,C.sock,C.bc,C.sh);
  if(g)s+='<path d="M41 49 L35 45 M40 54 L34 53 M99 49 L105 45 M100 54 L106 53" stroke="'+INK+'" stroke-width="2.5" stroke-linecap="round"/>';
  s+='<path d="M70 66 C66 66 63 72 65 75 C67 76 69 74 70 73 C71 74 73 76 75 75 C77 72 74 66 70 66Z" fill="'+C.nose+'"/>';
  s+=kMouth(mood,70,79,13,C.mline,C.mfill,C.tc);
  s+='</g></g>';
  /* руки поверх всего: жесты зависят от настроения; позы заданы для левой руки, правая зеркалится */
  var SHL=[31,89],L1=16,L2=15,KH=0.9;
  function arm(w,mirror){ // w=[x,y,угол кисти,сторона изгиба] -> точки плеча, локтя, запястья
    var S=SHL,dx=w[0]-S[0],dy=w[1]-S[1],d=Math.sqrt(dx*dx+dy*dy),R=L1+L2-0.2;
    if(d>R){dx*=R/d;dy*=R/d;d=R}
    var a=(L1*L1-L2*L2+d*d)/(2*d),hh=Math.sqrt(Math.max(0,L1*L1-a*a)),ex=S[0]+a*dx/d+w[3]*hh*(-dy)/d,ey=S[1]+a*dy/d+w[3]*hh*dx/d,wx=S[0]+dx,wy=S[1]+dy,m=mirror?-1:1;
    function X(x){return mirror?140-x:x}
    return {s:[X(S[0]),S[1]],e:[X(ex),ey],w:[X(wx),wy],a:w[2]*m}}
  var CALM=[25,118,176,1],WAVE=[19,66,-8,-1],UP=[20,64,-6,-1];
  var POSE={calm:[CALM,CALM],
    happy:[CALM,WAVE],                       // машет правой
    joy:[UP,UP],                             // обе вверх
    think:[CALM,[42,90,26,1]],               // рука у щеки
    worried:[[44,96,22,1],[44,96,22,1]],     // обе у лица
    sad:[[40,81,20,1],CALM],                 // вытирает слезу
    hungry:[CALM,[48,84,38,1]]};             // зевает, прикрыв рот
  var SHRUG=[20,99,-48,-1];
  var FOLD=[56,120,44,1];if(act==='sleep')POSE.hungry=[FOLD,FOLD];
  if(act==='pay')POSE.joy=[UP,UP];
  if(act==='shrug')POSE.sad=[SHRUG,SHRUG];
  var pz=POSE[mood]||POSE.calm,ar='',jt='',hd='';
  /* кисть: пясть веером, у каждого пальца фаланги; крупно и по косточкам */
  var KN=[[-6.2,-8.2,-14,[4.2,3,2.3]],[-2.1,-10.2,-4,[5,3.5,2.6]],[2.1,-10.2,4,[5,3.5,2.6]],[6.2,-8.2,14,[4.2,3,2.3]]];
  var HB=[],HJ=[];
  KN.forEach(function(k){HB.push([[0,0],[k[0],k[1]]]);var p=[k[0],k[1]];HJ.push(p);
    k[3].forEach(function(l){var r=k[2]*Math.PI/180,q=[p[0]+Math.sin(r)*l,p[1]-Math.cos(r)*l];HB.push([p,q]);p=q;HJ.push(p)})});
  HB.push([[-1.5,-1],[-7,-5.5]]);HJ.push([-7,-5.5]);
  (function(){var p=[-7,-5.5];[3.8,2.8].forEach(function(l){var r=-52*Math.PI/180,q=[p[0]+Math.sin(r)*l,p[1]-Math.cos(r)*l];HB.push([p,q]);p=q;HJ.push(p)})})();
  function hand(x,y,ang){
    var seg=function(wd,col){return HB.map(function(b){return '<path d="M'+b[0][0]+' '+b[0][1]+' L'+b[1][0]+' '+b[1][1]+'" stroke="'+col+'" stroke-width="'+wd+'" fill="none" stroke-linecap="round"/>'}).join('')};
    return '<g transform="translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+ang+') scale('+KH+')">'+seg(8.4,'#fff')+seg(4.1,INK)+seg(2.3,bn)+'</g>'}
  pz.forEach(function(w,i){
    var A=arm(w,i===1);
    ar+=st('M'+A.s[0].toFixed(1)+' '+A.s[1]+' L'+A.e[0].toFixed(1)+' '+A.e[1].toFixed(1)+' L'+A.w[0].toFixed(1)+' '+A.w[1].toFixed(1),5.5,1);
    jt+=SKt([['circle','cx="'+A.s[0]+'" cy="'+A.s[1]+'" r="4.4"',bn]]);
    var wv=(mood==='happy'&&i===1)||(mood==='joy'&&act!=='pay');
    hd+=wv?'<g transform="translate('+A.w[0].toFixed(1)+' '+A.w[1].toFixed(1)+')"><g class="skwave">'+hand(0,0,A.a)+'</g></g>':hand(A.w[0],A.w[1],A.a)});
  if(act==='pay'&&mood==='joy')[[17,40],[123,40]].forEach(function(c){hd+='<g><circle cx="'+c[0]+'" cy="'+c[1]+'" r="8.5" fill="#fff"/><circle cx="'+c[0]+'" cy="'+c[1]+'" r="7" fill="#f5c542" stroke="'+INK+'" stroke-width="1.8"/><text x="'+c[0]+'" y="'+(c[1]+3.6)+'" font-size="10" font-weight="800" text-anchor="middle" fill="'+INK+'" font-family="sans-serif">'+coinS()+'</text></g>'});
  return s+ar+jt+hd}
/* ручки-лозы у ягодок: поза зависит от настроения; точки заданы для левой руки от плеча, правая зеркалится */
function vineArms(mood,SL,SR){
  var D='M0 0 C-16 -4 -22 12 -12 24 C-8 28 -4 24 -7 20',U='M0 -2 C-12 -8 -16 -28 -8 -40 C-4 -44 0 -40 -2 -36',F='M0 0 C-10 -4 -8 -22 6 -24 C12 -25 14 -19 10 -17';
  var POSE={calm:[D,D],happy:[D,U],joy:[U,U],think:[D,F],worried:[F,F],sad:[F,D],hungry:[D,F]},pz=POSE[mood]||POSE.calm;
  function tr(d,S,m){return d.replace(/(-?[\d.]+) (-?[\d.]+)/g,function(_,x,y){return (S[0]+m*x).toFixed(1)+' '+(+S[1]+ +y).toFixed(1)})}
  function one(d,S,m,cls){var a=tr(d,S,m),ln='fill="none" stroke-linecap="round" stroke-linejoin="round"';
    return '<g class="'+cls+'" style="transform-origin:'+S[0]+'px '+S[1]+'px"><path d="'+a+'" stroke="#fff" stroke-width="12" '+ln+'/><path d="'+a+'" stroke="'+INK+'" stroke-width="7.5" '+ln+'/><path d="'+a+'" stroke="#4cc46a" stroke-width="3.6" '+ln+'/></g>'}
  return one(pz[0],SL,1,'arl')+one(pz[1],SR,-1,mood==='happy'?'sw':'arr')}
/* ручки обычных монстриков: поворот вокруг плеча по настроению (l - левая, r - правая) */
function armR(mood,side,sx,sy){var T={calm:[0,0],happy:[0,-155],joy:[160,-160],think:[0,-55],worried:[45,-45],sad:[0,0],hungry:[0,0]}[mood]||[0,0],a=T[side==='l'?0:1];return a?(Math.abs(a)>=100?'translate('+(side==='l'?-6:6)+' -6) ':'')+'rotate('+a+' '+sx+' '+sy+') ':''}
/* пушистый контур: зубчики-шерстинки по эллипсу */
function fuzz(cx,cy,rx,ry,n,amp){var pts='',a0=-Math.PI/2;for(var i=0;i<=n;i++){var a=a0+i*2*Math.PI/n,am=a0+(i-0.5)*2*Math.PI/n;var x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;if(!i){pts+='M'+x.toFixed(1)+' '+y.toFixed(1);continue}var qx=cx+Math.cos(am)*(rx+amp),qy=cy+Math.sin(am)*(ry+amp);pts+=' Q'+qx.toFixed(1)+' '+qy.toFixed(1)+' '+x.toFixed(1)+' '+y.toFixed(1)}return pts+'Z'}
function stkChar(kind,mood,act){
  SKUP='';
  var s=(kind==='skel'||kind==='skelf')?'':'<ellipse cx="70" cy="131" rx="40" ry="6" fill="#000" opacity=".13"/>';
  if(kind==='puff'){var c='#ff6fae',y='#ffd166';
    s+=SK([['path','d="M42 30 L34 6 L58 22Z"',y,EAR('l',50,26,2.0)],['path','d="M98 30 L106 6 L82 22Z"',y,EAR('r',90,26,5.0)],['ellipse','cx="20" cy="88" rx="9" ry="14" transform="'+armR(mood,'l',26,80)+'rotate(20 20 88)"',c],['ellipse','cx="120" cy="88" rx="9" ry="14" transform="'+armR(mood,'r',114,80)+'rotate(-20 120 88)"',c],['ellipse','cx="52" cy="127" rx="12" ry="6"',y],['ellipse','cx="88" cy="127" rx="12" ry="6"',y],['path','d="M58 22 Q62 8 70 14 Q76 4 82 22Z"',c],['path','d="'+fuzz(70,72,46,50,22,6)+'"',c]]);
    s+='<ellipse cx="70" cy="106" rx="30" ry="14" fill="#fff" opacity=".22"/><circle cx="34" cy="52" r="5" fill="#fff" opacity=".35"/><circle cx="104" cy="46" r="4" fill="#fff" opacity=".35"/><path d="M36 64 C38 48 48 36 60 32" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/>';
    s+=mCheeks([36,104],82,'#ff3d8b')+sEyes(mood,[54,86],62,12,c)+mMouth(mood,70,90,20,'down');
  }else if(kind==='slime'){var c='#34d3a0';
    var SWS='class="sw" style="transform-origin:70px 36px"';
    SKMID='<g '+SWS+'><path d="M70 36 Q65 22 70 12" stroke="#fff" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M70 36 Q65 22 70 12" stroke="'+INK+'" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M70 36 Q65 22 70 12" stroke="#1fae82" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>';
    s+=SK([['circle','cx="70" cy="10" r="7"','#ffd166',SWS],['ellipse','cx="15" cy="96" rx="8" ry="13" transform="'+armR(mood,'l',21,92)+'rotate(20 15 96)"',c],['ellipse','cx="125" cy="96" rx="8" ry="13" transform="'+armR(mood,'r',119,92)+'rotate(-20 125 96)"',c],['path','d="M18 114 C12 72 34 32 70 32 C106 32 128 72 122 114 C119 123 111 121 109 113 C107 126 96 128 94 115 C91 129 79 129 77 115 C73 128 61 128 59 115 C56 126 45 125 43 114 C39 123 22 124 18 114Z"',c]]);
    s+='<g '+SWS+'><circle cx="72" cy="8" r="2" fill="#fff"/></g><path d="M30 70 C34 50 50 40 66 38" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/><circle cx="104" cy="60" r="5" fill="#fff" opacity=".35"/><circle cx="112" cy="74" r="3" fill="#fff" opacity=".35"/><circle cx="36" cy="98" r="4" fill="#fff" opacity=".3"/>';
    s+=mCheeks([44,96],86,'#1f9e78')+sEyes(mood,[70],64,19,c)+mMouth(mood,70,94,15,'down');
  }else if(kind==='rat'){var c='#8b94a2',p='#f6b6c4',m='#dde1e7';
    var tl='M102 114 C126 120 134 98 122 90 C113 85 107 96 115 99';
    s+=tailG('<path d="'+tl+'" stroke="#fff" stroke-width="14" fill="none" stroke-linecap="round"/><path d="'+tl+'" stroke="'+INK+'" stroke-width="9" fill="none" stroke-linecap="round"/><path d="'+tl+'" stroke="#f2a7b5" stroke-width="4.5" fill="none" stroke-linecap="round"/>',102,114,mood);
    s+=SK([['path','d="M20 62 C10 46 16 28 28 22 C42 26 56 36 60 48 C52 62 30 70 20 62Z"',c,EAR('l',40,56,1.2)],['path','d="M120 62 C130 46 124 28 112 22 C98 26 84 36 80 48 C88 62 110 70 120 62Z"',c,EAR('r',100,56,3.1)],['ellipse','cx="28" cy="94" rx="8" ry="13" transform="'+armR(mood,'l',35,88)+'rotate(20 28 94)"',c],['ellipse','cx="112" cy="94" rx="8" ry="13" transform="'+armR(mood,'r',105,88)+'rotate(-20 112 94)"',c],['ellipse','cx="54" cy="126" rx="10" ry="5"','#f2a7b5'],['ellipse','cx="86" cy="126" rx="10" ry="5"','#f2a7b5'],['path','d="M70 26 C94 26 108 50 107 80 C106 102 96 116 84 122 C78 125 74 128 70 128 C66 128 62 125 56 122 C44 116 34 102 33 80 C32 50 46 26 70 26Z"',c]]);
    s+='<g '+EAR('l',40,56,1.2)+'><path d="M26 56 C20 46 24 36 31 32 C38 35 45 40 47 46 C42 54 33 59 26 56Z" fill="'+p+'"/></g><g '+EAR('r',100,56,3.1)+'><path d="M114 56 C120 46 116 36 109 32 C102 35 95 40 93 46 C98 54 107 59 114 56Z" fill="'+p+'"/></g><path d="M60 30 L66 16 L72 28 L78 16 L82 31" stroke="'+INK+'" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M42 58 C46 46 54 40 62 38" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".4"/><ellipse cx="70" cy="104" rx="21" ry="17" fill="'+m+'"/>';
    s+=mCheeks([42,98],84,'#f6a5b8')+sEyes(mood,[54,86],62,10,c)+whisk(92)+'<ellipse cx="70" cy="95" rx="7" ry="5" fill="#ff8fab" stroke="'+INK+'" stroke-width="2"/>'+mMouth(mood,70,104,10,'down');
  }else if(kind==='fluff'){var c='#8f6bff',d='#6f4be0',l='#b9a2ff';
    function fz(cx,cy,rx,ry,n,amp){var pts='',a0=-Math.PI/2;for(var i=0;i<=n;i++){var a=a0+i*2*Math.PI/n,am=a0+(i-0.5)*2*Math.PI/n;var x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*ry;if(!i){pts+='M'+x.toFixed(1)+' '+y.toFixed(1);continue}var qx=cx+Math.cos(am)*(rx+amp),qy=cy+Math.sin(am)*(ry+amp);pts+=' Q'+qx.toFixed(1)+' '+qy.toFixed(1)+' '+x.toFixed(1)+' '+y.toFixed(1)}return pts+'Z'}
    function leg(x){return 'M'+(x-9)+' 100 L'+(x-9)+' 120 Q'+(x-11)+' 128 '+(x-5)+' 127 Q'+(x-3)+' 131 '+x+' 128 Q'+(x+3)+' 131 '+(x+5)+' 127 Q'+(x+11)+' 128 '+(x+9)+' 120 L'+(x+9)+' 100Z'}
    var FP={happy:['','u'],joy:['u','u'],think:['','h'],worried:['h','h']}[mood]||['',''];
    function fLeg(k,cx,s){return k==='u'?'translate('+(s*(cx<70?-31:31)).toString().replace('-0','0')+' -44) rotate('+(cx<70?150:-150)+' '+cx+' 117) ':k==='h'?'translate('+(cx<70?-26:26)+' -16) rotate('+(cx<70?60:-60)+' '+cx+' 117) ':''}
    var FL=fLeg(FP[0],56,1),FR=fLeg(FP[1],84,1);
    s+=SK([['path','d="'+fz(34,112,11,14,10,3.5)+'"',d,'class="ft" style="animation-delay:-0.3s"'],['path','d="'+fz(106,112,11,14,10,3.5)+'"',d,'class="ft" style="animation-delay:-2.1s"'],['path','d="'+fz(56,117,11,13,10,3.5)+'"'+(FL?' transform="'+FL+'"':''),c,FL?'class="arl" style="transform-origin:56px 117px"':'class="ft" style="animation-delay:-1.2s"'],['path','d="'+fz(84,117,11,13,10,3.5)+'"'+(FR?' transform="'+FR+'"':''),c,FR?'class="arr" style="transform-origin:84px 117px"':'class="ft" style="animation-delay:-3s"'],
      ['path','d="M42 42 Q30 24 36 6 Q50 20 58 36Z"','#fff1c9'],['path','d="M98 42 Q110 24 104 6 Q90 20 82 36Z"','#fff1c9'],['path','d="'+fz(70,68,46,40,28,5)+'"',c]]);
    s+='<path d="M40 26 l7 -3 M44 33 l7 -3 M100 26 l-7 -3 M96 33 l-7 -3" stroke="#e2c98a" stroke-width="2.5" stroke-linecap="round"/><path d="M34 66 C36 52 46 42 58 38" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".45"/><path d="M28 120 l2 6 M36 122 l0 6 M52 125 l1 5 M60 125 l-1 5 M80 125 l1 5 M88 125 l-1 5 M104 122 l0 6 M112 120 l-2 6" stroke="'+INK+'" stroke-width="2.5" stroke-linecap="round"/>';
    s+=mCheeks([42,98],86,'#ff8fd0')+sEyes(mood,[70],60,19,c)+mMouth(mood,70,90,16,'down');
  }else if(kind==='mouse'){var c='#f5dcb6',p='#ff9fb6';
    s+=tailG('<path d="M104 116 C128 116 132 94 120 90" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round"/><path d="M104 116 C128 116 132 94 120 90" stroke="'+INK+'" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M104 116 C128 116 132 94 120 90" stroke="#f0b4be" stroke-width="3" fill="none" stroke-linecap="round"/>',104,116,mood);
    s+=SK([['circle','cx="31" cy="42" r="24"',c,EAR('l',44,58,0.4)],['circle','cx="109" cy="42" r="24"',c,EAR('r',96,58,2.6)],['ellipse','cx="22" cy="98" rx="9" ry="14" transform="'+armR(mood,'l',30,92)+'rotate(20 22 98)"',c],['ellipse','cx="118" cy="98" rx="9" ry="14" transform="'+armR(mood,'r',110,92)+'rotate(-20 118 98)"',c],['ellipse','cx="54" cy="127" rx="10" ry="6"',p],['ellipse','cx="86" cy="127" rx="10" ry="6"',p],['path','d="M70 44 C96 44 112 64 112 90 C112 114 94 126 70 126 C46 126 28 114 28 90 C28 64 44 44 70 44Z"',c]]);
    s+='<g '+EAR('l',44,58,0.4)+'><circle cx="31" cy="42" r="15" fill="'+p+'"/></g><g '+EAR('r',96,58,2.6)+'><circle cx="109" cy="42" r="15" fill="'+p+'"/></g><ellipse cx="70" cy="110" rx="22" ry="12" fill="#fff6e8"/><path d="M42 66 C46 56 54 52 62 50" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".55"/>';
    s+=mCheeks([38,102],90,p)+sEyes(mood,[54,86],72,11,c)+'<path d="M58 92 L42 89 M58 96 L42 99 M82 92 L98 89 M82 96 L98 99" stroke="'+INK+'" stroke-width="2" stroke-linecap="round"/><ellipse cx="70" cy="87" rx="5" ry="3.8" fill="#ff6f91" stroke="'+INK+'" stroke-width="2"/>'+mMouth(mood,70,96,9,'down')+'<rect x="66" y="99" width="8" height="8" rx="2" fill="#fff" stroke="'+INK+'" stroke-width="2"/>';
  }else if(kind==='frog'){var c='#7bd85a',d='#58b53f';
    s+=SK([['ellipse','cx="13" cy="96" rx="9" ry="14" transform="'+armR(mood,'l',20,90)+'rotate(20 13 96)"',c],['ellipse','cx="127" cy="96" rx="9" ry="14" transform="'+armR(mood,'r',120,90)+'rotate(-20 127 96)"',c],['circle','cx="46" cy="44" r="21"',c],['circle','cx="94" cy="44" r="21"',c],['ellipse','cx="40" cy="126" rx="15" ry="6"',c],['ellipse','cx="100" cy="126" rx="15" ry="6"',c],['path','d="M16 94 C16 64 40 48 70 48 C100 48 124 64 124 94 C124 118 100 127 70 127 C40 127 16 118 16 94Z"',c]]);
    s+='<rect x="26" y="40" width="88" height="14" fill="'+c+'"/><ellipse cx="70" cy="106" rx="32" ry="15" fill="#d6f5b8"/><circle cx="28" cy="84" r="4" fill="'+d+'"/><circle cx="113" cy="88" r="5" fill="'+d+'"/><circle cx="102" cy="68" r="3" fill="'+d+'"/><circle cx="36" cy="66" r="3" fill="'+d+'"/>';
    s+=mCheeks([30,110],82,'#ff9fb6')+sEyes(mood,[46,94],44,12,c)+mMouth(mood,70,72,22,'down');
  }else if(kind==='duck'){var c='#ffd84d';
    s+=SK([['path','d="M62 28 Q62 8 76 12 Q68 18 74 28Z"',c],['ellipse','cx="22" cy="90" rx="10" ry="16" transform="'+armR(mood,'l',28,82)+'rotate(20 22 90)"',c],['ellipse','cx="118" cy="90" rx="10" ry="16" transform="'+armR(mood,'r',112,82)+'rotate(-20 118 90)"',c],['ellipse','cx="54" cy="127" rx="13" ry="5"','#ff9a3c'],['ellipse','cx="86" cy="127" rx="13" ry="5"','#ff9a3c'],['path','d="M70 26 C100 26 118 50 118 82 C118 110 98 126 70 126 C42 126 22 110 22 82 C22 50 40 26 70 26Z"',c]]);
    s+='<ellipse cx="70" cy="110" rx="26" ry="12" fill="#fff4b8"/><path d="M38 52 C42 42 50 36 60 34" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".6"/>';
    s+=mCheeks([36,104],86,'#ff9fb6')+sEyes(mood,[52,88],62,11,c)+duckBeak(mood);
  }else if(kind==='cat'){var c='#ffa45c',d='#e8783a',w='#fff1e0';
    s+=SK([['path','d="M26 64 L32 16 L64 42Z"',c,EAR('l',42,54,0.8)],['path','d="M114 64 L108 16 L76 42Z"',c,EAR('r',98,54,4.2)],['ellipse','cx="14" cy="100" rx="8" ry="13" transform="'+armR(mood,'l',18,94)+'rotate(20 14 100)"',c],['ellipse','cx="126" cy="100" rx="8" ry="13" transform="'+armR(mood,'r',122,94)+'rotate(-20 126 100)"',c],['ellipse','cx="52" cy="126" rx="12" ry="6"',w],['ellipse','cx="88" cy="126" rx="12" ry="6"',w],['path','d="M70 34 C102 34 120 58 120 86 C120 112 98 126 70 126 C42 126 20 112 20 86 C20 58 38 34 70 34Z"',c]]);
    s+='<g '+EAR('l',42,54,0.8)+'><path d="M35 52 L38 28 L55 42Z" fill="#ff9fb6"/></g><g '+EAR('r',98,54,4.2)+'><path d="M105 52 L102 28 L85 42Z" fill="#ff9fb6"/></g><path d="M62 38 L64 52 M70 36 L70 52 M78 38 L76 52 M22 80 L34 82 M22 92 L34 90 M118 80 L106 82 M118 92 L106 90" stroke="'+d+'" stroke-width="4" stroke-linecap="round"/><ellipse cx="70" cy="96" rx="24" ry="15" fill="'+w+'"/>';
    s+=mCheeks([36,104],92,'#ff8f8f')+sEyes(mood,[52,88],72,11,c)+whisk(92)+'<path d="M64 87 L76 87 L70 94Z" fill="#ff6f91" stroke="'+INK+'" stroke-width="2" stroke-linejoin="round"/>'+mMouth(mood,70,97,11,'down');
  }else if(kind==='straw'){var c='#e3213a',g='#4cc46a',gd='#2f9a4d';
    var sd='';[[32,58],[108,58],[70,47],[48,114],[92,114],[70,118],[24,84],[116,84],[40,40],[100,40]].forEach(function(q){sd+='<ellipse cx="'+q[0]+'" cy="'+q[1]+'" rx="2.4" ry="3.6" fill="#ffe9a6"/>'});
    function vine(d,cls,ox,oy,lf){return '<g class="'+cls+'" style="transform-origin:'+ox+'px '+oy+'px"><path d="'+d+'" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" stroke="'+INK+'" stroke-width="7.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" stroke="'+g+'" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'}
    s+=SK([['ellipse','cx="54" cy="127" rx="12" ry="6"',gd],['ellipse','cx="86" cy="127" rx="12" ry="6"',gd],
      ['path','d="M70 32 C100 26 126 40 123 72 C120 102 96 126 70 126 C44 126 20 102 17 72 C14 40 40 26 70 32Z"',c],
      ['path','d="M68 38 C56 22 36 22 24 34 C34 48 54 50 68 42Z"',g,EAR('l',66,40,1.4)],['path','d="M72 38 C84 22 104 22 116 34 C106 48 86 50 72 42Z"',g,EAR('r',74,40,3.6)],['path','d="M64 36 C58 24 62 12 70 6 C78 12 82 24 76 36Z"',g]]);
    s+=''+sd+'<path d="M30 66 C32 52 42 42 54 40" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".4"/><path d="M70 40 L70 14 M42 34 L52 40 M98 34 L88 40" stroke="'+gd+'" stroke-width="2" stroke-linecap="round" opacity=".7"/>';
    s+=mCheeks([36,104],88,'#ff8fa0')+sEyes(mood,[54,86],66,11,c)+mMouth(mood,70,92,15,'down')+vineArms(mood,[24,84],[116,84]);
  }else if(kind==='cher'){var c='#cc1632',d='#7a0b24',g='#4cc46a';
    var zz=(mood==='hungry'),CS='class="sw" style="transform-origin:70px 28px"',st1=zz?'M44 68 Q44 55 70 47':'M44 68 Q44 42 70 26',st2=zz?'M96 68 Q96 55 70 47':'M96 68 Q96 42 70 26',st3=zz?'M70 47 Q71 43 75 44':'M70 26 Q72 18 80 14',lf=zz?'M75 44 C80 38 92 37 99 42 C95 51 83 52 75 44Z':'M80 14 C86 4 102 2 112 9 C106 22 90 24 80 14Z';
    function tr(d,w,col){return '<path d="'+d+'" stroke="'+col+'" stroke-width="'+w+'" fill="none" stroke-linecap="round"/>'}
    function vn(d,cls,ox,oy){return '<g class="'+cls+'" style="transform-origin:'+ox+'px '+oy+'px"><path d="'+d+'" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" stroke="'+INK+'" stroke-width="7.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="'+d+'" stroke="'+g+'" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'}
    SKMID='<g '+CS+'>'+[st1,st2,st3].map(function(d){return tr(d,13,'#fff')}).join('')+[st1,st2,st3].map(function(d){return tr(d,8,INK)}).join('')+[st1,st2,st3].map(function(d){return tr(d,3.6,'#7a9a3a')}).join('')+'</g>';
    s+=SK([['path','d="'+lf+'"',g,CS],['ellipse','cx="44" cy="127" rx="11" ry="6"',d],['ellipse','cx="96" cy="127" rx="11" ry="6"',d],['circle','cx="44" cy="94" r="28"',c],['circle','cx="96" cy="94" r="28"',c]]);
    s+='<path d="M24 86 C25 76 31 70 38 68" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".45"/><path d="M76 86 C77 76 83 70 90 68" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".45"/><path d="M38 68 Q44 73 50 68 M90 68 Q96 73 102 68" stroke="'+d+'" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".7"/>';
    s+=mCheeks([29,59,81,111],100,'#ff7a95')+sEyes(mood,[36,52,88,104],90,7,c)+mMouth(mood,44,103,8,'down')+mMouth(mood,96,103,8,'down')+vineArms(mood,[20,94],[120,94]);
  }else if(kind==='skel'||kind==='skelf'){
    s+=skelChar(kind==='skelf',mood,act);
  }
  if(SKUP){s+=SKUP;SKUP=''}
  return s;
}

function monster(mood,size,kind,lvl,act,look){
  kind=kind||petKind();
  if(!STKCROWN[kind])kind='puff';
  look=look||petLook();
  var isSk=(kind==='skel'||kind==='skelf'),s=stkChar(kind,mood,(mood==='hungry'&&isSk)?'sleep':act),crown=STKCROWN[kind];
  if(look.hue)s='<g filter="url(#hr'+look.hue+')">'+s+'</g>';
  if(lvl>=5)s+='<path d="M120 50 l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2z M16 40 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5-4 -4-1.5 4-1.5z" fill="#ffd166"/>';
  var acc=look.acc;
  if(!acc){acc=[];if(look.head&&look.head!=='none')acc.push({id:look.head,x:0,y:0,s:1,r:0});if(look.face)acc.push({id:look.face,x:0,y:0,s:1,r:0});if(look.head==='')look={acc:acc,auto:true}}
  if(look.auto){var ah=inSeason()?'santa':(lvl>=8?'crown':'');if(ah&&!acc.some(function(o){return accIsHead(o.id)}))acc=[{id:ah,x:0,y:0,s:1,r:0}].concat(acc)}
  acc.forEach(function(it){
    if(accIsHead(it.id)){var tp=headAnchor(kind,it.id);s+=accHead(it.id,tp[0]+(it.x||0),tp[1]+(it.y||0),tp[2]*(it.s||1),tp[3]+(it.r||0))}
    else{var fg=accFace(it.id,kind);if(it.x||it.y||(it.s&&it.s!==1)||it.r){var fe=EYEG[kind]||EYEG.puff,fcx=fe[0].reduce(function(a,b){return a+b},0)/fe[0].length,fcy=fe[1];fg='<g transform="translate('+(fcx+(it.x||0))+' '+(fcy+(it.y||0))+') rotate('+(it.r||0)+') scale('+(it.s||1)+') translate('+(-fcx)+' '+(-fcy)+')">'+fg+'</g>'}s+=fg}});
  if(mood==='hungry'){ /* спит на боку в кроватке, одеяло до глазок */
    s=s.replace('<ellipse cx="70" cy="131" rx="40" ry="6" fill="#000" opacity=".13"/>','');
    if(!isSk)s=s.replace(/<g class="tail"[^>]*>[\s\S]*?<\/g>/g,'');
    var eg=EYEG[kind]||EYEG.puff,sc0=.78,cx0=76,cy0=80,xe=Math.round(cx0+(eg[1]+eg[2]+4-70)*sc0),ch=(kind==='cher'),
        stP=function(cx,cy,R){var p=[];for(var i=0;i<10;i++){var q=-Math.PI/2+i*Math.PI/5,rr=i%2?R*.45:R;p.push((cx+Math.cos(q)*rr).toFixed(1)+' '+(cy+Math.sin(q)*rr).toFixed(1))}return 'M'+p.join('L')+'Z'},
        gold='#ffc94a',TA='var(--accent)',TL='color-mix(in srgb,var(--accent) 55%,#fff)',DR='color-mix(in srgb,var(--accent) 32%,#fff)',PL='color-mix(in srgb,var(--accent) 24%,#fff)',SK='color-mix(in srgb,var(--accent) 62%,#fff)',W1='color-mix(in srgb,var(--accent) 26%,#7a4e33)',W2='color-mix(in srgb,var(--accent) 22%,#9a6a45)',W3='color-mix(in srgb,var(--accent) 18%,#b37d52)',
        pil=function(x,y,rx,ry){return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="#fff" stroke="#fff" stroke-width="5"/><ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" style="fill:'+PL+'" stroke="'+INK+'" stroke-width="1.8"/><ellipse cx="'+x+'" cy="'+y+'" rx="'+(rx-3)+'" ry="'+(ry-2.4)+'" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="1.8 1.8"/><path d="M'+(x-rx*.55)+' '+(y-ry*.15)+'Q'+x+' '+(y+ry*.3)+' '+(x+rx*.55)+' '+(y-ry*.15)+'" fill="none" stroke="#f3a4c3" stroke-width="1.4" stroke-linecap="round"/><circle cx="'+(x-rx-1)+'" cy="'+y+'" r="2.2" fill="'+gold+'" stroke="'+INK+'" stroke-width="1"/><circle cx="'+(x+rx+1)+'" cy="'+y+'" r="2.2" fill="'+gold+'" stroke="'+INK+'" stroke-width="1"/>'},
        twist=function(x,y0,y1){var d='';for(var Y=y0;Y<y1;Y+=3.4)d+='M'+x+' '+(Y+3)+'L'+(x+8)+' '+Y;return '<path d="'+d+'" stroke="#5e3a22" stroke-width="1.3" stroke-linecap="round" fill="none"/>'},
        skirt=function(x0,x1,y){var d='M'+x0+' '+y,n=Math.round((x1-x0)/9),w=(x1-x0)/n;for(var i=0;i<n;i++)d+='q'+(w/2)+' 9 '+w+' 0';return d+'V'+(y-4)+'H'+x0+'Z'},
        drape='M3 6H40Q37 26 29 42Q22 56 25 68Q31 90 40 114H3Z',
        bedB='<path d="'+drape+'" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><path d="'+drape+'" style="fill:'+DR+'" stroke="'+INK+'" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 10Q16 40 24 66M24 10Q28 36 29 52M10 78Q14 98 20 112" stroke="#f08fb8" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M3 6H42" stroke="'+gold+'" stroke-width="3.2" stroke-linecap="round"/><path d="M3 6H42" stroke="'+INK+'" stroke-width="1" opacity=".5"/><path d="M21 66Q26 70 31 66" stroke="'+gold+'" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M26 68V80" stroke="'+gold+'" stroke-width="1.8"/><circle cx="26" cy="82" r="2.6" fill="'+gold+'" stroke="'+INK+'" stroke-width="1"/>'+
          stkG([['M3 40Q3 24 12 20Q21 24 21 40V132H3Z',W2],['M125 82Q125 78 129 76Q133 78 139 78V132H125Z',W2],['M3 112H139V126H3Z',W3],['M6 124H16V137H6Z',W1],['M126 124H136V137H126Z',W1],['M17 104H128Q131 104 131 108V116H17Z','#fffaf2']],4)+
          '<path d="'+skirt(17,127,118)+'" style="fill:'+SK+'" stroke="'+INK+'" stroke-width="1.5" stroke-linejoin="round"/>'+twist(7,124,136)+twist(127,124,136)+
          '<path d="M7 44Q7 31 12 29Q17 31 17 44V98Q12 102 7 98Z" style="fill:'+W3+'" stroke="'+INK+'" stroke-width="1.2"/><path d="'+stP(12,60,4.5)+'" fill="'+gold+'" stroke="'+INK+'" stroke-width="1"/><path d="M9.5 76Q12 72 14.5 76Q12 82 9.5 76Z" fill="#ff8fbc" stroke="'+INK+'" stroke-width="1"/><circle cx="12" cy="17" r="3.8" fill="'+gold+'" stroke="'+INK+'" stroke-width="1.5"/><circle cx="133" cy="73" r="3.2" fill="'+gold+'" stroke="'+INK+'" stroke-width="1.4"/><path d="M3 112H139" stroke="'+gold+'" stroke-width="1.6"/>'+
          (ch?pil(48,86,31,14)+pil(108,86,31,14):pil(46,95,27,13)),
        quilt=function(x0,x1,y0,y1){var q='';for(var X=x0-40;X<x1;X+=14)q+='M'+X+' '+y0+'L'+(X+(y1-y0))+' '+y1+'M'+(X+(y1-y0))+' '+y0+'L'+X+' '+y1;return '<path d="'+q+'" stroke="#fff" stroke-width="1" opacity=".22" fill="none"/>'},
        em=function(pts){return pts.map(function(p){return '<path d="'+stP(p[0],p[1],p[2])+'" fill="'+gold+'" stroke="'+INK+'" stroke-width=".9" stroke-linejoin="round"/>'}).join('')},
        bedF,w1,top,i,sc='';
    if(!ch){
      w1='M'+xe+' 46C'+(xe-5)+' 58 '+(xe-5)+' 70 '+xe+' 82C'+(xe-5)+' 94 '+(xe-5)+' 106 '+xe+' 124';
      for(i=0;i<9;i++)sc+='M'+(xe+2)+' '+(48+i*8.4).toFixed(1)+'a4.2 4.2 0 0 0 0 8.4';
      var qc='M'+xe+' 46H128Q138 46 138 56V120Q138 124 134 124H'+xe+'Z';
      bedF='<clipPath id="bqc"><path d="'+qc+'"/></clipPath>'+stkG([[w1+'L134 124Q138 124 138 120V56Q138 46 128 46Z',TA]],4)+'<g clip-path="url(#bqc)">'+quilt(xe,138,46,124)+'</g>'+em([[xe+26,64,4.4],[xe+46,92,3.6],[xe+22,104,3],[xe+58,60,3]])+'<path d="M'+(xe+36)+' 112a6 6 0 1 0 5 8a4.4 4.4 0 1 1 -5 -8Z" fill="'+gold+'" stroke="'+INK+'" stroke-width=".9"/>'+
        '<path d="'+sc+'" fill="#fff" stroke="'+INK+'" stroke-width="1.5"/><path d="M'+(xe+3)+' 46C'+(xe+3)+' 70 '+(xe+3)+' 100 '+(xe+3)+' 124" stroke="#fff" stroke-width="0" fill="none"/>';
      s=bedB+'<g transform="translate('+cx0+' '+cy0+') rotate(-90) scale('+sc0+') translate(-70 -70)"><g class="lyb" style="transform-origin:70px 70px">'+s+'</g></g>'+bedF}
    else{ /* вишенки лежат вдоль кровати, каждая на своей подушке */
      top=90;
      for(i=0;i<14;i++)sc+='M'+(17+i*8.5)+' '+(top-3+(i%2?0:0))+'a4.2 4.2 0 0 1 8.5 0';
      var qc2='M16 '+top+'H136V120Q136 126 130 126H22Q16 126 16 120Z';
      bedF='<clipPath id="bqc"><path d="'+qc2+'"/></clipPath>'+stkG([['M16 '+top+'H136V120Q136 126 130 126H22Q16 126 16 120Z',TA]],4)+'<g clip-path="url(#bqc)">'+quilt(16,136,top,124)+'</g>'+em([[40,106,4],[78,112,3.4],[112,104,4]])+'<path d="'+sc+'" fill="#fff" stroke="'+INK+'" stroke-width="1.5"/>';
      s=bedB+'<g transform="translate(75 82) rotate(-5) scale(.8) translate(-70 -94)"><g class="lyb" style="transform-origin:70px 94px">'+s+'</g></g>'+bedF}}
  if(mood==='think'){var qa='x="103" y="40" font-size="42" font-weight="900" font-family="sans-serif" stroke-linejoin="round"';s+='<text '+qa+' style="fill:#fff;stroke:#fff;stroke-width:11px">?</text><text '+qa+' style="fill:#ffd166;stroke:'+INK+';stroke-width:5px;paint-order:stroke">?</text>'}
  if(mood==='worried')s+='<path d="M118 44 q-5 8 0 11 q5-3 0-11z" fill="#7cc7ff"/>';
  if(mood==='joy')s+='<path d="M20 30 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5-6 -6-2.5 6-2.5z M118 22 l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2z M124 70 l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5-3.5 -3.5-1.5 3.5-1.5z" fill="#ffd166"/>';
  if(mood==='hungry'){var cl=[[102,27,8],[113,19,10],[125,24,9],[117,31,8],[107,32,6]],cc='';
    cc+=cl.map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+c[2]+'" fill="#fff" stroke="#fff" stroke-width="10"/>'}).join('')+[[94,41,3.2],[89,47,2]].map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+c[2]+'" fill="#fff" stroke="#fff" stroke-width="8"/>'}).join('');
    cc+=cl.map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+c[2]+'" fill="#fff" stroke="'+INK+'" stroke-width="3.6"/>'}).join('')+[[94,41,3.2],[89,47,2]].map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+c[2]+'" fill="#fff" stroke="'+INK+'" stroke-width="3"/>'}).join('');
    cc+=cl.map(function(c){return '<circle cx="'+c[0]+'" cy="'+c[1]+'" r="'+(c[2]-1.8)+'" fill="#fff"/>'}).join('');
    s+='<g class="zzz">'+cc+'<text x="115" y="30" font-size="15" font-weight="900" text-anchor="middle" font-family="sans-serif" style="fill:'+INK+'">Zzz</text></g>'}
  return '<svg viewBox="0 0 140 140" width="'+size+'" height="'+size+'" role="img" aria-label="Монстрик '+esc(petName())+'" data-mood="'+mood+'" class="'+(mood==='hungry'?'lying':'')+'" style="display:block;max-width:100%;overflow:visible"><g class="trk">'+s+'</g></svg>';
}

function magicSetPet(partial){
  S.pet = Object.assign({}, S.pet||{}, partial||{});
  global.MAGIC_PET_STATE = S;
  return S.pet;
}
function magicMonster(mood,size,kind,lvl,act){
  var k = kind || (S.pet && S.pet.kind) || 'fluff';
  return monster(mood||'happy', size||104, k, lvl||5, act||'', {acc:[],hue:0,auto:false});
}
function magicBg(sc,tall){return bgSvg(sc,!!tall)}
global.MagicMonsters = {
  MONS: MONS, PTHEME: PTHEME, THNAME: THNAME, BGS: BGS,
  monster: magicMonster, bgSvg: magicBg, bgHtml: bgHtml,
  petThemeCss: petThemeCss, petVars: petVars, hsl: hsl,
  setPet: magicSetPet, getPet: function(){return S.pet},
  petKind: petKind, HUE_FILTERS: "<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\" focusable=\"false\"><defs><filter id=\"hr50\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"hueRotate\" values=\"50\"/></filter><filter id=\"hr110\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"hueRotate\" values=\"110\"/></filter><filter id=\"hr170\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"hueRotate\" values=\"170\"/></filter><filter id=\"hr230\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"hueRotate\" values=\"230\"/></filter><filter id=\"hr290\" x=\"-20%\" y=\"-20%\" width=\"140%\" height=\"140%\" color-interpolation-filters=\"sRGB\"><feColorMatrix type=\"hueRotate\" values=\"290\"/></filter></defs></svg>"
};
})(typeof window!=='undefined'?window:globalThis);
