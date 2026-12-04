const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');

const root = path.resolve(__dirname, '../../..');
const { execFileSync } = require('node:child_process');
// The approved preview stays reproducible after the implementation lands.
const app = execFileSync('git', ['show', '7acd22f:index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
const main = [...app.matchAll(/<script>([\s\S]*?)<\/script>/g)].find(s => s[1].includes('function payoutSheet('))[1];
const end = main.indexOf("if(ensureDlForm())try{saveLocal()}");
if (end < 0) throw new Error('App startup marker missing');

const raw = process.argv[2] === '--raw';
let engine = main.slice(0, end).replace("'use strict';", `'use strict';
var localStorage={getItem:function(){return null},setItem:function(){},removeItem:function(){}};
var sessionStorage=localStorage;
var setTimeout=function(){return 0},setInterval=setTimeout;
`);
const carry = 'var carryBlock=(!edit&&cr.length)';
if (!engine.includes(carry)) throw new Error('Reopened carry row marker missing');
if (!raw) {
  // Preview-only mounting: rebuild the rows first, then use the existing core replan on open.
  engine = engine.replace(carry, `var previewPaidCarries=S.entries.filter(function(e){
    return e.type==='t'&&e.carryRestore&&e.payKey===(ctx.occKey||ctx.prefKey);
  });
  var carryBlock=(cr.length||previewPaidCarries.length)`);
  const carryRowsEnd = ").join('')+'<div class=\"fine\" style=\"margin-top:6px\">Сумму можно изменить.";
  if (!engine.includes(carryRowsEnd)) throw new Error('Carry rows end missing');
  engine = engine.replace(carryRowsEnd, `).join('')+previewPaidCarries.map(function(e){
    return row('',e.to,e.amt,'data-po-paid-carry="1" data-acc="'+esc(e.to)+'"','с '+dlabel(e.carryRestore.from),e,0);
  }).join('')+'<div class="fine" style="margin-top:6px">Сумму можно изменить.`);
  engine = engine.replace("document.querySelectorAll('.po_in[data-carry]'));",
    "document.querySelectorAll('.po_in[data-carry],.po_in[data-po-paid-carry]'));");
}

const theme = app.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/@font-face\s*\{[^}]*CormorantGaramond\.woff[^}]*\}/g, '');
const stage2 = fs.readFileSync(path.join(__dirname, '../income-ux-stage2/preview.html'), 'utf8');
const fonts = stage2.slice(stage2.indexOf('/*\nCopyright 2021'), stage2.indexOf(':root {'));
const markup = app.slice(app.indexOf('<div id="app"></div>'), app.indexOf('<script src="tgbk.js">'));
const style = fs.readFileSync(path.join(__dirname, 'preview.css'), 'utf8');
const adapter = fs.readFileSync(path.join(__dirname, 'preview.js'), 'utf8');
const frame = `<!doctype html><html lang="ru" class="cheer" data-theme="dark"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:">
<style>${fonts}\n${theme}\n${style}</style>
<div id="demo-top"><header><b>СчиталОчка</b><span class="fine">Превью</span></header>
<label for="demo-case" class="fine">Сценарий</label>
<select id="demo-case">
<option value="regular">Обычная выплата</option><option value="partial">Частично разложена</option>
<option value="rest">Излишек в отдельной копилке</option><option value="short">Выплата меньше плана</option>
</select></div>
${markup}
<div id="demo-return" hidden><p id="demo-status" role="status"></p><button class="btn" type="button" id="demo-reopen">Открыть раскладку</button></div>
<script>${engine}
${adapter.replace('/*RAW_MODE*/false', String(raw))}
})();
</script></html>`;

const packed = gzipSync(frame).toString('base64').match(/.{1,120}/g).join('\n');
const launch = `<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; frame-src about:; style-src 'unsafe-inline'; font-src data:; img-src data:">
<title>СчиталОчка · Раскладка выплаты</title>
<style>html,body{height:100%;margin:0;background:#140a2c;color:#f6f0ff;font:16px system-ui}iframe{display:block;width:100%;height:100%;height:100dvh;border:0}p{margin:16px}</style>
<p id="error" hidden>Открой превью в актуальном браузере.</p>
<iframe title="Раскладка выплаты" sandbox="allow-scripts"></iframe>
<script type="application/octet-stream" id="offline">${packed}</script>
<script>
(async()=>{
  const bytes=Uint8Array.from(atob(document.getElementById('offline').textContent), c=>c.charCodeAt(0));
  const html=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  document.querySelector('iframe').srcdoc=html;
})().catch(()=>{document.querySelector('iframe').hidden=true;document.getElementById('error').hidden=false});
</script></html>`;
fs.writeFileSync(raw ? '/tmp/sch-payout-raw.html' : path.join(__dirname, 'preview.html'), launch);
