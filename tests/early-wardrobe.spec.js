const {test,expect}=require('@playwright/test');
const key='podkopka-v1';
async function boot(page,{stars=360,width=320,hour=12,equipped=[],kind='fluff',bg='sun',orbitStar=false,firefly=false,fireflyColor='mint'}={}){
 await page.setViewportSize({width,height:800});
 await page.clock.setFixedTime(new Date(2026,11,8,hour));
 await page.route(url=>!/^(localhost|127\.0\.0\.1)$/.test(url.hostname),route=>route.abort());
 await page.addInitScript(({key,stars,equipped,kind,bg,orbitStar,firefly,fireflyColor})=>{
  if(localStorage.getItem(key))return;
  localStorage.setItem(key,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cur:'RUB',dayLimit:300,
   g2L:Math.floor(Math.sqrt(stars/40))+1,g2Stars:stars,accounts:[{id:'m',name:'Карта',type:'main',start:8000}],
   entries:[],recur:[],incomes:[],rules:[],rare:[],pet:{name:'Вупсень',kind,bg,accK:kind,acc:equipped,...(orbitStar?{orbitStar:true}:{}),...(firefly?{firefly:true,fireflyColor}:{})}}));
 },{key,stars,equipped,kind,bg,orbitStar,firefly,fireflyColor});
 await page.goto('/index.html');
 return page.getByRole('dialog');
}
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const waitSave=d=>d.getByRole('button',{name:'Сохранить',exact:true});
const tile=(d,id)=>d.locator(`.otile[data-v=${id}]`);
const item=(id,x=0)=>({id,x,y:0,s:1,r:0});
async function open(page,d,tab){await page.locator('.monster [data-a=petPick]').click();await d.getByRole('tab',{name:tab,exact:true}).click()}
for(const [id,stars,tab] of [['star-brooch',160,'Наряд'],['picnic',160,'Фон']]){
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
test('all 20 monsters fit distinct brooches; legacy hair is hidden',async({page})=>{
 const d=await boot(page,{stars:640,equipped:[item('star-brooch'),item('pet-hair')],bg:'picnic',width:390});
 await page.locator('.monster [data-a=petPick]').click();
 const models=d.locator('.mopt');
 await expect(models).toHaveCount(20);
 const results=await models.evaluateAll(nodes=>nodes.map(el=>{
  const trk=el.querySelector('.trk'),parts=[...trk.children],child=sel=>parts.findIndex(p=>p.matches(sel));
  const idx=child('.gl-sprite'),front=child('.gl-early-front[data-acc=star-brooch]');
  const brooch=trk.querySelector('[data-fit=star-brooch]');
  return [el.dataset.v,idx>=0&&idx<front,trk.querySelector('[data-fit=pet-hair]')===null,brooch?.getAttribute('transform')];
 }));
 expect(results.every(([,ok,h,s])=>ok&&h&&s)).toBe(true);
 expect(new Set(results.map(r=>r[3])).size).toBeGreaterThanOrEqual(12);
 const find=id=>results.find(r=>r[0]===id);

 expect(find('fluff')[3]).not.toBe(find('octopus')[3]);

});
test('accessory fit can move without resetting other pieces',async({page})=>{
 const d=await boot(page,{stars:640,equipped:[item('bow',8),item('star-brooch',7),item('party',9)]});
 await open(page,d,'Наряд');
 await d.locator('#pfit summary').click();await d.locator('[data-a=petPlt][data-v="1"]').click();
 const fit=d.locator('#pvm [data-fit=star-brooch]'),prev=await fit.getAttribute('transform');
 await d.locator('#plbox').click({position:{x:112,y:118}});await expect(fit).not.toHaveAttribute('transform',prev);
 await waitSave(d).click();const acc=(await read(page)).pet.acc;
 expect(acc[0]).toMatchObject(item('bow',8));expect(acc[2]).toMatchObject(item('party',9));expect(acc[1].x).not.toBe(7);
});
test('clothes disappear for sleep without altering the saved outfit',async({page})=>{
 const equipped=[item('star-brooch'),item('pet-hair')];
 await boot(page,{hour:2,stars:640,equipped});await expect(page.locator('.monster svg.lying')).toBeVisible();
 await expect(page.locator('.monster .gl-early')).toHaveCount(0);expect((await read(page)).pet.acc).toEqual(equipped);
});
test('fairy star can be tried at level 6, saved at 7 outside the limit, then hidden',async({page})=>{
 const d=await boot(page,{stars:1439,equipped:[item('star-brooch',4),item('flower'),item('bow')]});
 await page.locator('.prog [data-v=prog]').click();
 await page.locator('.early-reward-links [data-v=orbit-star]').click();
 await expect(d.locator('#pvm .pet-orbit-front')).toHaveCount(1);
 await expect(waitSave(d)).toBeDisabled();
 await page.keyboard.press('Escape');
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.g2Stars=1440;localStorage.setItem(key,JSON.stringify(s));},key);
 await page.reload();await open(page,d,'Наряд');
 await tile(d,'orbit-star').click();
 await expect(waitSave(d)).toBeEnabled();await waitSave(d).click();
 const saved=(await read(page)).pet;
 expect(saved.orbitStar).toBe(true);
 expect(saved.acc).toEqual([item('star-brooch',4),item('flower'),item('bow')]);
 await page.reload();await expect(page.locator('.monster .pet-orbit-front')).toHaveCount(1);
 await open(page,d,'Наряд');await tile(d,'orbit-star').click();
 await waitSave(d).click();await expect(page.locator('.monster .pet-orbit')).toHaveCount(0);
 expect((await read(page)).pet.orbitStar).toBeUndefined();
});
test('fairy star has a real two-layer orbit and is static when motion is reduced',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await boot(page,{stars:1440,orbitStar:true,width:390,bg:'picnic',equipped:[item('star-brooch'),item('pet-hair')]});
 const sprite=page.locator('.monster .mbox .trk');
 const back=sprite.locator('.pet-orbit-back'),front=sprite.locator('.pet-orbit-front');
 await expect(front).toHaveCSS('animation-name','pet-star-route, pet-star-near');
 const depth=await sprite.evaluate(el=>[...el.children].filter(x=>x.matches('.gl-sprite,.pet-orbit')).map(x=>x.getAttribute('class')));
 expect(depth[0]).toContain('back');expect(depth[1]).toContain('gl-sprite');expect(depth[2]).toContain('front');
 async function phase(ms){
  return sprite.evaluate((el,ms)=>{
   const nodes=[...el.querySelectorAll('.pet-orbit')];
   nodes.forEach(n=>n.getAnimations().forEach(a=>{a.pause();a.currentTime=ms}));
   return nodes.map(n=>[getComputedStyle(n).transform,+getComputedStyle(n).opacity]);
  },ms);
 }
 const near=await phase(4200),far=await phase(1400);
 expect(near[0][1]).toBe(0);expect(near[1][1]).toBe(1);
 expect(far[0][1]).toBe(1);expect(far[1][1]).toBe(0);
 expect(near[1][0]).not.toBe(far[1][0]);
 if(process.env.ORBIT_FRAMES){
  // Synthetic profile; sample the real CSS motion in the shipped app at 20 fps.
  await page.locator('#tabs').evaluate(el=>{el.style.display='none';});
  await page.locator('.monster').scrollIntoViewIfNeeded();
  for(let i=0;i<112;i++){
   await phase(i*50);
   await page.locator('.monster').screenshot({path:`/tmp/wardrobe-orbit-frames/${String(i).padStart(3,'0')}.png`,animations:'allow'});
  }
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(front).toHaveCSS('animation-name','none');
 await expect(back).toHaveCSS('opacity','0');await expect(front).toHaveCSS('opacity','1');
});
test('the fairy star does not orbit a sleeping monster',async({page})=>{
 await boot(page,{stars:1440,orbitStar:true,hour:3});
 await expect(page.locator('.monster svg.lying')).toBeVisible();
 await expect(page.locator('.monster .pet-orbit')).toHaveCount(0);
 expect((await read(page)).pet.orbitStar).toBe(true);
});

test('firefly is the level four reward: all four colors can be tried before it is earned',async({page})=>{
 const d=await boot(page,{stars:359,width:320,equipped:[item('bow',5),item('pet-hair'),item('star-brooch',4),item('flower')]});
 await page.locator('.prog [data-v=prog]').click();
 await page.locator('.early-reward-links [data-v=firefly]').click();
 const fly=d.locator('#pvm .pet-firefly');
 await expect(fly).toHaveAttribute('data-firefly-color','mint');
 await expect(d.locator('[data-v=pet-hair]')).toHaveCount(0);
 await expect(d.getByText('Надето: 3 из 3',{exact:false})).toBeVisible();
 for(const [color,label] of [['honey','Медовый'],['pink','Розовый'],['blue','Голубой'],['mint','Мятный']]){
  const b=d.getByRole('button',{name:label,exact:true});
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed','true');
  await expect(fly).toHaveAttribute('data-firefly-color',color);
  await expect(waitSave(d)).toBeDisabled();
 }
 await waitSave(d).evaluate(b=>b.form.requestSubmit());
 expect((await read(page)).pet.firefly).toBeUndefined();
 await page.keyboard.press('Escape');
 await expect(page.locator('.monster .pet-firefly')).toHaveCount(0);
 await page.evaluate(key=>{const s=JSON.parse(localStorage.getItem(key));s.g2Stars=360;localStorage.setItem(key,JSON.stringify(s));},key);
 await page.reload();await open(page,d,'Наряд');await tile(d,'firefly').click();
 await d.getByRole('button',{name:'Голубой',exact:true}).click();
 await d.locator('#p_name').fill('Вупсень');
 await d.locator('#pu_name').fill('Софа');
 await d.getByRole('button',{name:'Розовый',exact:true}).click();
 await expect(waitSave(d)).toBeEnabled();await waitSave(d).click();
 const saved=await read(page);
 expect(saved.pet).toMatchObject({name:'Вупсень',firefly:true,fireflyColor:'pink',acc:[item('bow',5),item('star-brooch',4),item('flower'),item('pet-hair')]});
 expect(saved.uname).toBe('Софа');
 await page.reload();
 await expect(page.locator('.monster .pet-firefly')).toHaveAttribute('data-firefly-color','pink');
 await expect(page.locator('.monster [data-fit=pet-hair]')).toHaveCount(0);
 await open(page,d,'Наряд');await tile(d,'firefly').click();await waitSave(d).click();
 expect((await read(page)).pet).toMatchObject({fireflyColor:'pink'});
 await expect(page.locator('.monster .pet-firefly')).toHaveCount(0);
});

test('firefly and level seven star coexist; motion can be reduced or disabled',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 const d=await boot(page,{stars:1440,width:390,bg:'forest',firefly:true,orbitStar:true});
 const f=page.locator('.monster .pet-firefly');
 await expect(page.locator('.monster .pet-orbit-front')).toHaveCount(1);
 await expect(f).toHaveCSS('animation-name','pet-firefly-flight');
 await expect(f.locator('.firefly-wing-l')).toHaveCSS('animation-name','pet-firefly-wing');
 const pos=async t=>f.evaluate((node,t)=>{const a=node.getAnimations().find(a=>a.animationName==='pet-firefly-flight');a.pause();a.currentTime=t;return getComputedStyle(node).transform},t);
 expect(await pos(200)).not.toBe(await pos(2700));
 await page.emulateMedia({reducedMotion:'reduce'});await expect(f).toHaveCSS('animation-name','none');
 await expect(f).toBeVisible();
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.evaluate(()=>document.documentElement.classList.add('ux-motion-off'));
 await expect(f.locator('.firefly-wing-l')).toHaveCSS('animation-name','none');
 await expect(f).toBeVisible();
 await open(page,d,'Наряд');
 const preview=d.locator('#pvm .pet-firefly');
 await expect(preview).toBeVisible();
 await expect(d.locator('#pvm .pet-orbit-front')).toHaveCount(1);
 await d.getByRole('button',{name:'Медовый',exact:true}).click();
 await expect(preview).toHaveAttribute('data-firefly-color','honey');
 if(process.env.FIRE_SHOT)await page.screenshot({path:process.env.FIRE_SHOT});
});

test('a sleeping monster keeps its saved firefly offscreen',async({page})=>{
 await boot(page,{stars:360,hour:3,firefly:true,fireflyColor:'blue'});
 await expect(page.locator('.monster svg.lying')).toBeVisible();
 await expect(page.locator('.monster .pet-firefly')).toHaveCount(0);
 expect((await read(page)).pet).toMatchObject({firefly:true,fireflyColor:'blue'});
});
