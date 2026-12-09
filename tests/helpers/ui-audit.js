const fs = require('fs');
const path = require('path');

const WIDTHS = [320, 360, 393, 412, 480];
const TABLET = { width: 768, height: 1024 };
const DESKTOP = { width: 1280, height: 800 };
const FIXED_DATE = '2026-12-01';
const MIN_TAP = 40;
const MIN_AMOUNT_W = 120;

function outDir(name) {
  const base = process.env.UI_AUDIT_OUT || path.join(__dirname, '../../ui-audit-out', name || 'run');
  fs.mkdirSync(base, { recursive: true });
  return base;
}

async function blockNet(page) {
  await page.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
}

async function seed(page, patch) {
  await blockNet(page);
  const patchSrc = typeof patch === 'function' ? patch.toString() : '';
  await page.addInitScript(() => {
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    const s = document.createElement('style');
    // шрифты и фоновые/пет-анимации стабилизируем; анимацию открытия .sheet оставляем — ждём её в waitSheetReady
    s.textContent = 'html,body{font-family:Arial,Helvetica,sans-serif!important;caret-color:transparent!important}' +
      '.monster .mbox>svg,.bgs,.bgc,.bgr,.bgd,.bgf,.bobx,.bgm,.bl,.fc-sparks i,.zzz,.lyb,.snb{animation:none!important;transition:none!important}';
    document.documentElement.appendChild(s);
  });
  await page.route(/\/index\.html(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const html = await response.text();
    const marker = '})();\n/* Новая версия на сайте:';
    if (!html.includes(marker)) throw new Error('UI audit seed marker not found');
    // инъекция внутрь IIFE, где живут S/T/render
    const boot = `window.__uiGo=function(t,p,code){
      if(t!=null)tab=t;if(p!=null)itab=p==='p'?'payments':p==='m'?'calendar':p;if(code)eval(code);render();
    };
    window.__uiAuditSeed=function(){
      T='2026-12-01';
      S.cur='USD';
      S.mrate={RUB:0.01,EUR:1.1,GEL:0.35,KZT:0.002};
      RT={RUB:0.01,EUR:1.1,GEL:0.35,KZT:0.002,at:'2026-12-01'};
      S.demo=false;S.setup=1;S.onb=1;S.unameAsked=1;S.nopet=0;
      S.pet={kind:'fluff',name:'Мохнатик',theme:'',hue:0,size:'m',bg:1,bgo:100,acc:[]};
      S.accounts=[
        {id:'a1',name:'Основная карта с очень длинным названием банка',type:'main',start:125000.55},
        {id:'pig',name:'Копилка «Отпуск и путешествия»',type:'save',start:3400.25}
      ];
      S.incomes=[{id:'sal',name:'Зарплата',amt:2000,day:25,cur:'USD',source:{kind:'other',freq:'monthly',basis:'payment',amount:2000,net:true,tax:0,start:'2026-11-01',dates:[25],interval:1,unit:'days',quantity:1,share:50,days:[],hours:8,method:'fixed',shift:false,secondId:'',cur:'USD'}}];
      S.recur=[{id:'mort',name:'Ипотека',amt:5000,day:12,cat:'rent',cur:'RUB'}];
      S.entries=[
        {id:'e1',type:'e',amt:12.34,cat:'cafe',date:'2026-12-01',note:'Кофе',acc:'a1',cls:'want'},
        {id:'e2',type:'e',amt:0,cat:'other',date:'2026-11-30',note:'Нулевая',acc:'a1',cls:'need'}
      ];
      S.rules=[];S.rare=[];S.simple=false;
      ${patchSrc ? `(${patchSrc})();` : ''}
      closeSheet();save();applyPetTheme();bigApply();render();
    };\n`;
    await route.fulfill({ response, body: html.replace(marker, boot + marker) });
  });
  await page.goto('/index.html');
  await page.evaluate(() => window.__uiAuditSeed());
}

async function go(page, tabName, ptabName, codeOrFn) {
  let code = null;
  if (typeof codeOrFn === 'function') {
    const src = codeOrFn.toString();
    const m = src.match(/^(?:async\s*)?function\s*\([^)]*\)\s*\{([\s\S]*)\}$/) || src.match(/^\([^)]*\)\s*=>\s*\{([\s\S]*)\}$/) || src.match(/^[^=]*=>\s*\{([\s\S]*)\}$/);
    code = m ? m[1] : null;
    if (!code) throw new Error('go(): cannot extract function body');
  } else if (typeof codeOrFn === 'string') {
    code = codeOrFn;
  }
  await page.evaluate(({ t, p, code }) => {
    window.__uiGo(t, p, code);
  }, { t: tabName == null ? null : tabName, p: ptabName == null ? null : ptabName, code });
}

async function box(page, sel) {
  return page.evaluate(s => {
    const el = document.querySelector(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      top: Math.round(r.top * 10) / 10,
      bottom: Math.round(r.bottom * 10) / 10,
      left: Math.round(r.left * 10) / 10,
      right: Math.round(r.right * 10) / 10,
      visible: cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05,
    };
  }, sel);
}

async function pageOverflowX(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth > 1);
}

async function sheetOverflowX(page) {
  return page.evaluate(() => {
    const sh = document.querySelector('#ov .sheet');
    if (!sh) return false;
    return sh.scrollWidth - sh.clientWidth > 1;
  });
}

async function tapIssues(page, rootSel) {
  return page.evaluate(({ rootSel, min }) => {
    const root = rootSel ? document.querySelector(rootSel) : document;
    if (!root) return [];
    const nodes = root.querySelectorAll('button, a, [role="button"], input, select, summary, .tabs button');
    const bad = [];
    nodes.forEach(el => {
      if (el.disabled || el.getAttribute('aria-hidden') === 'true') return;
      if (el.closest('[hidden]')) return;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      if (r.width < min || r.height < min) {
        bad.push({
          tag: el.tagName.toLowerCase(),
          a: el.getAttribute('data-a') || el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 40),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    });
    return bad;
  }, { rootSel, min: MIN_TAP });
}

async function overlappingPairs(page, sels) {
  return page.evaluate(sels => {
    function rect(sel) {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      return { sel, x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height };
    }
    const boxes = sels.map(rect).filter(Boolean);
    const hits = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const overlap = !(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y);
        if (!overlap) continue;
        const iw = Math.min(a.r, b.r) - Math.max(a.x, b.x);
        const ih = Math.min(a.b, b.b) - Math.max(a.y, b.y);
        if (iw > 4 && ih > 4) hits.push({ a: a.sel, b: b.sel, iw: Math.round(iw), ih: Math.round(ih) });
      }
    }
    return hits;
  }, sels);
}

async function waitSheetReady(page) {
  const sheet = page.locator('#ov .sheet');
  if (await sheet.count()) {
    await sheet.first().waitFor({ state: 'visible' });
    await page.evaluate(async () => {
      const el = document.querySelector('#ov .sheet');
      if (!el || typeof el.getAnimations !== 'function') return;
      const anims = el.getAnimations({ subtree: true }).filter(a => {
        try {
          const it = a.effect && a.effect.getTiming ? a.effect.getTiming().iterations : 1;
          return it !== Infinity && a.playState !== 'idle';
        } catch (e) { return false; }
      });
      await Promise.race([
        Promise.all(anims.map(a => a.finished.catch(() => {}))),
        new Promise(r => setTimeout(r, 500)),
      ]);
    });
    await page.waitForTimeout(40);
  }
}

async function shot(page, file) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  await waitSheetReady(page);
  await page.screenshot({ path: file, fullPage: false });
}

module.exports = {
  WIDTHS, TABLET, DESKTOP, FIXED_DATE, MIN_TAP, MIN_AMOUNT_W,
  outDir, seed, go, box, pageOverflowX, sheetOverflowX, tapIssues, overlappingPairs, shot, blockNet, waitSheetReady,
};
