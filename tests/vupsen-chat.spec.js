const { test, expect } = require('@playwright/test');
const KEY = 'podkopka-v1';
const YDKEY = 'yd-sync';
const MARKER = '})();\n/* Новая версия на сайте:';
const today = '2026-12-25';

function profile(extra = {}) {
  return {
    v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: true, nopet: false, g2L: 1,
    pet: { name: 'Вупсень' },
    cur: 'RUB', dayLimit: 2000, planFrom: '2026-12-01',
    accounts: [{ id: 'main', name: 'Карта', type: 'main', start: 8000 }],
    incomes: [], recur: [], rules: [],
    entries: [{ id: 'e1', type: 'e', amt: 400, date: today, cat: 'food', acc: 'main' }],
    carry: [], skips: [], ruleZero: {},
    ...extra
  };
}

async function open(page, state, day = today, url = '/index.html') {
  const net = [];
  await page.clock.install({ time: new Date(day + 'T12:00:00') });
  await page.clock.setFixedTime(new Date(day + 'T12:00:00'));
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => { net.push(r.request().url()); return r.abort(); });
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch(), html = await response.text();
    if (!html.includes(MARKER)) throw new Error('marker missing');
    const probe = `window.__VP={read(){return VupsenHost.read()},ask(q){return Vupsen.ask(q)},canon(){var pd=S.simple?null:perDay(),spent=Math.max(0,dayNet(T).v);return {lim:dayLimitNow(),left:homeTodayLeft(pd,spent),spent:spent,bal:balance(),pi:planInfo(),temp:cashGapTempActive()?S.dayLimitTemp:null}},money(n){return money(n)},dateLabel(d){return dlabel(d)}};\n`;
    await route.fulfill({ response, body: html.replace(MARKER, probe + MARKER) });
  });
  await page.addInitScript(({ key, state }) => { localStorage.setItem(key, JSON.stringify(state)); }, { key: KEY, state });
  await page.goto(url);
  await page.waitForFunction(() => window.__VP && window.Vupsen);
  await page.waitForFunction(() => {
    const raw = localStorage.getItem('podkopka-v1') || '';
    return raw.includes('planHistRestored') || raw.includes('"simple":true');
  });
  let prev = '';
  for (let i = 0; i < 10; i++) {
    const cur = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
    if (cur === prev) break;
    prev = cur;
    await page.waitForTimeout(50);
  }
  return net;
}

async function freeze(page) {
  return page.evaluate(({ key, yd }) => ({
    profile: localStorage.getItem(key), yd: localStorage.getItem(yd), keys: Object.keys(localStorage).sort()
  }), { key: KEY, yd: YDKEY });
}

async function openChat(page) {
  await page.getByRole('button', { name: 'Открыть чат' }).click();
  await expect(page.getByRole('dialog', { name: 'Вупсень' })).toBeVisible();
}

test('карточка, приветствие и назад на 320 и 390', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 740 });
    await open(page, profile());
    const card = page.locator('.card.monster');
    await expect(card.getByRole('button', { name: 'Сменить' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Открыть чат' })).toBeVisible();
    const talk = await card.getByRole('button', { name: 'Открыть чат' }).boundingBox();
    expect(talk.width).toBe(44);
    expect(talk.height).toBe(44);
    const pet = await card.getByRole('button', { name: 'Погладить монстрика' }).boundingBox();
    expect(talk.y).toBeGreaterThanOrEqual(pet.y + pet.height);
    await expect(card.locator('.pet-heading .vupsen-talk')).toHaveCount(0);
    await openChat(page);
    await expect(page.getByText('Привет!')).toBeVisible();
    await expect(page.getByText('Помогу разобраться с бюджетом.')).toBeVisible();
    await expect(page.locator('#vupsen-chat .vc-hero svg')).toBeVisible();
    for (const height of [740, 410]) {
      await page.setViewportSize({ width, height });
      const bounds = await page.locator('#vc-log').evaluate(el => {
        const rect = node => { const r = node.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const hero = el.querySelector('.vc-hero');
        return { log: rect(el), hero: rect(hero), items: ['svg','b','.fine'].map(selector => rect(hero.querySelector(selector))), top: el.scrollTop, form: rect(document.querySelector('#vc-form')) };
      });
      expect(bounds.top).toBe(0);
      for (const r of bounds.items) {
        expect(r[0]).toBeGreaterThanOrEqual(bounds.hero[0]); expect(r[2]).toBeLessThanOrEqual(bounds.hero[2]);
        expect(r[1]).toBeGreaterThanOrEqual(Math.max(bounds.hero[1],bounds.log[1]));
        expect(r[3]).toBeLessThanOrEqual(Math.min(bounds.hero[3],bounds.log[3]));
      }
      expect(bounds.form[3]).toBeLessThanOrEqual(height);
      if (process.env.VUP_SCREENSHOTS) await page.screenshot({path: process.env.VUP_SCREENSHOTS + '/welcome-' + width + 'x' + height + '.png'});
    }
    await page.setViewportSize({width,height:740});
    await expect(page.getByRole('button', { name: 'Почему у меня такой лимит?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Сколько у меня в копилке?' })).toBeVisible();
    await expect(page.getByPlaceholder('Задай вопрос…')).toBeVisible();
    await page.getByRole('button', { name: 'Назад' }).click();
    await expect(page.locator('#vupsen-chat')).toBeHidden();
    await expect(page.locator('.hero')).toBeVisible();
  }
});

test('подсказки, покупка, уточнение и очистка без записи профиля', async ({ page }) => {
  const net = await open(page, profile());
  await page.waitForFunction(() => (localStorage.getItem('podkopka-v1') || '').includes('planHistRestored'));
  let prev = '';
  for (let i = 0; i < 20; i++) {
    const cur = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
    if (cur === prev) break;
    prev = cur;
    await page.waitForTimeout(50);
  }
  const before = await freeze(page);
  const afterLoad = net.length;
  await openChat(page);
  await page.getByRole('button', { name: 'Сколько могу потратить сегодня?' }).click();
  await page.clock.fastForward(3200);
  const spend = await page.evaluate(() => window.__VP.ask('Сколько могу потратить сегодня?'));
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(spend.text);
  await page.getByRole('button', { name: 'Почему такой лимит?' }).click();
  await page.clock.fastForward(3200);
  const why = await page.evaluate(() => window.__VP.ask('Почему у меня такой лимит?'));
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(why.text);

  await page.getByPlaceholder('Задай вопрос…').fill('Могу купить кольцо за 5к?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const buy = await page.evaluate(() => window.__VP.ask('Могу купить кольцо за 5к?'));
  const canon = await page.evaluate(() => window.__VP.canon());
  expect(buy.ok).toBeTruthy();
  expect(buy.amounts.left).toBe(canon.left);
  expect(buy.amounts.purchase).toBe(5000);
  const card = page.locator('#vupsen-chat .vc-msg.bot').last();
  await expect(card).toContainText(await page.evaluate(n => window.__VP.money(n), buy.amounts.left));
  await expect(card).toContainText(await page.evaluate(n => window.__VP.money(n), buy.amounts.purchase));
  await expect(card).toContainText(await page.evaluate(n => window.__VP.money(n), buy.amounts.balance));
  if (buy.amounts.overLimit > 0) {
    await expect(card.locator('.vc-warn')).toContainText(await page.evaluate(n => window.__VP.money(n), buy.amounts.overLimit));
  }
  await expect(card).toContainText('пока не могу оценить');

  await page.getByRole('button', { name: 'Другая покупка' }).click();
  await expect(page.getByPlaceholder('Задай вопрос…')).toHaveValue('Могу купить вещь за ');
  await page.getByPlaceholder('Задай вопрос…').fill('Могу купить кольцо через неделю за 5000?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const clarify = await page.evaluate(() => window.__VP.ask('Могу купить кольцо через неделю за 5000?'));
  expect(clarify.needClarify).toBeTruthy();
  const last = page.locator('#vupsen-chat .vc-msg.bot').last();
  await expect(last).toContainText(clarify.text);
  await expect(last.locator('.vc-card')).toHaveCount(0);
  await expect(last.locator('.vc-warn')).toHaveCount(0);

  await page.locator('#vupsen-chat [data-a=vupsenMenu]').click();
  await page.getByRole('button', { name: 'Очистить переписку' }).click();
  await expect(page.getByText('Привет!')).toBeVisible();
  await expect(page.locator('#vupsen-chat .vc-msg')).toHaveCount(0);
  expect(await freeze(page)).toEqual(before);
  expect(net.slice(afterLoad)).toEqual([]);
});

test('клавиатура не перекрывает ввод, длинный ответ прокручивается, offline после загрузки', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await open(page, profile());
  await openChat(page);
  await page.getByPlaceholder('Задай вопрос…').focus();
  const input = page.getByPlaceholder('Задай вопрос…');
  for (const height of [420, 740, 410, 740, 420, 740]) {
    await page.setViewportSize({ width: 390, height });
    await expect(input).toBeVisible();
    // visualViewport resize is delivered asynchronously by Chromium. Check the
    // rendered bounds, not a transient layout from before the event.
    await expect.poll(async () => {
      const box = await input.boundingBox();
      return box.y + box.height;
    }).toBeLessThanOrEqual(height);
    await expect.poll(async () => {
      const box = await page.locator('#vupsen-chat').boundingBox();
      return Math.round(box.height);
    }).toBe(height);
  }

  await page.getByRole('button', { name: 'Могу купить вещь за 5 000 ₽?' }).click();
  await page.clock.fastForward(3200);
  const log = page.locator('#vc-log');
  await expect(log).toBeVisible();
  const metrics = await log.evaluate(el => ({ sh: el.scrollHeight, ch: el.clientHeight, st: el.scrollTop }));
  if (metrics.sh > metrics.ch + 8) {
    await log.evaluate(el => { el.scrollTop = 0; });
    await log.evaluate(el => { el.scrollTop = el.scrollHeight; });
    expect(await log.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  }

  await context.setOffline(true);
  await page.getByPlaceholder('Задай вопрос…').fill('Почему у меня такой лимит?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText('Лимит');
  await context.setOffline(false);
});

test('покупка показывает полный срок прогноза: безопасный и с дефицитом', async ({ page }) => {
  const payout = {
    simple: false, dayLimit: 500, nopet: false, pet: { name: 'Вупсень' },
    accounts: [
      { id: 'a', type: 'main', name: 'Карта А', start: 5000 },
      { id: 'b', type: 'other', live: true, name: 'Карта Б', start: 2000 },
      { id: 'k', type: 'save', name: 'Копилка', start: 1000 }
    ],
    incomes: [{ id: 'early', name: 'Зарплата А', amt: 2400, day: 5, scheduled: '2026-12-30', sourceYM: '2027-01', acc: 'b' }],
    entries: [{ id: 'receipt', type: 'i', cat: 'salary', amt: 1500, date: today, acc: 'b', iid: 'early', payYm: '2027-01' }],
    recur: [{ id: 'rent', name: 'Аренда', amt: 3000, day: 26, cat: 'rent', acc: 'a' }, {id:'rent2',name:'Платёж',amt:1000,day:27,cat:'rent',acc:'a'}]
  };
  await open(page, profile(payout));
  await page.waitForFunction(() => (localStorage.getItem('podkopka-v1') || '').includes('planHistRestored'));
  let prev = '';
  for (let i = 0; i < 20; i++) {
    const cur = await page.evaluate(() => localStorage.getItem('podkopka-v1'));
    if (cur === prev) break;
    prev = cur;
    await page.waitForTimeout(50);
  }
  const before = await freeze(page);
  await openChat(page);

  await page.getByPlaceholder('Задай вопрос…').fill('Могу купить кольцо за 400?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const okBuy = await page.evaluate(() => window.__VP.ask('Могу купить кольцо за 400?'));
  expect(okBuy.reasons).toContain('forecast-ok');
  expect(okBuy.dates.until).toBeTruthy();
  const untilLabel = await page.evaluate(d => window.__VP.dateLabel(d), okBuy.dates.until);
  const okCard = page.locator('#vupsen-chat .vc-msg.bot').last();
  await expect(okCard).toContainText('До ' + untilLabel);
  await expect(okCard).toContainText('прогноз не показывает дефицит');
  await expect(okCard).toContainText('Безопасный остаток ' + await page.evaluate(n => window.__VP.money(n), okBuy.amounts.safe));
  await expect(okCard).toContainText('Это оценка по текущему плану, а не обещание.');
  await expect(okCard).not.toContainText('пока не могу оценить');

  await page.getByPlaceholder('Задай вопрос…').fill('Могу купить кольцо за 6000?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const gapBuy = await page.evaluate(() => window.__VP.ask('Могу купить кольцо за 6000?'));
  expect(gapBuy.reasons).toContain('forecast-gap');
  expect(gapBuy.dates.until).toBeTruthy();
  expect(gapBuy.dates.gapDate).toBe('2026-12-26');
  expect(gapBuy.amounts.firstNeed).toBe(500);
  expect(gapBuy.amounts.need).toBe(1500);
  expect(gapBuy.dates.minDate).toBe('2026-12-27');
  expect(gapBuy.text).toContain('500 ₽ (26 декабря)');
  expect(gapBuy.text).toContain('1 500 ₽ (27 декабря)');
  const gapUntil = await page.evaluate(d => window.__VP.dateLabel(d), gapBuy.dates.until);
  const gapDay = await page.evaluate(d => window.__VP.dateLabel(d), gapBuy.dates.gapDate);
  const gapCard = page.locator('#vupsen-chat .vc-msg.bot').last();
  await expect(gapCard).toContainText('До ' + gapUntil);
  await expect(gapCard).toContainText('по прогнозу не хватит ' + await page.evaluate(n => window.__VP.money(n), gapBuy.amounts.firstNeed));
  await expect(gapCard).toContainText('Максимальная нехватка 1 500 ₽ (27 декабря)');
  await expect(gapCard).toContainText(gapDay);
  await expect(gapCard).toContainText('Безопасный остаток ' + await page.evaluate(n => window.__VP.money(n), gapBuy.amounts.safe));
  await expect(gapCard).toContainText('Наличие денег на счёте само по себе не значит, что их хватит до выплаты.');
  expect(await freeze(page)).toEqual(before);
});

test('чат показывает ответ навыка копилок и не пишет профиль', async ({ page }) => {
  await open(page, profile({
    accounts: [
      { id: 'main', name: 'Карта', type: 'main', start: 8000 },
      { id: 'sav', name: 'Накопления', type: 'save', start: 3500, goal: 10000 }
    ]
  }));
  await page.waitForFunction(() => (localStorage.getItem('podkopka-v1') || '').includes('planHistRestored'));
  const before = await freeze(page);
  await openChat(page);
  await page.getByPlaceholder('Задай вопрос…').fill('Сколько у меня в копилке Накопления?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const ans = await page.evaluate(() => window.__VP.ask('Сколько у меня в копилке Накопления?'));
  expect(ans.skill).toBe('piggies');
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(ans.text);
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last().locator('.vc-card')).toHaveCount(0);
  await page.getByPlaceholder('Задай вопрос…').fill('Сколько у меня в копилке Космос?');
  await page.getByRole('button', { name: 'Отправить' }).click();
  await page.clock.fastForward(3200);
  const clarify = await page.evaluate(() => window.__VP.ask('Сколько у меня в копилке Космос?'));
  expect(clarify.needClarify).toBeTruthy();
  await expect(page.locator('#vupsen-chat .vc-msg.bot').last()).toContainText(clarify.text);
  expect(await freeze(page)).toEqual(before);
});

test('системная кнопка назад закрывает чат, демо ?vupsen=1 сохраняется', async ({ page }) => {
  await open(page, profile());
  await openChat(page);
  await page.goBack();
  await expect(page.locator('#vupsen-chat')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Открыть чат' })).toBeVisible();

  await open(page, profile({ nopet: true, pet: undefined }), today, '/index.html?vupsen=1');
  await expect(page.getByRole('region', { name: 'Помощник, техническое демо' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Открыть чат' })).toHaveCount(0);
});

test('магическая пауза, безопасный повтор и черновик; выход и очистка отменяют отложенный ответ', async ({page}) => {
  await open(page, profile());
  await openChat(page);
  await page.clock.pauseAt(new Date(today+'T12:01:00'));
  const input = page.locator('#vc-q'), send = page.locator('#vc-form button'), typing = page.locator('.vc-typing');
  const q = 'Сколько могу потратить сегодня?';
  await input.fill(q);
  await input.press('Enter');
  await expect(page.locator('.vc-msg.me')).toHaveText(q);
  await expect(typing).toHaveText(/Вупсень колдует/);
  await expect(send).toBeDisabled();
  await input.fill('Не потеряй меня');
  await input.press('Enter');
  await page.clock.fastForward(3000);
  await expect(typing).toBeVisible();
  await expect(page.locator('.vc-msg.bot')).toHaveCount(0);
  await page.emulateMedia({reducedMotion:'reduce'});
  expect(await typing.locator('i').first().evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
  if (process.env.VUP_SCREENSHOTS) await page.screenshot({path: process.env.VUP_SCREENSHOTS + '/typing.png'});
  await page.clock.fastForward(200);
  await expect(typing).toHaveCount(0);
  await expect(page.locator('.vc-msg.bot')).toHaveCount(1);
  await expect(page.locator('.vc-msg.me')).toHaveCount(1);
  await expect(input).toHaveValue('Не потеряй меня');
  await expect(input).toBeFocused();
  await input.fill(q);
  await input.press('Enter');
  await page.getByRole('button',{name:'Назад'}).click();
  await expect(page.locator('#vupsen-chat')).toBeHidden();
  await openChat(page);
  await page.clock.fastForward(5000);
  await expect(page.locator('.vc-msg.bot')).toHaveCount(1);
  await expect(input).toHaveValue(q);
  await input.press('Enter');
  await page.getByRole('button',{name:'Ещё',exact:true}).click();
  await page.getByRole('button',{name:'Очистить переписку'}).click();
  await page.clock.fastForward(5000);
  await expect(page.getByText('Привет!')).toBeVisible();
  await expect(page.locator('#vc-log .vc-msg')).toHaveCount(0);
  await expect(input).toHaveValue('');
});

test('разные профили: имя на карточке, в чате и при наборе только своё', async ({ browser, baseURL }) => {
  const cases = [['Лис & Луна','Лис & Луна'], ['Туман','Туман'], ['', 'Копейка']];
  const contexts = [];
  try {
    for (const [name, shown] of cases) {
      const ctx = await browser.newContext({ baseURL }); contexts.push(ctx);
      const page = await ctx.newPage();
      await open(page, profile({pet: { name }}));
      await expect(page.locator('.pet-name')).toHaveText(shown);
      await page.locator('[data-a="vupsenChat"]').click();
      await expect(page.getByRole('dialog',{name: shown, exact:true})).toBeVisible();
      await expect(page.locator('#vc-q')).toHaveAttribute('aria-label','Вопрос монстрику');
      await page.locator('.vc-hints button').first().click();
      await expect(page.locator('.vc-typing')).toContainText(shown+' колдует');
      await expect(page.locator('#vupsen-chat')).not.toContainText('Вупсень');
    }
    for (const [i, ctx] of contexts.entries()) {
      const page = ctx.pages()[0];
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('podkopka-v1')).pet.name)).toBe(cases[i][0]);
    }
  } finally { await Promise.all(contexts.map(c=>c.close())); }
});

for (const width of [320, 360, 390]) for (const [name, size] of [['Вупсень','m'], ['Сумеречный Дракон','m'], ['Вупсень','l']]) {
  test('маленький значок на магическом фоне, крупный текст: '+width+' '+name+' '+size, async ({ page }) => {
    await page.setViewportSize({width,height:900});
    await page.addInitScript(() => localStorage.setItem('sch-big','1'));
    await open(page,profile({pet:{name,size,bg:'forest',bgo:100}}));
    const card=page.locator('.card.monster.magic-bg');
    await expect(card).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/bigtext/);
    await expect(card.locator('.pet-name')).toHaveText(name);
    await expect(card.locator('.pet-heading .vupsen-talk')).toHaveCount(0);
    const talk=card.getByRole('button',{name:'Открыть чат'});
    await expect(talk).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(talk).toHaveCSS('box-shadow','none');
    await expect(talk).toHaveCSS('backdrop-filter','none');
    const tapBox=await talk.boundingBox(),iconBox=await talk.locator('svg').boundingBox();
    expect(tapBox.width).toBeGreaterThanOrEqual(44);expect(tapBox.height).toBeGreaterThanOrEqual(44);
    expect(iconBox.width).toBeGreaterThanOrEqual(14);expect(iconBox.width).toBeLessThanOrEqual(18);
    await card.evaluate(el=>el.scrollIntoView({block:'center'}));
    const geometry=await card.evaluate(el=>{
      const title=el.querySelector('.pet-name'),range=document.createRange();range.selectNodeContents(title);
      const lines=[...range.getClientRects()],b=el.querySelector('.vupsen-talk'),pet=el.querySelector('.mbox'),pick=el.querySelector('[data-a=petPick]');
      const box=b.getBoundingClientRect(),p=pet.getBoundingClientRect(),c=el.getBoundingClientRect(),t=title.getBoundingClientRect(),ch=pick.getBoundingClientRect();
      const overlap=(a,d)=>Math.min(a.right,d.right)-Math.max(a.left,d.left)>.5&&Math.min(a.bottom,d.bottom)-Math.max(a.top,d.top)>.5;
      const center=(r)=>document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
      return {lines:lines.length, readable:lines.every(r=>r.left>=t.left-.5&&r.right<=t.right+.5), overlaps:overlap(box,p)||overlap(box,t)||overlap(box,ch)||overlap(t,ch), inside:box.left>=c.left&&box.right<=c.right&&box.top>=c.top&&box.bottom<=c.bottom, hit:b.contains(center(box))&&pet.contains(center(p)), noOverflow:el.scrollWidth<=el.clientWidth+1};
    });
    expect(geometry.readable).toBeTruthy();
    if(name==='Вупсень')expect(geometry.lines).toBe(1);
    expect(geometry.overlaps).toBeFalsy();expect(geometry.inside).toBeTruthy();expect(geometry.hit).toBeTruthy();expect(geometry.noOverflow).toBeTruthy();
    await talk.click();
    await expect(page.getByRole('dialog',{name,exact:true})).toBeVisible();
  });
}
