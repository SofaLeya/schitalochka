const { test, expect } = require('@playwright/test');
test.use({ timezoneId: 'Europe/Moscow' });

test('полный кошелёк: итог месяца считается один раз, денежный формат прежний', async ({page}) => {
  const state={v:1,setup:1,onb:1,unameAsked:1,planAsked:1,demo:false,simple:false,nopet:false,g2L:1,cur:'RUB',dayLimit:500,planFrom:'2027-01-01',
    planHistRestored:1,planHistRestoreRev:5,accounts:[{id:'main',name:'Карта',type:'main',start:50000}],incomes:[],recur:[],rules:[],carry:[],skips:[],
    entries:[{id:'buy',type:'e',amt:1000,date:'2027-01-01',cat:'other',acc:'main'},{id:'refund',type:'i',cat:'refund',amt:300,date:'2027-01-02',acc:'main',for:'buy'},{id:'next',type:'e',amt:200,date:'2027-01-02',cat:'other',acc:'main'},{id:'future',type:'e',amt:900,date:'2027-01-04',cat:'other',acc:'main'}]};
  await page.route(u=>!['localhost','127.0.0.1'].includes(u.hostname),r=>r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/,async route=>{
    const response=await route.fetch(),html=await response.text();
    const marker='})();\n/* Новая версия на сайте:';
    if(!html.includes(marker))throw new Error('marker missing');
    const probe=`
      window.__perfProbe={measureHome:function(){
        var origHome=viewHome,origMonth=actualMonthEntries,origNet=lifeNet,first=null,count=0;
        viewHome=function(){
          actualMonthEntries=function(...args){var me=origMonth.apply(this,args);if(first===null)first=me;return me};
          lifeNet=function(list){if(first!==null&&list===first)count++;return origNet.apply(this,arguments)};
          try{return origHome.apply(this,arguments)}finally{actualMonthEntries=origMonth;lifeNet=origNet}
        };
        try{render();return count}finally{viewHome=origHome}
      },formatParity:function(){
        function legacy(n,c){c=c||baseCur();var a=Math.abs(n),fr=CUR_FRAC[c]&&a<10000&&Math.abs(a-Math.round(a))>=0.005;
          var r=(fr?Math.round(a*100)/100:Math.round(a)).toLocaleString('ru-RU',fr?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:0}).replace(/[\\s ]/g,' ');
          return (n<0?'−':'')+r+' '+sym(c)}
        var values=[0,-0,NaN,Infinity,-Infinity,-99999999999,0.004999999999,0.005,.01499,.015,-.005,9999.994,9999.995,9999.999,10000.25,1234567.89,-1234.56];
        var errors=[],count=0;
        Object.keys(CUR).concat(['UNKNOWN',undefined]).forEach(function(c){values.forEach(function(n){count++;if(mon(n,c)!==legacy(n,c))errors.push([String(n),c,mon(n,c),legacy(n,c)])})});
        return {count:count,errors:errors};
      }};`;
    await route.fulfill({response,body:html.replace(marker,probe+'\n'+marker)});
  });
  await page.clock.setFixedTime(new Date('2027-01-03T12:00:00+03:00'));
  await page.addInitScript(s=>{if(!localStorage.getItem('podkopka-v1'))localStorage.setItem('podkopka-v1',JSON.stringify(s))},state);
  await page.goto('/index.html');
  await expect(page.locator('.hero .stat').filter({hasText:'За месяц'}).locator('b')).toHaveText(/900\s*₽/);
  await expect(page.locator('.hero .stat').filter({hasText:'В среднем'}).locator('b')).toHaveText(/300\s*₽/);
  expect(await page.evaluate(()=>window.__perfProbe.measureHome())).toBe(1);
  const parity=await page.evaluate(()=>window.__perfProbe.formatParity());
  expect(parity.count).toBeGreaterThan(500);
  expect(parity.errors).toEqual([]);
});
