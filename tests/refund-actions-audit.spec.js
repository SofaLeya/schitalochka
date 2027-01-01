const {test,expect}=require('@playwright/test');
const main={id:'a',name:'Карта А',type:'main',start:10000};
const expense=(id,amt,date,extra={})=>({id,type:'e',cat:'cafe',acc:'a',amt,date,note:'Ужин',...extra});
const refund=(id,amt,extra={})=>({id,type:'i',cat:'refund',acc:'a',amt,date:'2026-12-15',note:'Возврат: Ужин',...extra});
async function open(page,entries,accounts=[main],holdRestore=false){
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
    expect(html).toContain(mark);
    const probe=`${holdRestore?"var heldPlanRestore=planHistRestore;planHistRestore=function(){return Promise.resolve()};":""}
window.auditRefund={
      restorePlan(){return heldPlanRestore()},
      edit(id){var x=S.entries.find(e=>e.id===id);sh={id,d:entryDraft(x)};entrySheet()},
      state(){const lk=refLinks();return {free:balance(),accounts:S.accounts.map(a=>accBalN(a)),rows:S.entries,linked:lk.linked,
        life:lifeNet(S.entries),net:Object.fromEntries(S.entries.filter(e=>e.type==='e').map(e=>[e.id,receivedNetOf(e,lk)]))}},
      staleCascade(){delEntryUndo('buy',['ref'])}
    };\n`;
    await route.fulfill({response,body:html.replace(mark,probe+mark)});
  });
  const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,g2L:1,nopet:false,cur:'RUB',dayLimit:3000,planFrom:'2026-01-01',incomes:[],rules:[],recur:[],rare:[],accounts,entries};
  await page.goto('/index.html');
  await page.evaluate(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),seed);
  await page.reload();await page.waitForFunction(()=>window.auditRefund);
}
const act=(page,action)=>page.locator('[data-a="'+action+'"]').first();
const state=page=>page.evaluate(()=>window.auditRefund.state());
async function deletePrompt(page,id){await page.evaluate(id=>window.auditRefund.edit(id),id);await act(page,'askDel').click()}
for(const [given,left,expected] of [[600,8500,1500],[650,8550,1450]]){
  test('split: 400 already refunded, accept actual '+given,async({page})=>{
    await open(page,[expense('buy',2500,'2026-12-14',{split:1000}),refund('ref',400,{for:'buy'})]);
    expect((await state(page)).free).toBe(7900);
    await expect(page.getByText(/Жду возврат 600/)).toBeVisible();
    await act(page,'splitDone').click();
    await expect(page.locator('#f_spgot')).toHaveValue('600');
    if(given!==600)await page.locator('#f_spgot').fill(String(given));
    await act(page,'splitSave').click();
    await expect(act(page,'splitDone')).toHaveCount(0);
    const s=await state(page);expect(s.free).toBe(left);expect(s.life).toBe(expected);
    expect(s.rows.filter(x=>x.cat==='refund').map(x=>x.amt)).toEqual([400,given]);
  });
}
test('fully covered split has no prompt; grouped split offers whole receipt remainder',async({page})=>{
  await open(page,[expense('done',2000,'2026-12-11',{split:600}),refund('r1',600,{for:'done'}),
    expense('first',1250,'2026-12-13',{grp:'g',split:1000}),expense('second',1250,'2026-12-13',{grp:'g'}),refund('r2',400,{for:'second'})]);
  await expect(page.locator('[data-a=splitDone]')).toHaveCount(1);await expect(act(page,'splitDone')).toHaveAttribute('data-id','first');
  await act(page,'splitDone').click();await expect(page.locator('#f_spgot')).toHaveValue('600');
  await act(page,'splitSave').click();await expect(act(page,'splitDone')).toHaveCount(0);
  expect((await state(page)).free).toBe(7100);
});
test('archive: delete-all refuses frozen refund; keep-only leaves archived balance and transfer intact',async({page})=>{
  await open(page,[expense('buy',1000,'2026-12-14'),refund('ref',1000,{acc:'b',for:'buy'}),
    {id:'t',type:'t',amt:1000,from:'b',to:'a',date:'2026-12-15'}],[main,{id:'b',name:'Карта Б',type:'other',archived:true,start:0}]);
  expect((await state(page)).accounts).toEqual([10000,0]);
  await deletePrompt(page,'buy');await expect(act(page,'delEntryAll')).toHaveCount(0);
  await expect(page.getByText('Чтобы удалить возвраты, сначала верни счёт из архива.')).toBeVisible();
  await page.evaluate(()=>window.auditRefund.staleCascade());
  expect((await state(page)).rows).toHaveLength(3);
  await act(page,'delEntryKeepRef').click();
  const after=await state(page);expect(after.rows.map(x=>x.id)).toEqual(['ref','t']);expect(after.accounts).toEqual([11000,0]);
});
test('delete-only: old note link does not jump to namesake, including after reload',async({page})=>{
  await open(page,[expense('earlier',800,'2026-12-11'),expense('buy',900,'2026-12-14'),refund('ref',500)]);
  expect((await state(page)).linked.ref).toBe('buy');
  await deletePrompt(page,'buy');await act(page,'delEntryKeepRef').click();
  await page.reload();await page.waitForFunction(()=>window.auditRefund);
  const s=await state(page);expect(s.free).toBe(9700);expect(s.linked.ref).toBeUndefined();expect(s.net.earlier).toBe(800);expect(s.life).toBe(800);
  expect(s.rows.find(e=>e.id==='ref')).toMatchObject({amt:500,note:'Возврат: Ужин',for:'buy'});
});

test('undo restores the original implicit refund link',async({page})=>{
  await open(page,[expense('earlier',800,'2026-12-11'),expense('buy',900,'2026-12-14'),refund('ref',500)]);
  await deletePrompt(page,'buy');await act(page,'delEntryKeepRef').click();
  await page.getByRole('button',{name:'Отменить',exact:true}).click();
  const s=await state(page);expect(s.free).toBe(8800);expect(s.linked.ref).toBe('buy');
  expect(s.rows.find(e=>e.id==='ref').for).toBeUndefined();expect(s.net.buy).toBe(400);expect(s.net.earlier).toBe(800);
});

test('startup plan restoration cannot erase actionable Undo or overwrite its result',async({page})=>{
  await open(page,[expense('earlier',800,'2026-12-11'),expense('buy',900,'2026-12-14'),refund('ref',500)],[main],true);
  await deletePrompt(page,'buy');await act(page,'delEntryKeepRef').click();
  const toast=page.locator('#toast');
  await expect(toast).toContainText('Запись удалена');
  await page.evaluate(()=>window.auditRefund.restorePlan());
  await expect(toast).toContainText('Запись удалена');
  await toast.getByRole('button',{name:'Отменить',exact:true}).click();
  const s=await state(page);expect(s.free).toBe(8800);expect(s.linked.ref).toBe('buy');
  await expect(toast).toContainText('Записи возвращены');
  await expect(toast).toContainText('Восстановлен дневной план',{timeout:6000});
});
