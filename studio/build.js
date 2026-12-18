// Inlines the renderer, the bundled diagram library, the template editor and the starter
// documents into studio.src.html to produce one self-contained file: dist/studio.html.
//   node studio/build.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

// "<!--" and "<script" inside an inline script switch the HTML parser into states where
// "</script>" no longer ends the block, so both are written as JS escapes.
const safeJs = js => js.replace(/<!--/g, '<\\x21--').replace(/<(\/?)script/gi, '<$1scr\\x69pt');
const safeJson = v => JSON.stringify(v).replace(/<(?=!--|\/?script)/gi, '\\u003c');

const lib = path.join(root, 'vendor/mermaid.min.js');
const fill = {
  '/*@@COMPONENTS@@*/': safeJs(read('studio/components.js')),
  '/*@@MENU_CSS@@*/': read('studio/menu-ui.css'),
  '/*@@BLOCKS@@*/': safeJs(read('studio/blocks.js')),
  '/*@@EDIT_CSS@@*/': read('studio/preview-edit.css'),
  '/*@@EDIT_JS@@*/': safeJs(read('studio/preview-edit.js')),
  '/*@@MENU_JS@@*/': safeJs(read('studio/menu-ui.js')),
  '/*@@PUBLISH@@*/': safeJs(read('src/publish.js')),
  '/*@@PUB_CSS@@*/': read('studio/publish-ui.css'),
  '<!--@@PUB_HTML@@-->': read('studio/publish-ui.html'),
  '/*@@PUB_JS@@*/': safeJs(read('studio/publish-ui.js')),
  '/*@@SHEET@@*/': safeJs(read('src/sheet.js')),
  '/*@@CHARTS@@*/': safeJs(read('src/charts.js')),
  '/*@@RENDER@@*/': safeJs(read('src/render.js')),
  '/*@@PPTX@@*/': safeJs(read('src/pptx.js')),
  '/*@@PPTX_CSS@@*/': read('studio/pptx-ui.css'),
  '<!--@@PPTX_HTML@@-->': read('studio/pptx-ui.html'),
  '/*@@PPTX_JS@@*/': safeJs(read('studio/pptx-ui.js')),
  '/*@@CHART_CSS@@*/': read('studio/chart-ui.css'),
  '<!--@@CHART_HTML@@-->': read('studio/chart-ui.html'),
  '/*@@CHART_JS@@*/': safeJs(read('studio/chart-ui.js')),
  '/*@@TPL_CSS@@*/': read('studio/template-ui.css'),
  '<!--@@TPL_HTML@@-->': read('studio/template-ui.html'),
  '/*@@TPL_JS@@*/': safeJs(read('studio/template-ui.js')),
  '/*@@MERMAID@@*/': safeJson(fs.existsSync(lib) ? read('vendor/mermaid.min.js') : ''),
  '/*@@SAMPLE@@*/': safeJson(read('examples/sample.md')),
  '/*@@DEMO@@*/': safeJson(read('examples/demo.md')),
};
let html = read('studio/studio.src.html');
for (const [k, v] of Object.entries(fill)) html = html.split(k).join(v);

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'studio.html');
fs.writeFileSync(out, html, 'utf8');
console.log('Wrote ' + out + ' (' + Math.round(html.length / 1024) + ' KB)');
