const {test,expect}=require('@playwright/test');

test('bank notification import APIs are removed from the web app',async({page})=>{
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.goto('/index.html');
 const r=await page.evaluate(()=>({
  bankParse:typeof window.bankParse,
  bankIngest:typeof window.bankIngest,
  bankPkgOk:typeof window.bankPkgOk,
  bankOffer:typeof window.__schBankOffer,
  bankCard:window.bankCard(),
  tileBridge:window.tileBridge()
 }));
 expect(r.bankParse).toBe('undefined');
 expect(r.bankIngest).toBe('undefined');
 expect(r.bankPkgOk).toBe('undefined');
 expect(r.bankOffer).toBe('undefined');
 expect(r.bankCard).toBe('');
 expect(r.tileBridge).toBe(false);
});

test('settings do not offer bank notification access even with Android bridge stub',async({page})=>{
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.goto('/index.html');
 const r=await page.evaluate(()=>{
  window.AndroidApp={
   tileRequestAdd:()=>{},
   tileAddSupported:()=>true,
   bankSuggestOn:()=>true,
   bankOn:()=>true,
   bankTake:()=>'[{"pkg":"ru.sberbankmobile","text":"Покупка 100 ₽","t":1}]',
   bankSettings:()=>{},
   setReminder:()=>{}
  };
  const html=window.androidQuickHtml();
  return {
   html,
   card:window.bankCard(),
   hasBankToggle:html.indexOf('bankToggle')>=0,
   hasTile:html.indexOf('tileAdd')>=0,
   hasSuggest:html.indexOf('Предлагать записать')>=0,
   hasListenerSettings:html.indexOf('bankSet')>=0||html.indexOf('доступ к уведомлениям')>=0&&html.indexOf('Включить')>=0
  };
 });
 expect(r.card).toBe('');
 expect(r.hasBankToggle).toBe(false);
 expect(r.hasTile).toBe(true);
 expect(r.hasSuggest).toBe(false);
 expect(r.hasListenerSettings).toBe(false);
 expect(r.html).toContain('Плитка «Новая трата»');
});

test('tile deep link opens expense form and focuses amount',async({page})=>{
 await page.route(u=>!/^(localhost|127\.0\.0\.1)$/.test(u.hostname),r=>r.abort());
 await page.goto('/index.html?new=e&focus=1');
 await expect(page.locator('#f_amt')).toBeVisible();
 await expect(page.locator('#f_amt')).toBeFocused();
});
