const {test,expect}=require('@playwright/test');
const key='podkopka-v1';
async function boot(page,{stars=360,width=320,hour=12,equipped=[],kind='fluff',bg='sun'}={}){
 await page.setViewportSize({width,height:800});
 await page.clock.setFixedTime(new Date(2026,11,8,hour));
 await page.route(url=>!/^(localhost|127\.0\.0\.1)$/.test(url.hostname),route=>route.abort());
 await page.addInitScript(({key,stars,equipped,kind,bg})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cur:'RUB',dayLimit:300,
   g2L:Math.floor(Math.sqrt(stars/40))+1,g2Stars:stars,accounts:[{id:'m',name:'Карта',type:'main',start:8000}],
   entries:[],recur:[],incomes:[],rules:[],rare:[],pet:{name:'Вупсень',kind,bg,accK:kind,acc:equipped}}));
 },{key,stars,equipped,kind,bg});
 await page.goto('/index.html');
 return page.getByRole('dialog');
}
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const waitSave=d=>d.getByRole('button',{name:'Сохранить',exact:true});
const tile=(d,id)=>d.locator(`.otile[data-v=${id}]`);
const item=(id,x=0)=>({id,x,y:0,s:1,r:0});
async function open(page,d,tab){await page.locator('.monster [data-a=petPick]').click();await d.getByRole('tab',{name:tab,exact:true}).click()}
for(const [id,stars,tab] of [['star-brooch',160,'Наряд'],['picnic',160,'Фон'],['pet-hair',360,'Наряд'],['velvet-cape',640,'Наряд']]){
 test(`${id} unlocks at ${stars} ★, try before but save only after`,async({page})=>{
  const d=await boot(page,{stars:stars-1,equipped:[item('bow',4)]});
  await open(page,d,tab);await tile(d,id).click();await expect(waitSave(d)).toBeDisabled();
  if(tab==='Фон')await expect(d.locator('#pvbg img')).toHaveAttribute('src',/picnic\.webp$/);
  else await expect(d.locator(`#pvm .gl-early-front [data-fit=${id}]`)).toHaveCount(1);
  await page.keyboard.press('Escape');await expect(d).toBeHidden();
  await page.evaluate(({key,stars})=>{const s=JSON.parse(localStorage.getItem(key));s.g2Stars=stars;localStorage.setItem(key,JSON.stringify(s));},{key,stars});
  await page.reload();await open(page,d,tab);await tile(d,id).click();
  await expect(waitSave(d)).toBeEnabled();await waitSave(d).click();await page.reload();
  const pet=(await read(page)).pet;
  expect(pet.acc[0]).toMatchObject(item('bow',4));
  if(tab==='Фон'){
   const art=page.locator('.monster .mbgl img');await expect(art).toHaveAttribute('src',/picnic\.webp$/);
   await expect.poll(()=>art.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
  }else expect(pet.acc.map(o=>o.id)).toContain(id);
 });
}
test('apparel preview keeps all three saved items and requires removing one',async({page})=>{
 const d=await boot(page,{stars:40,equipped:[item('bow',8),item('coin'),item('flower')]});
 await page.locator('.prog [data-v=prog]').click();
 await page.locator('.early-reward-links [data-v=star-brooch]').click();
 await expect(d.locator('#pvm [data-fit=bow]')).toBeVisible();
 await expect(d.locator('#pvm [data-fit=coin]')).toBeVisible();
 await expect(d.locator('#pvm [data-fit=flower]')).toBeVisible();
 await expect(d.locator('#pvm [data-fit=star-brooch]')).toBeVisible();
 await expect(waitSave(d)).toBeDisabled();
 await page.keyboard.press('Escape');
 expect((await read(page)).pet.acc).toEqual([item('bow',8),item('coin'),item('flower')]);
});
test('all 20 monster thumbnails render clothing, with sprite between cape and clasp',async({page})=>{
 const d=await boot(page,{stars:640,equipped:[item('star-brooch'),item('pet-hair'),item('velvet-cape')],bg:'picnic',width:390});
 await page.locator('.monster [data-a=petPick]').click();
 const models=d.locator('.mopt');
 await expect(models).toHaveCount(20);
 const results=await models.evaluateAll(nodes=>nodes.map(el=>{
  const trk=el.querySelector('.trk'),parts=[...trk.children],child=sel=>parts.findIndex(p=>p.matches(sel));
  const idx=child('.gl-sprite'),back=child('.gl-early-back'),front=child('.gl-early-front[data-acc=velvet-cape]');
  const hair=trk.querySelector('[data-fit=pet-hair] path'),brooch=trk.querySelector('[data-fit=star-brooch]');
  return [el.dataset.v,back>=0&&back<idx&&idx<front,hair?.getAttribute('d'),brooch?.getAttribute('transform')];
 }));
 expect(results.every(([,ok,h,s])=>ok&&h&&s)).toBe(true);
 expect(new Set(results.map(r=>r[2])).size).toBeGreaterThanOrEqual(7);
 const find=id=>results.find(r=>r[0]===id);
 expect(find('fluff')[2]).not.toBe(find('duck')[2]);
 expect(find('fluff')[3]).not.toBe(find('octopus')[3]);
 if(process.env.EARLY_CLOTHES_SCREEN){
  const view=await models.evaluateAll(nodes=>nodes.map(el=>[el.querySelector('b').textContent,el.querySelector('.mpic svg').outerHTML]));
  await page.setViewportSize({width:980,height:760});
  await page.evaluate(view=>{
   document.body.innerHTML='<section id="fit-sheet" style="color:#fef9ff;background:#170f2b;padding:14px 18px;font:18px system-ui"><h2 style="margin:0 0 10px">Примерка · накидка на одно плечо</h2><div id="fit-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px"></div></section>';
   const grid=document.getElementById('fit-grid');
   view.forEach(([label,svg])=>{
    const f=document.createElement('div');f.style='display:grid;place-items:center;gap:4px;padding:4px 2px 6px;background:#2c1c49;border-radius:12px';
    f.innerHTML=svg;const el=f.querySelector('svg');el.setAttribute('width','130');el.setAttribute('height','130');
    const t=document.createElement('b');t.textContent=label;f.appendChild(t);grid.appendChild(f);
   });
  },view);
  await page.locator('#fit-sheet').screenshot({path:'/tmp/wardrobe-cape-v2.png',animations:'disabled'});
 }
});
test('accessory fit can move without resetting other pieces',async({page})=>{
 const d=await boot(page,{stars:640,equipped:[item('bow',8),item('star-brooch',7),item('velvet-cape',9)]});
 await open(page,d,'Наряд');
 await d.locator('#pfit summary').click();await d.locator('[data-a=petPlt][data-v="1"]').click();
 const fit=d.locator('#pvm [data-fit=star-brooch]'),prev=await fit.getAttribute('transform');
 await d.locator('#plbox').click({position:{x:112,y:118}});await expect(fit).not.toHaveAttribute('transform',prev);
 await waitSave(d).click();const acc=(await read(page)).pet.acc;
 expect(acc[0]).toMatchObject(item('bow',8));expect(acc[2]).toMatchObject(item('velvet-cape',9));expect(acc[1].x).not.toBe(7);
});
test('clothes disappear for sleep without altering the saved outfit',async({page})=>{
 const equipped=[item('star-brooch'),item('pet-hair'),item('velvet-cape')];
 await boot(page,{hour:2,stars:640,equipped});await expect(page.locator('.monster svg.lying')).toBeVisible();
 await expect(page.locator('.monster .gl-early')).toHaveCount(0);expect((await read(page)).pet.acc).toEqual(equipped);
});
test('cape follows the somersault and quiet settings disable flutter',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await boot(page,{stars:640,equipped:[item('velvet-cape')]});
 await page.evaluate(()=>{window._tapBag=['flip'];window._tapT=[];});
 const pet=page.locator('.monster .mbox');
 await pet.click();
 const cloth=pet.locator('.gl-flipping .gl-cape-fold');
 await expect(cloth).toHaveCSS('animation-name','cape-catch-air');
 await expect(pet.locator('.gl-flipping')).toHaveCount(0);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(pet.locator('.gl-cape-fold')).toHaveCSS('animation-name','none');
});
