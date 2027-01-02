const {test,expect}=require('@playwright/test');
test.use({viewport:{width:393,height:873},isMobile:true,hasTouch:true});
test('cold touch navigation paints feedback, cancels obsolete work and uses fresh state',async({page})=>{
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,g2L:1,cur:'RUB',dayLimit:1200,dayLimitTemp:{v:800,from:'2027-01-19',until:'2027-02-15',ordinary:1200},planFrom:'2026-03-01',planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'m',name:'Карта',type:'main',start:70000}],incomes:[{id:'w',name:'Работа',day:25,amt:45000,acc:'m'}],recur:[],rules:[],carry:[],skips:[],entries:[{id:'e',type:'e',cat:'other',amt:100,date:'2027-01-19',acc:'m'}]};
  await page.clock.setFixedTime(new Date('2027-01-19T13:00:00+03:00'));
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),marker='})();\n/* Новая версия на сайте:';
    await route.fulfill({response,body:html.replace(marker,`
      window.touchProof={held:[],pause:true,loaders:0,ready:0};
      let dest=renderTabDestination,gap=cashGapForecast;
      cashGapForecast=function(){touchProof.ready++;return gap.apply(this,arguments)};
      renderTabDestination=function(touch){let raf=window.requestAnimationFrame;try{
        if(touchProof.pause)window.requestAnimationFrame=fn=>{touchProof.held.push(fn);return 1};
        return dest.apply(this,arguments)
      }finally{window.requestAnimationFrame=raf;if(document.querySelector('.tab-finance-loading'))touchProof.loaders++}};
      window.resumeTouch=()=>{touchProof.pause=false;touchProof.held.splice(0).forEach(fn=>fn())};
      window.touchReceive=()=>{S.entries.push({id:'got',iid:'w',payYm:'2027-01',type:'i',cat:'salary',date:T,amt:45000,acc:'m'});saveLocal()};
    `+marker)});
  });
  await page.addInitScript(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),seed);
  await page.goto('/index.html');
  const tap=async v=>{let b=await page.locator('#tabs [data-v="'+v+'"]').boundingBox();await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)};
  const loader=page.locator('.tab-finance-loading');
  await tap('plan');await expect(loader).toBeVisible();await expect(page.locator('#app h1')).toHaveText('План');
  await expect(page.getByRole('region',{name:'Ближайшая выплата'})).toHaveCount(0);
  expect(await page.evaluate(()=>touchProof.ready)).toBe(0);
  await tap('hist');await expect(page.locator('#app h1')).toHaveText('История');
  await page.evaluate(()=>resumeTouch());await page.waitForTimeout(100);
  await expect(page.locator('#app h1')).toHaveText('История');expect(await page.evaluate(()=>touchProof.ready)).toBe(0);
  await page.evaluate(()=>touchProof.pause=true);
  await tap('plan');await expect(loader).toBeVisible();await page.evaluate(()=>touchReceive());await page.evaluate(()=>resumeTouch());
  const next=page.getByRole('region',{name:'Ближайшая выплата'});await expect(next).toBeVisible();await expect(next).not.toContainText('25 января');await expect(loader).toHaveCount(0);
  await tap('home');await expect(page.locator('.balrow .big')).toHaveText(/114\s*900\s*₽/);
  await tap('plan');await expect(next).toBeVisible();
  const shown=await page.evaluate(()=>touchProof.loaders);
  await tap('home');await expect(page.locator('.balrow .big')).toBeVisible();await tap('plan');await expect(next).toBeVisible();
  expect(await page.evaluate(()=>touchProof.loaders)).toBe(shown);
});
