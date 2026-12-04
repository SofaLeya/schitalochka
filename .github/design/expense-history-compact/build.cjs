const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '../../..');
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const main = [...app.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(s => s[1].includes('function expenseFunding('))[1];
const end = main.indexOf('if(ensureDlForm())try{saveLocal()}');
if (end < 0) throw new Error('App startup marker missing');

// Run the real UI against disposable in-memory data in an offline, sandboxed frame.
const engine = main.slice(0, end).replace("'use strict';", `'use strict';
var localStorage={getItem:function(){return null},setItem:function(){},removeItem:function(){}};
var sessionStorage=localStorage;
var setTimeout=function(){return 0},setInterval=setTimeout;
`).replace('if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()', '');
const theme = app.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/@font-face\s*\{[^}]*CormorantGaramond\.woff[^}]*\}/g, '');
const stage2 = fs.readFileSync(path.join(__dirname, '../income-ux-stage2/preview.html'), 'utf8');
const fonts = stage2.slice(stage2.indexOf('/*\nCopyright 2021'), stage2.indexOf(':root {'));
const markup = app.slice(app.indexOf('<div id="app"></div>'), app.indexOf('<script src="tgbk.js">'));

const date = '2026-12-04';
const fixture = {
  v: 1, setup: 1, onb: 1, unameAsked: 1, planAsked: 1, demo: false, simple: false,
  cur: 'RUB', planFrom: date, dayLimit: 1800, incomes: [], rules: [],
  accounts: [
    { id: 'main', name: 'Основная карта', type: 'main', start: 12000 },
    { id: 'beauty', name: 'Бьюти', type: 'save', start: 0 },
    { id: 'reserve', name: 'Подушка', type: 'save', start: 0 },
    { id: 'backup', name: 'Резервная карта', type: 'other', start: 1000 },
  ],
  entries: [
    { id: 'salary', type: 'i', cat: 'salary', amt: 32000, acc: 'main', note: 'Студия «Маяк»' },
    { id: 'save-beauty', type: 't', amt: 3000, from: 'main', to: 'beauty' },
    { id: 'save-reserve', type: 't', amt: 2000, from: 'main', to: 'reserve' },
    { id: 'coffee', type: 'e', cat: 'food', amt: 240, acc: 'main', note: 'Кофе' },
    { id: 'salon', type: 'e', cat: 'beauty', amt: 1390, acc: 'main', note: 'Салон', funding: [
      { acc: 'main', amt: 890, nat: 890, cur: 'RUB' },
      { acc: 'beauty', amt: 500, nat: 500, cur: 'RUB' },
    ] },
  ].map(entry => ({ ...entry, date })),
};

const frame = `<!doctype html><html lang="ru" class="cheer" data-theme="dark"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'">
<style>${fonts}\n${theme}</style>
${markup}
<script>${engine}
T='${date}';
S=migrate(${JSON.stringify(fixture)});
S.seenVer=APP_VER;dayTick=function(){};
setTimeout=window.setTimeout.bind(window);
navPush=function(){};navBack=function(){};
tab='hist';vym=T.slice(0,7);render();
})();
</script></html>`;

const packed = gzipSync(frame).toString('base64').match(/.{1,120}/g).join('\n');
fs.writeFileSync(path.join(__dirname, 'preview.html'), `<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about:; style-src 'unsafe-inline'">
<title>СчиталОчка · История и оплата с нескольких счетов</title>
<style>html,body{height:100%;margin:0;background:#140a2c;color:#f6f0ff;font:16px system-ui}iframe{display:block;width:100%;height:100%;height:100dvh;border:0}p{margin:16px}</style>
<p id="error" hidden>Открой превью в актуальном браузере.</p>
<iframe title="История и оплата с нескольких счетов" sandbox="allow-scripts allow-forms"></iframe>
<script type="application/octet-stream" id="offline">${packed}</script>
<script>
(async()=>{
  const data=Uint8Array.from(atob(document.getElementById('offline').textContent), c=>c.charCodeAt(0));
  const html=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  document.querySelector('iframe').srcdoc=html;
})().catch(()=>{document.querySelector('iframe').hidden=true;document.getElementById('error').hidden=false});
</script></html>`);
