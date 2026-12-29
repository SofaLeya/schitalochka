const {test,expect}=require('@playwright/test');
const KEY='podkopka-v1';
test.use({timezoneId:'Europe/Moscow'});
test('старый потерянный iid не блокирует загрузку реального профиля с календарём',async({page})=>{
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:500,planFrom:'2026-12-01',
    accounts:[{id:'a',type:'main',name:'Карта',start:5000}],
    incomes:[{id:'new-pay',name:'Новая зарплата',amt:2400,day:5,acc:'a'}],rules:[],
    entries:[{id:'old-receipt',type:'i',cat:'salary',amt:1500,date:'2026-12-29',acc:'a',iid:'deleted-old-pay',payYm:'2027-01',note:'Старый приход'}],recur:[],carry:[],skips:[],ruleZero:{}};
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00+03:00'));
  await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  const errors=[];page.on('pageerror',err=>errors.push(err.stack));
  await page.goto('/index.html');
  await expect.poll(()=>errors,{timeout:3000}).toEqual([]);
  await expect(page.locator('.balrow')).toBeVisible();
  await expect(page.getByText('Что-то пошло не так',{exact:true})).toHaveCount(0);
  expect(errors).toEqual([]);
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
  expect(saved.entries).toEqual(state.entries);
  await expect(page.locator('.balrow .big')).toContainText('6 500');
  await page.reload();await expect(page.locator('.balrow')).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).entries,KEY)).toEqual(state.entries);
});
test('после инициализации календаря восстановление единственной старой связи по имени работает',async({page})=>{
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:true,g2L:1,cur:'RUB',dayLimit:500,planFrom:'2026-12-01',
    accounts:[{id:'a',type:'main',name:'Карта',start:5000}],
    incomes:[{id:'new-pay',name:'Зарплата',amt:2400,day:25,acc:'a'}],rules:[],
    entries:[{id:'old-receipt',type:'i',cat:'salary',amt:1500,date:'2026-12-25',acc:'a',iid:'deleted-old-pay',payYm:'2026-12',note:'Зарплата'}],recur:[],carry:[],skips:[],ruleZero:{}};
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00+03:00'));
  await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
  await page.addInitScript(({key,state})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(state))},{key:KEY,state});
  const errors=[];page.on('pageerror',err=>errors.push(err.stack));
  await page.goto('/index.html');
  await expect(page.locator('.balrow')).toBeVisible();
  expect(errors).toEqual([]);
  const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
  expect(saved.entries).toEqual([{...state.entries[0],iid:'new-pay'}]);
  await page.reload();await expect(page.locator('.balrow')).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).entries,KEY)).toEqual(saved.entries);
});
