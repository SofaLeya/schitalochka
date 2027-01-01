const {test,expect}=require('@playwright/test');
async function setup(page){
  await page.clock.setFixedTime(new Date("2028-03-15T12:00:00Z"));
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html$/,async route=>{
    const response=await route.fetch(),html=await response.text(),mark='})();\n/* Новая версия на сайте:';
    expect(html).toContain(mark);
    await route.fulfill({response,body:html.replace(mark,`window.impSeed=()=>{
      T='2028-03-15';S=migrate({cur:'RUB',demo:false,simple:true,accounts:[{id:'a1',type:'main',start:10000,name:'Карта'}],entries:[],incomes:[],recur:[],rules:[],tomb:{},ccats:[],pet:{kind:'fluff'}});S.demo=false;S.mrate={EUR:100,USD:90};saveLocal();
      history.pushState(null,'',location.href);NAV.settingsPage='import';settingsSheet()};
      window.impBackup=()=>{NAV.settingsPage='backup';sh={confirm:false};settingsSheet()};
      window.impEntries=()=>JSON.parse(localStorage.getItem(KEY)).entries;
      window.impXlsx=()=>new Promise((ok,no)=>xlLoad(e=>e?no(e):ok()));`+mark)});
  });
  await page.goto('/index.html');await page.evaluate(()=>impSeed());
}
async function preview(page,file){
  await page.locator('#s_xl').setInputFiles(file);
  await expect(page.locator('#xm_cur')).toHaveValue('4');
  await page.locator('[data-a="xlNext"]').click();
  await expect(page.locator('#bk_go')).toBeVisible();
}
const csvFile=rows=>({name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('Date;Amount;Description;Type;Currency\n'+rows.join('\n'))});
test('CSV rejects impossible dates before selection; valid leap-day entry survives actual backup restore',async({page})=>{
  await setup(page);await preview(page,csvFile(['31.02.2027;7;Impossible;expense;RUB','29.02.2027;8;NotLeap;expense;RUB','29.02.2028;9;Leap;expense;RUB']));
  await expect(page.locator('#bk_go')).toBeVisible();await expect(page.getByText('Impossible',{exact:true})).toHaveCount(0);
  await page.locator('#bk_go').click();
  const original=await page.evaluate(()=>impEntries());expect(original.map(e=>e.date)).toEqual(['2028-02-29']);
  await page.evaluate(()=>impBackup());const exported=await page.locator('#s_out').inputValue();
  await page.evaluate(()=>{impSeed();impBackup()});expect(await page.evaluate(()=>impEntries())).toEqual([]);
  await page.locator('#s_file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(exported)});
  await page.getByRole('button',{name:'Восстановить',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>impEntries().map(e=>[e.id,e.amt,e.date]))).toEqual(original.map(e=>[e.id,e.amt,e.date]));
});
test('CSV rejects unknown explicit currencies without coercing to RUB; keeps valid native amounts',async({page})=>{
  await setup(page);await preview(page,csvFile(['20.02.2027;5;Usd;expense;USD','20.02.2027;5;Eur;expense;EUR','20.02.2027;5;Unknown;expense;XOF','20.02.2027;5 XOF;Inline;expense;']));
  await page.locator('#bk_go').click();expect(await page.evaluate(()=>impEntries().map(e=>[e.note,e.amt,e.oa,e.oc]))).toEqual([['Usd',450,5,'USD'],['Eur',500,5,'EUR']]);
});
for(const [timezoneId,date1904] of [['Europe/Moscow',false],['America/Los_Angeles',false],['Europe/Moscow',true]])test.describe(timezoneId+(date1904?' / 1904':''),()=>{
  test.use({timezoneId});test('real XLSX timestamps stay on Jan 31 regardless of time',async({page})=>{
    await setup(page);
    const bytes=await page.evaluate(async date1904=>{await impXlsx();let rows=[['Date','Amount','Description','Type','Currency'],...[9,20,23].map(h=>[Date.UTC(2027,0,31)/86400000+25569-(date1904?1462:0)+h/24,h,'Hour'+h,'expense','RUB'])];
      const w=XLSX.utils.book_new(),s=XLSX.utils.aoa_to_sheet(rows);w.Workbook={WBProps:{date1904}};['A2','A3','A4'].forEach(c=>s[c].z='yyyy-mm-dd hh:mm');XLSX.utils.book_append_sheet(w,s,'Test');return Array.from(new Uint8Array(XLSX.write(w,{bookType:'xlsx',type:'array'})))},date1904);
    await preview(page,{name:'synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)});
    await page.locator('#bk_go').click();expect(await page.evaluate(()=>impEntries().map(e=>e.date))).toEqual(Array(3).fill('2027-01-31'));
  });
});
