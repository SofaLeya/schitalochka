const {test,expect}=require('@playwright/test');
const main={id:'a',name:'Карта А',type:'main',start:10000};
const euro={id:'eur',name:'EUR jar',type:'save',cur:'EUR',start:10};
async function open(page,entries=[],extra={},accounts=[main,euro]){
 await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
 await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
 await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
 const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
 const probe=`window.fxAudit={state(){return {accounts:S.accounts.map(a=>accBalN(a)),rows:S.entries,owed:S.owed,paid:S.selfPayDone}},pct(id){pctOffer(id)},recon(){sh={rc:true};reconSheet()}};\n`;
 expect(html).toContain(mark);await route.fulfill({response,body:html.replace(mark,probe+mark)});
 });
 const seed={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:true,g2L:1,nopet:true,cur:'RUB',dayLimit:3000,planFrom:'2026-01-01',incomes:[],rules:[],recur:[],rare:[],accounts,entries,irreg:true,mrate:{EUR:100},...extra};
 await page.goto('/index.html');await page.evaluate(s=>localStorage.setItem('podkopka-v1',JSON.stringify(s)),seed);await page.reload();await page.waitForFunction(()=>window.fxAudit);
}
const act=(page,action)=>page.locator('[data-a="'+action+'"]').first();
const state=page=>page.evaluate(()=>window.fxAudit.state());
test('self-salary moves 300 RUB from EUR at locked native 3',async({page})=>{
 await open(page,[],{selfPay:{acc:'eur',amt:300,every:'m',day:1}});
 await act(page,'spDo').click();const s=await state(page);
 expect(s.rows[0]).toMatchObject({amt:300,fa:3,from:'eur',to:'a'});expect(s.accounts).toEqual([10300,7]);
});
for(const rates of [{EUR:100},{}]){
 test('percentage distribution atomic '+JSON.stringify(rates),async({page})=>{
 await open(page,[{id:'earned',type:'i',cat:'side',amt:2000,date:'2026-12-15',acc:'a'}],{mrate:rates,pct:[{id:'p1',acc:'other',pct:10},{id:'p2',acc:'eur',pct:10}]},[main,euro,{id:'other',type:'save',start:0}]);
 await page.evaluate(()=>window.fxAudit.pct('earned'));await act(page,'pctDo').click();const s=await state(page);
 if(rates.EUR){expect(s.accounts).toEqual([11600,12,200]);expect(s.rows.find(e=>e.to==='eur')).toMatchObject({amt:200,ta:2})}
 else{expect(s.rows).toHaveLength(1);expect(s.accounts).toEqual([12000,10,0]);}
 });
}
test('owed: native income stays in selected EUR account',async({page})=>{
 await open(page);
 await page.click('.tabs .plus');await page.click('[data-a=stype][data-v=i]');
 await page.selectOption('#f_acc','eur');await page.fill('#f_amt','10');await page.fill('#f_note','Shift');
 await page.locator('#f_owed').check();await page.locator('#fm button[type=submit]').click();
 let s=await state(page);expect(s.accounts).toEqual([10000,10]);expect(s.owed[0]).toMatchObject({amt:10,cur:'EUR',acc:'eur'});
 await act(page,'owedOpen').click();await act(page,'owedGot').click();await expect(page.locator('.dlg .msg')).toContainText('€');await page.locator('.dlg .yes').click();
 s=await state(page);expect(s.accounts).toEqual([10000,20]);expect(s.rows[0]).toMatchObject({amt:1000,oa:10,ca:10,oc:'EUR',acc:'eur'});expect(s.owed).toHaveLength(0);
});
test('reconciliation sees 40 cents, corrects native difference',async({page})=>{
 await open(page,[],{rules:[{id:'r',acc:'eur',name:'test',amt:100,day:1}]});
 await page.evaluate(()=>window.fxAudit.recon());await page.fill('#k_eur','10.40');await page.locator('#fm button[type=submit]').click();
 await expect(page.locator('#k_res')).toContainText('0,4 €');await act(page,'fixBal').click();expect((await state(page)).accounts).toEqual([10000,10.4]);
 await page.fill('#k_eur','12');await page.locator('#fm button[type=submit]').click();await expect(page.locator('#k_res')).toContainText('1,6 €');
});
