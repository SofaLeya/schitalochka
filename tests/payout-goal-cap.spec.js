const { test, expect } = require('@playwright/test');

async function probe(page, scenario) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw Error('payout-income-link probe marker missing');
    await route.fulfill({ response, body: html.replace(marker, 'window.__piProbe = ' + scenario.toString() + ';\n' + marker) });
  });
  await page.goto('/index.html');
  return page.evaluate(() => window.__piProbe());
}

const patch = (page, o) => page.evaluate(o => {
  const d = JSON.parse(localStorage.getItem('podkopka-v1'));
  Object.assign(d, o);
  localStorage.setItem('podkopka-v1', JSON.stringify(d));
}, o);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1') || '{}'));

// These UI scenarios assume an ordinary payout day, not a New Year bank holiday.
const PAYOUT_DAY = new Date(2026, 11, 15, 12);
async function boot(page) {
  await page.clock.setFixedTime(PAYOUT_DAY);
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
  await page.goto('/index.html');
  await page.click('[data-a=onbSkip]');
}

function ymDay() {
  const t = PAYOUT_DAY;
  const ym = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0');
  const day = Math.min(28, t.getDate());
  const date = ym + '-' + String(day).padStart(2, '0');
  const today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  return { t, ym, day, date, today };
}

function liveBal(st) {
  return (st.accounts || []).filter(a => a.type === 'main' || (a.type === 'other' && a.live)).reduce((sum, a) => {
    let b = +a.start || 0;
    (st.entries || []).forEach(e => {
      if (e.nobal || e.hist) return;
      if (e.type === 't') { if (e.from === a.id) b -= +e.amt || 0; if (e.to === a.id) b += +e.amt || 0; }
      else if (e.type === 'e' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b -= +e.amt || 0;
      else if (e.type === 'i' && (e.acc || st.accounts.find(x => x.type === 'main').id) === a.id) b += +e.amt || 0;
    });
    return sum + b;
  }, 0);
}

async function seedUnmarked(page, extra) {
  const { ym, day, date } = ymDay();
  await patch(page, Object.assign({
    demo: false, simple: false, planFrom: ym + '-01', unameAsked: 1,
    accounts: [
      { id: 'a1', name: 'Карта', type: 'main', start: 20000 },
      { id: 'k1', name: 'Подкопка', type: 'save', start: 0 }
    ],
    incomes: [{ id: 'i1', name: 'Аванс', amt: 8000, day, acc: 'a1' }],
    rules: [{ id: 'r1', name: 'Подкопка', amt: 1500, day, acc: 'k1' }],
    entries: [], carry: [], skips: [], ruleZero: {}
  }, extra || {}));
  await page.reload();
  return { ym, day, date, today: ymDay().today };
}

async function clickPotButton(page, locator) {
  await expect.poll(async () => {
    if (await page.locator('#po_inc').isVisible().catch(() => false)) return true;
    for (const sel of ['.pot-configured-pending', '.pot-configured-history']) {
      const fold = page.locator(sel);
      if (await fold.count() && !(await fold.evaluate(el => el.open).catch(() => false))) {
        await fold.locator('summary').click({ timeout: 1000 }).catch(() => {});
      }
    }
    const btn = locator.first();
    if (!(await btn.isVisible().catch(() => false))) return false;
    await btn.click({ timeout: 1000 }).catch(() => {});
    return page.locator('#po_inc').isVisible().catch(() => false);
  }, { timeout: 15000 }).toBe(true);
}

async function fixture(page, amounts, rules){
  const {ym,day,date}=ymDay();
  const accounts=[{id:'card0',name:'Карта 0',type:'main',start:0},
    {id:'card1',name:'Карта 1',type:'other',live:true,start:0},
    {id:'pig',name:'Цель',type:'save',start:0,goal:1000}];
  await seedUnmarked(page,{accounts,incomes:amounts.map((amt,i)=>({id:'job'+i,name:'Выплата '+i,amt,day,acc:'card'+i})),
    rules:rules.map((amt,i)=>({id:'r'+i,name:'Взнос '+i,amt,day,acc:'pig',stop:1})),
    entries:amounts.map((amt,i)=>({id:'i'+i,iid:'job'+i,payYm:ym,date,amt,acc:'card'+i,type:'i',cat:'salary'})),
  });
  await page.click('[data-a=tab][data-v=plan]');
  await page.getByRole('button',{name:'Копилки',exact:true}).click();
  return amounts.map((_,i)=>'job'+i+'@'+ym+'#'+day);
}
async function open(page,key){
  await clickPotButton(page,page.locator('[data-a=applyP][data-occ="'+key+'"]'));
}
async function distribute(page){
  await page.locator('[data-a=poDo]').click();
  await expect(page.locator('#ov .sheet')).toBeHidden();
}
const transferred=d=>d.entries.filter(e=>e.type==='t').reduce((n,e)=>n+e.amt,0);
test('следующая выплата покрывает остаток цели без повторного вычитания первого взноса',async({page})=>{
  await boot(page);
  const [a,b]=await fixture(page,[400,1000],[1000]);
  await open(page,a);
  await expect(page.locator('.po_in[data-rule=r0]')).toHaveValue('400');
  // No future carry: the other payout of this day funds the open remainder.
  await page.locator('#po_short').selectOption('none');
  await distribute(page);
  expect(transferred(await stored(page))).toBe(400);
  expect((await stored(page)).carry).toEqual([]);
  await open(page,b);
  await expect(page.locator('.po_in[data-rule=r0]')).toHaveValue('600');
  await distribute(page);
  const d=await stored(page);
  expect(transferred(d)).toBe(1000);
  expect(liveBal(d)).toBe(400);
});
test('два правила делят один остаток цели, а не дублируют его',async({page})=>{
  await boot(page);
  const [a]=await fixture(page,[2000],[800,800]);
  await open(page,a);
  await expect(page.locator('.po_in[data-rule=r0]')).toHaveValue('800');
  await expect(page.locator('.po_in[data-rule=r1]')).toHaveValue('200');
  expect(transferred(await stored(page))).toBe(0);
  await distribute(page);
  const d=await stored(page);
  expect(transferred(d)).toBe(1000);
  expect(liveBal(d)).toBe(1000);
});
