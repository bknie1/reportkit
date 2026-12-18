// Smoke tests for the renderer and the template rules. Run with: npm test
const assert = require('assert');
const kit = require('../src/render');

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const doc = (md, opts) => kit.document(md, opts).html;

test('progress item becomes a meter', () => {
  const h = kit.convert('- [45/60] Label {amber}').html;
  assert(h.includes('class="meter"') && h.includes('45 of 60') && h.includes('width:75%') && h.includes('fill-amber'));
});
test('plain numbers in prose are not metrics', () => {
  assert(!kit.convert('We closed 45 of 60 items.').html.includes('meter'));
});
test('bar widths come from the numbers', () => {
  const h = kit.convert(':::bar\n- 1 A\n- 3 B\n:::').html;
  assert(h.includes('width:25%') && h.includes('width:75%'));
});
test('hero ring offset follows the percentage', () => {
  assert(kit.convert(':::hero 50% | Label\nHead\n:::').html.includes('stroke-dashoffset="194.8"'));
});
test('example blocks nest by colon count', () => {
  const h = kit.convert('::::example\n:::stats\n- 1 | A\n:::\n::::').html;
  assert(h.includes('class="example') && h.includes('class="card'));
});
test('pill colors are inferred from common words', () => {
  assert(kit.convert('[[Blocked]] [[Done]] [[Odd|gold]]').html.match(/pill red/) && kit.convert('[[Done]]').html.includes('pill green'));
});
test('html in text is escaped', () => {
  assert(!kit.convert('<script>x</script>').html.includes('<script>'));
});
test('default template renders a logo and palette variables', () => {
  const h = doc('# T');
  assert(h.includes('class="wordmark"') && h.includes('--primary:' + kit.DEFAULT_TEMPLATE.colors.primary));
});
test('template colors override the palette, bad values fall back', () => {
  const h = doc('# T', { template: { colors: { primary: '#112233', accent: 'red; } body{display:none' } } });
  assert(h.includes('--primary:#112233') && !h.includes('body{display:none') && h.includes('--accent:' + kit.DEFAULT_TEMPLATE.colors.accent));
});
test('template logo is sanitized', () => {
  const t = kit.normalizeTemplate({ logo: { svg: '<svg onload="x()"><script>1</script></svg>' } });
  assert(t.logo.svg === '<svg></svg>');
});
test('template without a logo renders no wordmark', () => {
  assert(!doc('# T', { template: { logo: null } }).includes('class="wordmark"'));
});
test('only data-image assets are accepted and asset: images resolve', () => {
  const t = { assets: { ok: 'data:image/png;base64,AAAA', bad: 'https://example.com/x.png' } };
  assert(Object.keys(kit.normalizeTemplate(t).assets).join() === 'ok');
  assert(doc('![Cap](asset:ok)', { template: t }).includes('src="data:image/png;base64,AAAA"'));
  assert(kit.document('![Cap](asset:missing)', { template: t }).warnings.length === 1);
});

test('azure devops ::: mermaid fence draws a diagram', () => {
  const r = kit.convert('::: mermaid\ngantt\n    title T\n:::');
  assert(r.mermaid && r.html.includes('class="mermaid"') && r.html.includes('gantt') && !r.warnings.length);
});
test('[[_TOC_]] lists the sections', () => {
  const h = kit.convert('---\ntitle: T\n---\n[[_TOC_]]\n# One\n## Two').html;
  assert(h.includes('class="toc"') && h.includes('href="#sec-1"') && h.includes('id="sec-2"') && !h.includes('_TOC_'));
});
test('cover: full renders a full-page cover and a contents page', () => {
  const h = kit.document('---\ntitle: T\nkicker: K\ntagline: Tag\ncover: full\ncontents: yes\nauthor: A\nversion: 2\n---\n## One\n## Two').html;
  assert(h.includes('<section class="cover">') && !h.includes('<header class="band">') && h.includes('class="contents"') && h.includes('Version 2') && h.includes('cover-doc'));
});
test('hero ring label wraps to fit inside the ring', () => {
  const h = kit.document(':::hero 97% | Of the queue resolved\nHead\n:::').html;
  assert(h.includes('>OF THE QUEUE</text>') && h.includes('>RESOLVED</text>'));
});
test('without cover: full the header band stays', () => {
  const h = kit.document('---\ntitle: T\n---\n## One').html;
  assert(h.includes('<header class="band">') && !h.includes('<section class="cover">'));
});

// ---- PowerPoint ----
const pptx = require('../src/pptx');
// the parts of a stored zip, checking each CRC on the way
const unzip = bytes => {
  const zlib = require('zlib'), buf = Buffer.from(bytes), files = {};
  for (let o = 0; buf.readUInt32LE(o) === 0x04034b50;) {
    const size = buf.readUInt32LE(o + 18), nameLen = buf.readUInt16LE(o + 26), name = buf.toString('utf8', o + 30, o + 30 + nameLen);
    const data = buf.subarray(o + 30 + nameLen, o + 30 + nameLen + size);
    if (zlib.crc32) assert.strictEqual(zlib.crc32(data), buf.readUInt32LE(o + 14), 'crc of ' + name);
    files[name] = data.toString('utf8');
    o += 30 + nameLen + size;
  }
  return files;
};
const wellFormed = (xml, name) => {
  const open = [];
  for (const m of xml.replace(/<\?[^>]*\?>/g, '').matchAll(/<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>|<|&(?!amp;|lt;|gt;|quot;)/g)) {
    assert(m[2], name + ': stray markup near ' + m.index);
    if (m[1]) assert.strictEqual(open.pop(), m[2], name + ': mismatched tag');
    else if (!m[4]) open.push(m[2]);
  }
  assert.strictEqual(open.length, 0, name + ': unclosed tag');
};
const texts = xml => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]);
const cardsOf = xml => (xml.match(/name="Card \d+"/g) || []).length;
const DECK = '---\ntitle: Deck & <Co>\nfooter: Foot\n---\n:::panel Slide 1: First\n**Alpha**  \nabout alpha\n\n**Beta**\n:::\n\n## Second\n| A | B |\n|---|---|\n| [[Done]] | [70%] |\n';

test('pptx defaults to sections when a panel is only part of one', () => {
  const md = '## One\n:::panel Aside\ntext\n:::\n## Two\ntext';
  assert.deepStrictEqual(pptx.buildPptx(md, { titleSlide: false }).slides, ['One', 'Two']);
  assert.deepStrictEqual(pptx.buildPptx(md, { pick: 'panels', titleSlide: false }).slides, ['Aside']);
});
test('pptx lists panels and sections and picks summary panels by default', () => {
  assert.deepStrictEqual(pptx.listItems(DECK).map(i => i.kind + ':' + i.title), ['panel:First', 'section:Second']);
  assert.deepStrictEqual(pptx.buildPptx(DECK).slides, ['Deck & <Co>', 'First']);
  assert.deepStrictEqual(pptx.select(pptx.listItems(DECK), '').map(i => i.title), ['First']); // what the Studio ticks
  assert.deepStrictEqual(pptx.buildPptx(DECK, { pick: 'sections', titleSlide: false }).slides, ['Second']);
  assert.deepStrictEqual(pptx.buildPptx(DECK, { pick: '2,first', titleSlide: false }).slides, ['Second', 'First']);
  assert.deepStrictEqual(pptx.buildPptx(DECK, { pick: [1], titleSlide: false }).slides, ['First']);
  assert.throws(() => pptx.buildPptx(DECK, { pick: '9' }), /No slide item/);
  assert.throws(() => pptx.buildPptx(DECK, { pick: [] }), /Nothing/);
});
test('pptx parts are well formed, declared and linked', () => {
  const files = unzip(pptx.buildPptx(DECK, { pick: 'all' }).bytes);
  const types = files['[Content_Types].xml'];
  for (const [name, xml] of Object.entries(files)) {
    if (/\.(xml|rels)$/.test(name)) wellFormed(xml, name);
    if (/^ppt\/(slides|slideLayouts|slideMasters|theme)\/[^/]+\.xml$/.test(name)) assert(types.includes('PartName="/' + name + '"'), name + ' has no content type');
    if (!/\.rels$/.test(name)) continue;
    const base = name.replace(/_rels\/[^/]+$/, '');
    for (const m of xml.matchAll(/Target="([^"]+)"/g)) assert(files[require('path').posix.join(base, m[1])] !== undefined, name + ' points at missing ' + m[1]);
  }
  assert(files['ppt/media/logo.svg'].includes('<svg') && !files['ppt/media/logo.svg'].includes('currentColor'));
});
test('pptx turns bold lead lines into cards, six to a slide', () => {
  const md = '## Many\n' + Array.from({ length: 8 }, (_, i) => '**Card ' + (i + 1) + '**\ntext').join('\n\n');
  const deck = pptx.buildPptx(md, { titleSlide: false }), files = unzip(deck.bytes);
  assert.deepStrictEqual(deck.slides, ['Many', 'Many (cont.)']);
  assert.strictEqual(cardsOf(files['ppt/slides/slide1.xml']), 6);
  assert.strictEqual(cardsOf(files['ppt/slides/slide2.xml']), 2);
});
test('pptx keeps tables native and marks as plain text', () => {
  const xml = unzip(pptx.buildPptx(DECK, { pick: 'sections', titleSlide: false }).bytes)['ppt/slides/slide1.xml'];
  assert(xml.includes('<a:tbl>'));
  assert(texts(xml).includes('Done') && texts(xml).includes('70%'));
});
test('pptx splits a long table and repeats its header', () => {
  const md = '## Long\n| Name | Note |\n|---|---|\n' + Array.from({ length: 40 }, (_, i) => '| row ' + i + ' | n |').join('\n');
  const deck = pptx.buildPptx(md, { titleSlide: false }), files = unzip(deck.bytes);
  assert(deck.slides.length > 1);
  const all = deck.slides.map((_, i) => texts(files['ppt/slides/slide' + (i + 1) + '.xml']));
  all.forEach(t => assert(t.includes('Name')));
  assert.strictEqual(all.flat().filter(t => /^row /.test(t)).length, 40);
});
test('pptx bolds a callout lead once and warns about what it leaves out', () => {
  const deck = pptx.buildPptx('## S\n> [!note] **Why.** Because.\n\n![x](a.png)\n\n:::chart bar\nx,y\na,1\n:::\n', { titleSlide: false });
  const t = texts(unzip(deck.bytes)['ppt/slides/slide1.xml']);
  assert(t.includes('Why.') && !t.some(v => v.includes('**')));
  assert.strictEqual(deck.warnings.length, 2);
});
test('pptx words progress marks and keeps test card lines apart', () => {
  const md = '## A\n**One**\n- [80%] Tool {blue}\n\n## B\n:::testcard 1 T\nPass: yes\nFail: no\n:::';
  const files = unzip(pptx.buildPptx(md, { titleSlide: false }).bytes);
  assert(texts(files['ppt/slides/slide1.xml']).join(' ').includes('Tool: 80%'));
  const card = files['ppt/slides/slide2.xml'];
  assert(/Pass<\/a:t>(?:(?!Fail).)*<\/a:p>/s.test(card));
});
test('pptx theme takes the template colors and drops unsafe values', () => {
  const files = unzip(pptx.buildPptx('## A\ntext', { template: { colors: { primary: '#123456', accent: '"/><x' }, logo: null, font: 'Georgia, serif' } }).bytes);
  const theme = files['ppt/theme/theme1.xml'];
  assert(theme.includes('<a:accent1><a:srgbClr val="123456"/>') && theme.includes('typeface="Georgia"') && !theme.includes('<x'));
  assert(!Object.keys(files).some(n => n.startsWith('ppt/media/')));
});

// ---- spreadsheets and charts ----
const sheet = require('../src/sheet');
const charts = require('../src/charts');
const { buildXlsx } = require('./xlsx-writer');
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const count = (s, re) => (s.match(re) || []).length;

test('csv handles quotes, embedded commas and a tab delimiter', () => {
  assert.deepStrictEqual(sheet.parseCsv('a,b\n"x, y","say ""hi"""\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
  assert.deepStrictEqual(sheet.parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
});
test('table types columns as number, date or text and keeps blanks null', () => {
  const t = sheet.toTable(sheet.parseCsv('Task,Start,Hours\nA,2026-03-02,"1,200"\nB,3/9/2026,\nC,Mar 16 2026,5'));
  assert.deepStrictEqual(t.columns.map(c => c.type), ['text', 'date', 'number']);
  assert(t.columns[1].values[0] === Date.UTC(2026, 2, 2) && t.columns[1].values[1] === Date.UTC(2026, 2, 9));
  assert(t.columns[2].values[0] === 1200 && t.columns[2].values[1] === null);
});
test('title rows above the data are skipped by choosing the header row', () => {
  const t = sheet.toTable([['Plan'], [], ['A', 'B'], [1, 2]].slice(2));
  assert(t.columns[0].name === 'A' && t.length === 1);
});

const plan = [
  ['Task', 'Phase', 'Start', 'End', 'Done'],
  ['Design', 'Plan', D(2026, 11, 2), D(2026, 11, 20), 0.5],
  ['Build', 'Make', D(2026, 11, 16), D(2027, 1, 15), 0],
  ['Launch', 'Make', D(2027, 1, 20), null, null],
];
(async () => {
  const wb = await sheet.readWorkbook(buildXlsx([{ name: 'Plan', rows: plan }, { name: 'Other', rows: [['A'], [1]] }]), 'plan.xlsx');
  test('xlsx read: sheets, shared strings, numbers and date styles', () => {
    assert(wb.sheets.length === 2 && wb.sheets[0].name === 'Plan');
    const t = sheet.toTable(wb.sheets[0].rows);
    assert.deepStrictEqual(t.columns.map(c => c.type), ['text', 'text', 'date', 'date', 'number']);
    assert(t.columns[2].values[0] === Date.UTC(2026, 10, 2) && t.columns[4].values[0] === 0.5 && t.columns[3].values[2] === null);
  });
  const t = sheet.toTable(wb.sheets[0].rows);
  test('auto spec finds the gantt columns', () => {
    const sp = charts.autoSpec(t);
    assert(sp.type === 'gantt' && sp.task === 0 && sp.group === 1 && sp.start === 2 && sp.end === 3 && sp.progress === 4);
  });
  test('gantt draws one bar or milestone per task, a legend and a today line', () => {
    const sp = charts.autoSpec(t); sp.todayMs = Date.UTC(2026, 11, 1);
    const r = charts.render(t, sp, charts.paletteFromTemplate(kit.DEFAULT_TEMPLATE));
    assert(r.svg.startsWith('<svg') && count(r.svg, /<clipPath/g) === 2 && count(r.svg, /<path d="M[\d.]+,[\d.]+L[\d.]+,[\d.]+L[\d.]+,[\d.]+L/g) === 1);
    assert(r.svg.includes('>Today<') && r.svg.includes('>Plan<') && r.svg.includes('>Make<') && !r.warnings.length);
  });
  test('gantt without a usable end column explains what to pick', () => {
    const sp = charts.autoSpec(t); sp.end = null;
    assert.throws(() => charts.render(t, sp, null), /end date column, or a duration/);
  });
  test('gantt group colors follow the template palette and fold past six', () => {
    const rows = [['Task', 'Group', 'Start', 'End']];
    for (let i = 0; i < 8; i++) rows.push(['T' + i, 'G' + i, D(2026, 1, 1 + i), D(2026, 1, 5 + i)]);
    const tb = sheet.toTable(rows), r = charts.render(tb, charts.autoSpec(tb, 'gantt'), charts.paletteFromTemplate({ colors: { primary: '#112233' } }));
    assert(r.svg.includes('#112233') && r.svg.includes('>Other<') && r.warnings.length === 1);
  });
  test('column chart draws a bar per category and series; stacked draws segments', () => {
    const tb = sheet.toTable(sheet.parseCsv('Term,A,B\nF23,10,5\nF24,12,6\nF25,15,8'));
    const pal = charts.paletteFromTemplate(null);
    assert(count(charts.render(tb, charts.autoSpec(tb, 'bar'), pal).svg, /<path d=/g) === 6);
    assert(count(charts.render(tb, charts.autoSpec(tb, 'stacked'), pal).svg, /<path d=/g) === 6);
    assert(count(charts.render(tb, charts.autoSpec(tb, 'line'), pal).svg, /<circle/g) === 6);
  });
  test('ranked bars sort largest first; share folds a long tail into Other', () => {
    const tb = sheet.toTable(sheet.parseCsv('Name,N\nsmall,1\nbig,9\nmid,5'));
    const svg = charts.render(tb, charts.autoSpec(tb, 'hbar'), null).svg;
    assert(svg.indexOf('>big<') < svg.indexOf('>mid<') && svg.indexOf('>mid<') < svg.indexOf('>small<'));
    const many = sheet.toTable(sheet.parseCsv('Name,N\n' + Array.from({ length: 9 }, (_, i) => 'p' + i + ',' + (10 - i)).join('\n')));
    assert(charts.render(many, charts.autoSpec(many, 'share'), null).svg.includes('>Other<'));
  });
  test('a chart block in a report draws an svg and reports a missing column', () => {
    const md = ':::chart gantt Plan\ntask: Task\nstart: Start\nend: End\n\nTask,Start,End\nA,2026-01-05,2026-01-30\nB,2026-02-02,2026-02-27\n:::';
    const r = kit.document(md);
    assert(r.html.includes('<figure class="chart"><svg') && !r.warnings.length);
    assert(kit.document(md.replace('start: Start', 'start: Nope')).warnings.some(w => /Nope/.test(w)));
  });
  test('toBlock writes a block that reads back to the same chart', () => {
    const sp = charts.autoSpec(t); sp.title = 'Round trip'; sp.todayMs = 0;
    const block = charts.toBlock(t, sp);
    assert(block.startsWith(':::chart gantt Round trip') && block.includes('group: Phase') && block.includes('2026-11-02'));
    assert(kit.document(block).html.includes('<figure class="chart"><svg'));
  });
  const comp = require('../studio/components');
  test('every insertable component renders without a warning', () => {
    const items = comp.GROUPS.flatMap(g => g.items).filter(i => i.text);
    assert(items.length >= 30);
    items.forEach(i => {
      const r = kit.document('# T\n\n## Section\n\n' + i.text, { mermaid: 'x' });
      assert(!r.warnings.length, i.label + ': ' + r.warnings.join('; '));
      assert(!r.html.includes('Unknown block'), i.label);
      if (i.sel) assert(i.text.includes(i.sel), i.label + ' placeholder is not in its text');
    });
  });
  test('header components add keys to the front matter and keep existing values', () => {
    const cover = comp.GROUPS[0].items.find(i => i.label === 'Full-page cover').front;
    let r = comp.applyFront('## Body\n', cover);
    assert(r.changed && r.md.startsWith('---\ncover: full\n') && r.md.endsWith('---\n\n## Body\n'));
    const r2 = comp.applyFront('---\ntitle: Mine\nauthor: Me\n---\n## Body\n', cover);
    assert(r2.md.includes('title: Mine') && r2.md.includes('author: Me') && !r2.md.includes('Your name') && r2.md.includes('cover: full'));
    assert(comp.applyFront(r2.md, cover).changed === false);
    assert(kit.document(r2.md).html.includes('<section class="cover">'));
  });
  // ---- block editing ----
  const bl = require('../studio/blocks');
  const body = h => h.replace(/^[\s\S]*?<\/header>/, '');
  test('every component reads into fields and writes back to the same report', () => {
    comp.GROUPS.flatMap(g => g.items).filter(i => i.text).forEach(i => {
      const model = bl.parse(i.text);
      assert(model.type !== 'raw' || /diagram|raw|testcard|code|text/.test(model.kind || 'raw'), i.label + ' parsed as ' + model.type + ' ' + model.kind);
      const again = bl.build(model);
      const a = body(kit.document('# T\n\n## S\n\n' + i.text, { mermaid: 'x' }).html), b = body(kit.document('# T\n\n## S\n\n' + again, { mermaid: 'x' }).html);
      assert.strictEqual(b, a, i.label + ' changed when written back');
    });
  });
  test('the form editors know the common component types', () => {
    const types = comp.GROUPS.flatMap(g => g.items).filter(i => i.text).map(i => bl.parse(i.text).type);
    ['heading', 'paragraph', 'callout', 'hero', 'stats', 'bar', 'meters', 'checklist', 'table', 'defs', 'panel', 'columns', 'chart', 'pagebreak'].forEach(t => assert(types.includes(t), t + ' missing'));
  });
  test('moving a block rewrites only its place in the text', () => {
    const md = 'A one\n\nB one\nB two\n\nC one\n';
    assert.strictEqual(bl.moveBlock(md, 0, 1, 5), 'B one\nB two\n\nA one\n\nC one\n');
    assert.strictEqual(bl.moveBlock(md, 5, 6, 0), 'C one\n\nA one\n\nB one\nB two\n');
    assert.strictEqual(bl.moveBlock(md, 0, 1, 2), md);
    assert.strictEqual(bl.moveBlock(md, 2, 4, 7), 'A one\n\nC one\n\nB one\nB two\n');
    assert.strictEqual(bl.duplicateBlock(md, 2, 4), 'A one\n\nB one\nB two\n\nB one\nB two\n\nC one\n');
    assert.strictEqual(bl.removeBlock(md, 2, 4), 'A one\n\nC one\n');
    assert.strictEqual(bl.replaceBlock(md, 0, 1, 'New\ntext'), 'New\ntext\n\nB one\nB two\n\nC one\n');
    assert.strictEqual(bl.insertAt(md, 2, 'X'), 'A one\n\nX\n\nB one\nB two\n\nC one\n');
  });
  test('a source map ties every drawn block to its lines', () => {
    const md = '---\ntitle: T\n---\n\n## One\n\nPara a\nline b\n\n<!-- note -->\n\n:::stats\n- 1 | A\n:::\n\n- x\n- y\n';
    const html = kit.document(md, { sourceMap: true }).html, L = md.split('\n'), got = [];
    html.replace(/<rk-b data-s="(\d+)" data-e="(\d+)">/g, (_, s, e) => got.push(L.slice(+s, +e).join('|')));
    assert.deepStrictEqual(got, ['## One', 'Para a|line b', ':::stats|- 1 | A|:::', '- x|- y']);
    assert(!kit.document(md).html.includes('<rk-b') && html.includes('data-rk="header"'));
  });
  test('header edits set, change and remove keys', () => {
    const md = '---\ntitle: Old\nkicker: K\n---\n\n## Body\n';
    const out = bl.setFront(md, { title: 'New', kicker: '', author: 'Me' });
    assert.strictEqual(out, '---\ntitle: New\nauthor: Me\n---\n\n## Body\n');
    assert.strictEqual(bl.setFront('## Body\n', { title: 'T' }), '---\ntitle: T\n---\n\n## Body\n');
    assert.strictEqual(bl.setFront(md, { title: '', kicker: '' }), '\n## Body\n'.replace(/^\n/, ''));
    assert.deepStrictEqual(bl.leadHeading('# Hello\n\ntext'), { text: 'Hello', line: 0 });
  });
  // ---- publishing, against a fake GitHub ----
  const pub = require('../src/publish');
  const atest = async (name, fn) => { await fn(); n++; console.log('ok - ' + name); };
  const fakeGitHub = (init) => {
    const st = Object.assign({ login: 'Pat', token: 'tok', repos: {}, calls: [] }, init || {});
    const f = async (url, o) => {
      const path = url.replace('https://api.github.com', ''), m = o.method, body = o.body ? JSON.parse(o.body) : null;
      st.calls.push(m + ' ' + path);
      const reply = (status, data) => ({ status, json: async () => data });
      if (o.headers.Authorization !== 'Bearer ' + st.token) return reply(401, { message: 'Bad credentials' });
      if (path === '/user') return reply(200, { login: st.login });
      if (path === '/user/repos' && m === 'POST') {
        if (st.repos[body.name]) return reply(422, { message: 'name already exists' });
        st.repos[body.name] = { private: body.private, default_branch: 'main', files: { 'README.md': { sha: 's0' } }, pages: false };
        return reply(201, { default_branch: 'main', private: body.private });
      }
      let mt = path.match(/^\/repos\/([^/]+)\/([^/?]+)(\/pages|\/contents\/([^?]+))?/);
      if (!mt) return reply(404, {});
      const repo = st.repos[mt[2]];
      if (!repo || mt[1] !== st.login) return reply(404, { message: 'Not Found' });
      if (!mt[3]) return reply(200, { default_branch: repo.default_branch, private: repo.private });
      if (mt[3] === '/pages') {
        if (m === 'GET') return repo.pages ? reply(200, {}) : reply(404, {});
        repo.pages = body.source; return reply(201, {});
      }
      const file = decodeURIComponent(mt[4]);
      if (m === 'GET') return repo.files[file] ? reply(200, { sha: repo.files[file].sha }) : reply(404, {});
      if (m === 'PUT') {
        if (repo.files[file] && body.sha !== repo.files[file].sha) return reply(409, { message: 'sha mismatch' });
        repo.files[file] = { sha: 'sha' + (st.calls.length), content: Buffer.from(body.content, 'base64').toString('utf8') };
        return reply(201, {});
      }
      if (m === 'DELETE') {
        if (body.sha !== repo.files[file].sha) return reply(409, {});
        delete repo.files[file]; return reply(200, {});
      }
      return reply(404, {});
    };
    return { st, f };
  };
  await atest('publish creates the repo, writes the page and turns on Pages', async () => {
    const g = fakeGitHub();
    const r = await pub.publish({ token: 'tok', repo: 'my-reports', path: 'index.html', html: '<h1>Caf\u00e9 \u2713</h1>' }, g.f);
    assert.strictEqual(r.url, 'https://pat.github.io/my-reports/');
    assert(r.createdRepo && !r.replaced && r.pagesOn);
    assert.strictEqual(g.st.repos['my-reports'].files['index.html'].content, '<h1>Caf\u00e9 \u2713</h1>');
    assert.deepStrictEqual(g.st.repos['my-reports'].pages, { branch: 'main', path: '/' });
    assert.strictEqual(g.st.repos['my-reports'].private, false);
  });
  await atest('publish refuses to overwrite until replace is set, then updates with the sha', async () => {
    const g = fakeGitHub();
    const o = { token: 'tok', repo: 'r1', path: 'q3/report.html', html: 'one' };
    await pub.publish(o, g.f);
    await assert.rejects(() => pub.publish(Object.assign({}, o, { html: 'two' }), g.f), e => e.code === 'exists');
    assert.strictEqual(g.st.repos.r1.files['q3/report.html'].content, 'one');
    const r = await pub.publish(Object.assign({}, o, { html: 'two', replace: true }), g.f);
    assert(r.replaced && !r.createdRepo);
    assert.strictEqual(g.st.repos.r1.files['q3/report.html'].content, 'two');
    assert.strictEqual(r.url, 'https://pat.github.io/r1/q3/report.html');
  });
  await atest('a bad token, a private repo and bad names are rejected before any write', async () => {
    const g = fakeGitHub();
    await assert.rejects(() => pub.publish({ token: 'nope', repo: 'r', path: 'index.html', html: 'x' }, g.f), e => e.code === 'auth');
    g.st.repos.priv = { private: true, default_branch: 'main', files: {}, pages: false };
    await assert.rejects(() => pub.publish({ token: 'tok', repo: 'priv', path: 'index.html', html: 'x' }, g.f), e => e.code === 'private');
    for (const bad of [{ repo: 'a b' }, { repo: '..' }, { path: '../x.html' }, { path: 'x.txt' }, { path: '.git/x.html' }]) {
      await assert.rejects(() => pub.publish(Object.assign({ token: 'tok', repo: 'r', path: 'index.html', html: 'x' }, bad), g.f));
    }
    assert(!g.st.calls.some(c => c.startsWith('PUT') || c.startsWith('POST')));
  });
  await atest('unpublish deletes the page and keeps the repo', async () => {
    const g = fakeGitHub();
    await pub.publish({ token: 'tok', repo: 'r2', path: 'index.html', html: 'x' }, g.f);
    await pub.unpublish({ token: 'tok', repo: 'r2', path: 'index.html' }, g.f);
    assert(!g.st.repos.r2.files['index.html'] && g.st.repos.r2.files['README.md']);
    await assert.rejects(() => pub.unpublish({ token: 'tok', repo: 'r2', path: 'index.html' }, g.f), e => e.code === 'missing');
  });
  test('page addresses follow GitHub Pages rules', () => {
    assert.strictEqual(pub.pageUrl('Pat', 'pat.github.io', 'index.html'), 'https://pat.github.io/');
    assert.strictEqual(pub.pageUrl('Pat', 'pat.github.io', 'a.html'), 'https://pat.github.io/a.html');
    assert.strictEqual(pub.pageUrl('Pat', 'site', 'docs/index.html'), 'https://pat.github.io/site/docs/');
    assert.strictEqual(pub.slugify('Q3 Report: Final!'), 'q3-report-final');
  });
  test('the scan flags emails, nine-digit IDs and SSNs in visible text only', () => {
    const s = pub.scan('<p>Write to a@b.edu</p><p>ID 912345678</p><p>123-45-6789</p><style>.x{width:123456789px}</style><script>var a=912345678</script><p>1,234,567,890 and 2026-11-16</p>');
    assert.deepStrictEqual(s.map(x => x.kind + ':' + x.count).sort(), ['email:1', 'id:1', 'ssn:1']);
    assert.deepStrictEqual(pub.scan('<p>Enrollment rose 12% to 4,512.</p>'), []);
    assert.deepStrictEqual(pub.scan('<p>Student 912345678.</p><p>ID (912345678), then 3.123456789 and 1,234,567,890</p>').map(x => x.kind + ':' + x.count), ['id:2']);
  });
  console.log(n + ' passed');
})().catch(e => { console.error(e); process.exit(1); });
