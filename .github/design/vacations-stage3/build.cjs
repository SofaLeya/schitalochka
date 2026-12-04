const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '../../..');
const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const main = [...app.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(s => s[1].includes('function viewVacationsTab('))[1];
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

const { seed } = require('./fixture.cjs');

const frame = `<!doctype html><html lang="ru" class="cheer" data-theme="dark"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; form-action 'none'">
<style>${fonts}\n${theme}</style>
${markup}
<script>${engine}
setTimeout=window.setTimeout.bind(window);
navPush=function(){};navBack=function(){};
${seed}
})();
</script></html>`;

const packed = gzipSync(frame).toString('base64').match(/.{1,120}/g).join('\n');
fs.writeFileSync(path.join(__dirname, 'preview.html'), `<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about:; style-src 'unsafe-inline'">
<title>СчиталОчка · Планирование отпусков</title>
<style>html,body{height:100%;margin:0;background:#140a2c;color:#f6f0ff;font:16px system-ui}iframe{display:block;width:100%;height:100%;height:100dvh;border:0}p{margin:16px}</style>
<p id="error" hidden>Открой превью в актуальном браузере.</p>
<iframe title="Планирование отпусков" sandbox="allow-scripts allow-forms"></iframe>
<script type="application/octet-stream" id="offline">${packed}</script>
<script>
(async()=>{
  const data=Uint8Array.from(atob(document.getElementById('offline').textContent), c=>c.charCodeAt(0));
  const html=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  document.querySelector('iframe').srcdoc=html;
})().catch(()=>{document.querySelector('iframe').hidden=true;document.getElementById('error').hidden=false});
</script></html>`);
