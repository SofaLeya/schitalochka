const fs = require('node:fs');
const { gzipSync } = require('node:zlib');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
const outputPath = path.join(__dirname, 'preview.html');
const source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const main = scripts.find(s => s[1].includes('function expenseFunding('))[1];
const end = main.indexOf("if(ensureDlForm())try{saveLocal()}");
if (end < 0) throw Error('App startup marker missing');
const isolated = main.slice(0, end).replace("'use strict';", `'use strict';
var localStorage={getItem:function(){return null},setItem:function(){},removeItem:function(){}};
var sessionStorage=localStorage;
var setTimeout=function(){return 0},setInterval=setTimeout;
`);
const css = source.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/@font-face\s*\{[^}]*CormorantGaramond\.woff[^}]*\}/g, '');
const stage2 = fs.readFileSync(path.join(__dirname, '../income-ux-stage2/preview.html'), 'utf8');
const fonts = stage2.slice(stage2.indexOf('/*\nCopyright 2021'),stage2.indexOf(':root {'));
const staticBody = source.slice(source.indexOf('<div id="app"></div>'), source.indexOf('<script src="tgbk.js">'));
const bridge = fs.readFileSync(path.join(__dirname, 'bridge.js'), 'utf8');
const frame = `<!doctype html><html lang="ru" data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:"><style>${fonts}
${css}
body{margin:0;padding:0;background:transparent}#app{padding:0}#tabs{display:none}.card.monster .btn,.card.monster .ghost{min-height:44px}.card.monster .btns{flex-wrap:wrap}</style>
${staticBody}
<script>${isolated}
${bridge}
})();
</script></html>`;
// Rebuild the offline payload from the integrated index.html.
const marker = /(<script type="application\/octet-stream" id="compiled-engine">)[\s\S]*?(<\/script>)/;
const preview = fs.readFileSync(outputPath, 'utf8');
if (!marker.test(preview)) throw Error('Preview payload marker missing');
const payload = gzipSync(frame).toString('base64').match(/.{1,120}/g).join('\n');
fs.writeFileSync(outputPath, preview.replace(marker, (_, open, close) => open + payload + close));
