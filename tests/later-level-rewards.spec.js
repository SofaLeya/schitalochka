const {test,expect}=require('@playwright/test');
async function boot(page,stars,width=320){
  await page.setViewportSize({width,height:800});
  await page.clock.setFixedTime(new Date(2026,11,8,12));
  await page.route(url=>!/^(localhost|127\.0\.0\.1)$/.test(url.hostname),route=>route.abort());
  await page.addInitScript(stars=>{
    if(localStorage.getItem('podkopka-v1'))return;
    localStorage.setItem('podkopka-v1',JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cur:'RUB',dayLimit:300,
      g2L:Math.floor(Math.sqrt(stars/40))+1,g2Stars:stars,accounts:[{id:'m',name:'Карта',type:'main',start:8000}],entries:[],recur:[],incomes:[],rules:[],rare:[],
      pet:{kind:'fluff',name:'Вупсень',bg:'sun',size:'m',accK:'fluff',acc:[{id:'halo',x:3,y:-4,s:1.15,r:0}]}}));
  },stars);
  await page.goto('/index.html');
  return page.getByRole('dialog');
}
const cases=[['cloud-cap','Тучка',4000,'Наряд'],['greenhouse','Теплица светлячков',4840,'Фон'],['dragon-cap','Шапка дракончика',5760,'Наряд']];
for(const [id,title,threshold,tab] of cases){
  test(`${title} can be tried before unlocking but only saved at ${threshold} ★`,async({page})=>{
    const dlg=await boot(page,threshold-1);
    const next=page.locator('.prog .next-reward');
    await expect(next).toContainText(title);await expect(next).toContainText('Ещё 1 ★');
    await next.click();await expect(dlg.getByRole('button',{name:'Сохранить',exact:true})).toBeDisabled();
    if(tab==='Фон')await expect(dlg.locator('#pvbg img')).toHaveAttribute('src',/greenhouse\.webp$/);
    else await expect(dlg.locator(`#pvm [data-fit=${id}] image`)).toHaveAttribute('href',new RegExp(id+'\\.svg$'));
    await page.keyboard.press('Escape');
    await page.evaluate(n=>{const key='podkopka-v1',s=JSON.parse(localStorage.getItem(key));s.g2Stars=n;localStorage.setItem(key,JSON.stringify(s));},threshold);
    await page.reload();
    await page.locator('.monster [data-a=petPick]').click();
    await dlg.getByRole('tab',{name:tab,exact:true}).click();
    await dlg.locator(`.otile[data-v=${id}]`).click();
    const save=dlg.getByRole('button',{name:'Сохранить',exact:true});
    await expect(save).toBeEnabled();await save.click();await page.reload();
    if(tab==='Фон'){
      const preview=page.locator('.monster .mbgl img');await expect(preview).toHaveAttribute('src',/greenhouse\.webp$/);
      await expect.poll(()=>preview.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
      await page.emulateMedia({reducedMotion:'reduce'});await expect(page.locator('.monster .magic-ambient')).toBeHidden();
    }else{
      await expect(page.locator(`.monster [data-fit=${id}] image`)).toHaveCount(1);
      expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('podkopka-v1')).pet.acc[0])).toMatchObject({id:'halo',x:3,y:-4,s:1.15});
    }
  });
}
test('golden star background keeps the card theme in light and dark',async({page})=>{
  await boot(page,3240,390);
  const card=page.locator('.monster-panel>.prog');
  for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme});
    const result=await card.evaluate(el=>{
      const css=getComputedStyle(el),reference=document.createElement('span');
      reference.style.backgroundColor='var(--surface)';el.appendChild(reference);
      const data={layers:(css.backgroundImage.match(/data:image\/svg\+xml/g)||[]).length,theme:css.backgroundColor===getComputedStyle(reference).backgroundColor};
      reference.remove();return data;
    });
    expect(result).toEqual({layers:2,theme:true});
  }
});
