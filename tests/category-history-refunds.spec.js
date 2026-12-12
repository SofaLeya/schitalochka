const {test,expect}=require('@playwright/test');
const storageKey='podkopka-v1';

async function open(page,width){
 await page.setViewportSize({width,height:width===320?600:740});
 await page.clock.setFixedTime(new Date(2026,11,13,12));
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 const entries=[
  {id:'old',type:'e',amt:700,cat:'prod',note:'Прошлый месяц',date:'2026-11-30',acc:'m'},
  {id:'gift',type:'e',amt:1000,cat:'gift',note:'Подарок',date:'2026-12-01',acc:'m'},
  {id:'gift2',type:'e',amt:500,cat:'gift',note:'Другой подарок',date:'2026-12-08',acc:'m'},
  {id:'food',type:'e',amt:2000,cat:'prod',note:'Продукты',date:'2026-12-01',acc:'m'},
  {id:'linked',type:'i',cat:'refund',amt:300,for:'food',date:'2026-12-02',acc:'m',note:'Частичный возврат'},
  {id:'general',type:'i',cat:'refund',amt:400,for:'none',date:'2026-12-01',acc:'m',note:'Без покупки'},
  {id:'later',type:'i',cat:'refund',amt:100,date:'2026-12-10',acc:'m',note:'Неизвестный возврат'},
  {id:'old-return',type:'i',cat:'refund',amt:200,for:'old',date:'2026-12-02',acc:'m'},
 ];
 await page.addInitScript(({entries,storageKey})=>{
  if(localStorage.getItem(storageKey))return;
  localStorage.setItem(storageKey,JSON.stringify({v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,cur:'RUB',dayLimit:2000,planFrom:'2026-11-01',catLim:{gift:1200},accounts:[{id:'m',name:'Карта',type:'main',start:10000,live:true,planSpend:true}],entries,rules:[],recur:[],incomes:[],rare:[]}));
 },{entries,storageKey});
 await page.goto('/index.html');
 return entries;
}
const row=(page,id)=>page.locator('#hlist [data-id="'+id+'"]');
const cat=(page,id)=>page.locator('[data-a=catHist][data-v="'+id+'"]');
async function cats(page){
 await page.locator('#tabs [data-v=an]').click();
 await page.locator('[data-a=analysisSection][data-v=categories]').click();
}
for(const width of [320,390])test('category drilldown, manual filters and unapplied refunds at '+width,async({page})=>{
 const seed=await open(page,width);
 await cats(page);
 await expect(cat(page,'gift').locator('.amt')).toHaveText('1 500 ₽');
 await expect(cat(page,'gift')).toContainText('сверху 300 ₽');
 await expect(cat(page,'prod').locator('.amt')).toHaveText('1 700 ₽');
 await expect(page.locator('[data-summary=unlinked-refunds] .amt')).toHaveText('+500 ₽');
 await page.locator('[data-a=analysisSection][data-v=overview]').click();
 await expect(page.getByRole('heading',{name:'Все расходы'}).locator('..')).toContainText('2 700 ₽');
 await page.locator('[data-a=analysisSection][data-v=categories]').click();
 await cat(page,'gift').click();
 await expect(page.locator('#hlist [data-a=hRm][data-v=c]')).toContainText('Подарки');
 await expect(row(page,'gift')).toBeVisible();
 await expect(row(page,'gift2')).toBeVisible();
 for(const id of ['food','linked','general','later','old','old-return'])await expect(row(page,id)).toHaveCount(0);
 await expect(page.locator('#hlist')).toContainText('Найдено: 2');
 await cats(page);
 await cat(page,'prod').click();
 await expect(row(page,'food')).toBeVisible();
 await expect(row(page,'linked')).toBeVisible();
 await expect(row(page,'gift')).toHaveCount(0);
 await expect(row(page,'general')).toHaveCount(0);
 await expect(row(page,'old')).toHaveCount(0);
 await expect(row(page,'old-return')).toHaveCount(0);
 await expect(page.locator('#hlist')).toContainText('1 700 ₽');
 // manual selection uses the same history filter, including its draft/apply/remove paths
 await page.locator('[data-a=hFilt]').click();
 await page.locator('#ov details[data-k=c] summary').click();
 await expect(page.locator('#h_c')).toHaveValue('prod');
 await page.selectOption('#h_c','gift');
 await page.locator('[data-a=hApply]').click();
 await expect(row(page,'gift')).toBeVisible();
 await expect(row(page,'food')).toHaveCount(0);
 await page.locator('#hlist [data-a=hRm][data-v=c]').click();
 await expect(row(page,'food')).toBeVisible();
 await expect(row(page,'gift')).toBeVisible();
 await page.locator('#hlist [data-a=hClear]').click();
 await expect(page.locator('#hlist [data-a=hRm]')).toHaveCount(0);
 await page.reload();
 const actual=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).entries,storageKey);
 expect(actual.map(({id,type,amt,cat,date,for:f})=>({id,type,amt,cat,date,for:f}))).toEqual(seed.map(({id,type,amt,cat,date,for:f})=>({id,type,amt,cat,date,for:f})));
 await cats(page);
 await expect(cat(page,'gift').locator('.amt')).toHaveText('1 500 ₽');
});
