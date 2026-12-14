const { test, expect } = require('@playwright/test');
const KEY='podkopka-v1';
const IDS=['fluff','puff','slime','rat','mouse','frog','duck','cat','skel','skelf','straw','cher','rozhastik','octopus','one_eye','tonguey','puhlik','rozhok','ushastik','listik'];
const boot=async(page,pet={},hour=12)=>{
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.addInitScript(({key,pet,hour})=>{
  Date.prototype.getHours=()=>hour;
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,seenVer:'2026-11-20a',cur:'RUB',dayLimit:300,g2L:13,g2Stars:5760,accounts:[{id:'a',name:'Карта',type:'main',start:5000}],entries:[],recur:[],rare:[],incomes:[],rules:[],pet:{kind:'fluff',name:'Вупсень',bg:0,size:'m',acc:[],accK:'fluff',...pet}}));
 },{key:KEY,pet,hour});
 await page.goto('/index.html');await expect(page.locator('h1')).toHaveText('Кошелёк');
};
const open=async p=>{await p.locator('[data-a=petPick]').click();await expect(p.locator('.pet-style-grid')).toBeVisible()};
const choose=async(p,v)=>p.locator('[data-a=petStyle][data-v='+v+']').click();
const save=async p=>{await p.locator('#ov form button[type=submit]').click();await expect(p.locator('#ov .sheet')).toHaveCount(0)};
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
for(const w of [320,390])test('переключатель, все 20, имя и настройки сохраняются '+w,async({page})=>{
 await page.setViewportSize({width:w,height:820});
 const acc=[{id:'santa',x:3,y:-5,s:1.15,r:8},{id:'mask',x:1,y:0,s:1,r:0}];
 await boot(page,{acc,art:'classic',hue:50,size:'l',theme:'puff',bg:'sun',bgo:80});
 await expect(page.locator('.mbox image.gl-sprite')).toHaveCount(1);
 await open(page);
 await expect(page.locator('[data-a=petStyle][data-v=glossy]')).toHaveAttribute('aria-pressed','true');
 await choose(page,'flat');
 await expect(page.locator('#pvm svg[data-flat="1"]')).toHaveCount(1);
 await expect(page.locator('.mgrid .mopt')).toHaveCount(20);
 for(const id of IDS)expect(await page.locator('.mgrid .mopt[data-v='+id+'] svg[data-flat="1"] .flat-sprite :is(path,ellipse,circle,rect)').count(),id).toBeGreaterThan(10);
 const overflow=await page.locator('#ov .sheet').evaluate(e=>e.scrollWidth-e.clientWidth);expect(overflow).toBeLessThanOrEqual(1);
 await page.locator('#p_name').fill('Вупсень новый');
 await choose(page,'glossy');await expect(page.locator('#p_name')).toHaveValue('Вупсень новый');
 await choose(page,'flat');await save(page);
 const profile=(await state(page)).pet;
 expect(profile).toMatchObject({kind:'fluff',name:'Вупсень новый',visualStyle:'flat',hue:50,size:'l',theme:'puff',bg:'sun',bgo:80,acc});
 await expect(page.locator('.mbox svg[data-flat="1"]')).toHaveCount(1);
 await expect(page.locator('.mbox [data-acc=santa]')).toHaveCount(1);
 await expect(page.locator('.mbox [data-acc=mask]')).toHaveCount(0);
 await page.reload();await expect(page.locator('.mbox svg[data-flat="1"]')).toHaveCount(1);
 await open(page);await choose(page,'glossy');await page.locator('#ov [data-a=close]').last().click();
 await expect(page.locator('.mbox svg[data-flat="1"]')).toHaveCount(1);
 await open(page);await choose(page,'glossy');await save(page);
 await expect(page.locator('.mbox image.gl-sprite')).toHaveCount(1);
 expect((await state(page)).pet.acc).toEqual(acc);
});
test('все 20 плоских персонажей: выбор и превью',async({page})=>{
 await boot(page,{visualStyle:'flat'});await open(page);
 for(const id of IDS){
   await page.locator('.mgrid .mopt[data-v='+id+']').click();
   await expect(page.locator('#pvm svg[data-flat="1"]')).toHaveCount(1);
   const shapes=await page.locator('#pvm .flat-sprite :is(path,ellipse,circle,rect)').count();
   expect(shapes,id).toBeGreaterThan(10);
   expect(await page.locator('#pvm svg').evaluate(e=>/NaN|undefined/.test(e.outerHTML)),id).toBe(false);
 }
});
test('плоская реакция меняет кадр, сальто и возврат к подсказке',async({page})=>{
 await boot(page,{kind:'octopus',visualStyle:'flat'});
 await page.evaluate(()=>{window._tapBag=['flip'];document.querySelector('.mbox').click()});
 await expect(page.locator('.mbox .trk')).toHaveClass(/gl-flipping/);
 await expect(page.locator('.mbox .flat-sprite')).toHaveAttribute('data-flat-frame','flip');
 await expect(page.locator('.mbox .trk')).not.toHaveClass(/gl-flipping/,{timeout:3500});
 await expect(page.locator('.mbox svg[data-flat="1"]')).toHaveCount(1);
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();
 await expect(page.locator('.mbox svg[data-flat="1"]')).toHaveCount(1);
});
test('сон без очков и будильника, тап не запускает сальто',async({page})=>{
 await boot(page,{visualStyle:'flat',acc:[{id:'d3',x:0,y:0,r:0,s:1}]},2);
 await expect(page.locator('.mbox svg.lying[data-flat="1"]')).toHaveCount(1);
 await expect(page.locator('.mbox .flat-sprite')).toHaveAttribute('data-flat-frame','sleep');
 await expect(page.locator('.mbox .gl-face')).toHaveCount(0);
 await page.locator('.mbox').click();
 await expect(page.locator('.mbox .flat-sprite')).toHaveAttribute('data-flat-frame','sleep');
});
test('2D гардероб: 20 героев, сохранение наряда, посадка, магия',async({page})=>{
 await page.clock.setFixedTime(new Date(2026,11,8,12));
 const acc=[{id:'moon-beret',x:3,y:-4,s:1.15,r:8},{id:'star-brooch',x:0,y:0,s:1,r:0},{id:'d3',x:0,y:0,s:1,r:0}];
 await boot(page,{visualStyle:'flat',acc,orbitStar:true,firefly:true,fireflyColor:'pink'});
 await expect(page.locator('.mbox .pet-orbit-front')).toHaveCount(1);
 await expect(page.locator('.mbox .pet-firefly')).toHaveAttribute('data-firefly-color','pink');
 await open(page);
 for(const id of IDS)for(const item of acc){
  const fit=page.locator('.mgrid .mopt[data-v='+id+'] [data-fit='+item.id+']');
  await expect(fit).toHaveCount(1);
  expect(await fit.locator('path,ellipse,circle,rect').count(),id+' '+item.id).toBeGreaterThan(0);
 }
 await page.locator('[data-a=petTab][data-v=outfit]').click();
 await expect(page.locator('.otile[data-v=moon-beret] svg')).toHaveCount(1);
 await page.locator('#pfit summary').click();await page.locator('[data-a=petPlt][data-v="0"]').click();
 const fit=page.locator('#pvm [data-fit=moon-beret]'),prev=await fit.getAttribute('transform');
 await page.locator('#plbox').click({position:{x:105,y:40}});await expect(fit).not.toHaveAttribute('transform',prev);
 await save(page);
 const profile=(await state(page)).pet;
 expect(profile.visualStyle).toBe('flat');expect(profile.acc[0].x).not.toBe(3);
 expect(profile.acc.slice(1)).toEqual(acc.slice(1));expect(profile.orbitStar).toBe(true);expect(profile.fireflyColor).toBe('pink');
});

test('2D Скелетон и Скелетесса — прежний силуэт без ног, 3D не меняется',async({page})=>{
 await page.setViewportSize({width:320,height:820});
 await boot(page,{visualStyle:'flat',acc:[{id:'d3',x:0,y:0,s:1,r:0},{id:'star-brooch',x:0,y:0,s:1,r:0}]});
 await open(page);
 for(const id of ['skel','skelf']){
  await page.locator('.mgrid .mopt[data-v='+id+']').click();
  const sprite=page.locator('#pvm .flat-sprite');
  await expect(sprite.locator('g[transform="translate(0 -16)"]')).toHaveCount(1);
  await expect(sprite.locator('g[transform="translate(9 -1) scale(.87)"]')).toHaveCount(0);
  await expect(sprite.locator('path[d^="M56 109Q56 105"],path[d^="M79 105Q83 105"]')).toHaveCount(0);
  await expect(page.locator('#pvm [data-fit=d3]')).toHaveAttribute('transform','translate(70 48.4) rotate(0) scale(1) translate(-70 -48.4)');
  await expect(page.locator('#pvm [data-fit=star-brooch]')).toHaveAttribute('transform','translate(84 109) rotate(0) scale(0.92)');
  await choose(page,'glossy');await expect(page.locator('#pvm image.gl-sprite')).toHaveCount(1);
  await choose(page,'flat');
 }
 await save(page);await page.reload();
 await expect(page.locator('.mbox .flat-sprite g[transform="translate(0 -16)"]')).toHaveCount(1);
 await expect(page.locator('.mbox .flat-sprite path[d^="M56 109Q56 105"],.mbox .flat-sprite path[d^="M79 105Q83 105"]')).toHaveCount(0);
});
