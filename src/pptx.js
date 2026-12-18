// ReportKit PowerPoint export: "markdown+" in, a .pptx out, with no dependencies.
// A .pptx is a zip of XML parts, written here directly. Text lands in real text boxes and tables, and the
// colors and font become the deck's theme, so the slides can be edited or restyled in PowerPoint.
// Pure, so it runs unchanged in node and in the browser.
//   const { listItems, buildPptx } = require('./pptx');
//   const { bytes, slides, warnings } = buildPptx(md, { template, pick: 'panels', titleSlide: true });
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./render'));
  else root.ReportKitPptx = factory(root.ReportKit);
})(typeof self !== 'undefined' ? self : this, function (kit) {

  // ---- Markdown+ to blocks ---------------------------------------------------------------
  const splitRow = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  const stripBullet = l => l.replace(/^\s*([-*]|\d+\.)\s+/, '');
  const LIST = /^\s*([-*]|\d+\.)\s+/;

  function parseFront(md) {
    const meta = {};
    const m = md.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(\n|$)/);
    if (!m) return { meta, body: md };
    m[1].split('\n').forEach(l => { const k = l.match(/^([A-Za-z]\w*):\s*(.*)$/); if (k) meta[k[1].toLowerCase()] = k[2].trim(); });
    return { meta, body: md.slice(m[0].length) };
  }

  // The same block rules as the renderer, kept as data instead of HTML.
  function parseBlocks(lines, warnings) {
    const out = [];
    let i = 0, m;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (/^<!--/.test(line)) { while (i < lines.length && !/-->/.test(lines[i])) i++; i++; continue; }
      if (/^\s*\[\[_TOC_\]\]\s*$/.test(line)) { i++; continue; }
      if ((m = line.match(/^```\s*(\w*)/))) {
        const body = []; i++;
        while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
        i++;
        if (m[1].toLowerCase() === 'mermaid') warnings.push('A diagram was left out; diagrams are not exported to PowerPoint');
        else out.push({ type: 'code', lines: body });
        continue;
      }
      if ((m = line.match(/^(:{3,})\s*(\w+)\s*(.*)$/))) {
        const close = new RegExp('^:{' + m[1].length + '}\\s*$'), body = []; i++;
        while (i < lines.length && !close.test(lines[i])) body.push(lines[i++]);
        i++;
        out.push(...container(m[2].toLowerCase(), m[3].trim(), body, warnings));
        continue;
      }
      if ((m = line.match(/^(#{1,4})\s+(.*?)\s*#*\s*$/))) { out.push({ type: 'heading', level: m[1].length, text: m[2] }); i++; continue; }
      if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { i++; continue; }
      if (/^!\[[^\]]*\]\([^)]+\)\s*$/.test(line)) { warnings.push('An image was left out; images are not exported to PowerPoint'); i++; continue; }
      if (/^>/.test(line)) {
        const q = [];
        while (i < lines.length && /^>/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
        const tag = q[0].match(/^\[!\w+\]\s*(.*)$/);
        out.push(tag ? { type: 'callout', title: tag[1], text: q.slice(1).join(' ').trim() } : { type: 'para', lines: [q.join(' ')] });
        continue;
      }
      if (/^\s*\|/.test(line)) {
        const rows = [];
        while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
        const hasRule = rows[1] && /^[\s|:-]+$/.test(rows[1]);
        out.push({ type: 'table', head: splitRow(rows[0]), rows: rows.slice(hasRule ? 2 : 1).map(splitRow) });
        continue;
      }
      if (LIST.test(line)) {
        const items = [];
        while (i < lines.length && LIST.test(lines[i])) {
          let t = stripBullet(lines[i++]);
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !LIST.test(lines[i])) t += ' ' + lines[i++].trim();
          const task = t.match(/^\[( |x|X)\]\s+(.*)$/);
          items.push(task ? (task[1] === ' ' ? '\u2610 ' : '\u2611 ') + task[2] : t);
        }
        out.push({ type: 'list', items });
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\||```|>|:::|<!--|\s*([-*]|\d+\.)\s|!\[)/.test(lines[i])) para.push(lines[i++].trim());
      if (!para.length) para.push(lines[i++].trim());
      out.push({ type: 'para', lines: para });
    }
    return out;
  }

  function container(kind, args, body, warnings) {
    const rows = body.map(l => l.trim()).filter(Boolean);
    if (kind === 'panel') return [{ type: 'panel', title: args, blocks: parseBlocks(body, warnings) }];
    if (kind === 'columns') return body.join('\n').split(/\n\s*\|\|\|\s*\n/).flatMap(c => parseBlocks(c.split('\n'), warnings));
    if (kind === 'stats' || kind === 'cards') {
      return [{ type: 'stats', cards: rows.map(stripBullet).map(r => { const [n, t = '', p = ''] = r.split('|').map(x => x.trim()); return { n, t, p }; }) }];
    }
    if (kind === 'defs') {
      return [{ type: 'list', items: rows.map(stripBullet).filter(r => r.includes('::')).map(r => { const k = r.indexOf('::'); return '**' + r.slice(0, k).trim() + '**: ' + r.slice(k + 2).trim(); }) }];
    }
    if (kind === 'bar') {
      return [{ type: 'list', items: rows.map(stripBullet).map(r => r.replace(/\s*\{\w+\}\s*$/, '').replace(/^(\d+(?:\.\d+)?)\s+(.*)$/, '$2: $1')) }];
    }
    if (kind === 'hero') {
      const m = args.match(/^(\d+(?:\.\d+)?%)\s*(?:\|\s*(.*))?$/);
      const [head = '', ...rest] = rows;
      const blocks = m ? [{ type: 'stats', cards: [{ n: m[1], t: m[2] || '', p: '' }] }] : [];
      if (head) blocks.push({ type: 'para', lines: ['**' + head + '**'] });
      if (rest.length) blocks.push({ type: 'para', lines: [rest.join(' ')] });
      return blocks;
    }
    if (kind === 'testcard') {
      const m = args.match(/^(\S+)\s+(.*)$/);
      const inner = parseBlocks(body.flatMap(l => {
        const marked = l.replace(/^\s*-?\s*([A-Za-z][A-Za-z ]{0,24}?)\s*::\s*/, '**$1**: ').replace(/^\s*(Pass|Fail)\s*:/i, '**$1**:');
        return marked === l ? [l] : ['', marked];
      }), warnings);
      return [{ type: 'panel', title: m ? m[1] + '. ' + m[2] : args, blocks: inner }];
    }
    if (kind === 'example') return parseBlocks(body, warnings);
    warnings.push(kind === 'chart' || kind === 'mermaid'
      ? 'A ' + (kind === 'chart' ? 'chart' : 'diagram') + ' was left out; ' + kind + ' blocks are not exported to PowerPoint'
      : 'Unknown block ":::' + kind + '" was left out');
    return [];
  }

  // ---- Items: the parts of a report that can each become slides ----------------------------
  const plain = s => runs(s).map(r => r.text).join('');
  const slideTitle = s => plain(s).replace(/^slide\s+\d+\s*[:.\-]\s*/i, '').trim();

  function parseReport(md) {
    md = String(md).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const { meta, body } = parseFront(md);
    const warnings = [];
    const blocks = parseBlocks(body.split('\n'), warnings);
    const first = blocks.find(b => b.type === 'heading' && b.level === 1);
    const title = meta.title || (first && plain(first.text)) || 'Report';
    const panels = [], sections = [];
    let section = null;
    // lead marks a panel that comes before the first section: a summary page
    const walk = list => list.forEach(b => {
      if (b.type !== 'panel') return;
      if (b.title) panels.push({ kind: 'panel', title: slideTitle(b.title), blocks: b.blocks, lead: !section });
      walk(b.blocks);
    });
    for (const b of blocks) {
      if (b.type === 'heading' && b.level === 2) { section = { kind: 'section', title: slideTitle(b.text), blocks: [] }; sections.push(section); continue; }
      if (section) section.blocks.push(b);
      walk([b]);
    }
    let items = panels.concat(sections);
    if (!items.length) items = [{ kind: 'section', title: plain(title), blocks: blocks.filter(b => !(b.type === 'heading' && b.level === 1)) }];
    items.forEach((it, k) => { it.id = k + 1; });
    return { meta, title: plain(title), items, warnings };
  }

  const listItems = md => parseReport(md).items.map(({ id, kind, title, lead }) => ({ id, kind, title, lead: !!lead }));

  // spec: nothing (the summary panels ahead of the first section if there are any, else the sections,
  // else the panels), "panels", "sections", "all",
  // or a comma list of item numbers, number ranges and titles. An array of ids is taken as is.
  function select(items, spec) {
    if (Array.isArray(spec)) return items.filter(it => spec.includes(it.id));
    const s = String(spec || '').trim().toLowerCase();
    if (!s) {
      const lead = items.filter(it => it.lead), sections = items.filter(it => it.kind === 'section');
      return lead.length ? lead : sections.length ? sections : items;
    }
    if (s === 'all') return items;
    if (s === 'panels' || s === 'sections') return items.filter(it => it.kind === s.slice(0, -1));
    const chosen = [];
    const add = it => { if (!chosen.includes(it)) chosen.push(it); };
    for (const part of s.split(',').map(x => x.trim()).filter(Boolean)) {
      const range = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      const hits = range ? items.filter(it => it.id >= +range[1] && it.id <= +(range[2] || range[1])) : items.filter(it => it.title.toLowerCase() === part);
      if (!hits.length) throw new Error('No slide item matches "' + part + '"');
      hits.forEach(add);
    }
    return chosen;
  }

  // ---- Inline marks to text runs -------------------------------------------------------------
  // a progress mark, [80%] Label or [45/60] Label, as words
  const meter = s => s
      .replace(/^\[(\d+(?:\.\d+)?)%\]\s*(.*?)\s*(?:\{\w+\})?$/, (all, n, label) => (label ? label + ': ' : '') + n + '%')
      .replace(/^\[(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\]\s*(.*?)\s*(?:\{\w+\})?$/, (all, a, b, label) => (label ? label + ': ' : '') + a + ' of ' + b);

  function runs(s) {
    s = meter(String(s))
      .replace(/\[\[([^\]|]+?)(?:\|\w+)?\]\]/g, '$1')
      .replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
    const out = [];
    const re = /\*\*([^*]+)\*\*|`([^`]+)`|(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g;
    let last = 0, m;
    const push = (text, extra) => { if (text) out.push(Object.assign({ text }, extra)); };
    while ((m = re.exec(s))) {
      push(s.slice(last, m.index));
      if (m[1] != null) push(m[1], { b: true });
      else if (m[2] != null) push(m[2], { code: true });
      else { push(m[3]); push(m[4], { i: true }); }
      last = re.lastIndex;
    }
    push(s.slice(last));
    return out;
  }

  // ---- Items to slide models -----------------------------------------------------------------
  const EMU = 12700; // per point
  const W = 960, H = 540; // a 16:9 slide in points
  const AREA = { x: 36, y: 100, w: W - 72, h: 402 };

  // Rough line count for text of a size in a box: an average glyph is about half the font size wide.
  const lineCount = (text, size, width) => {
    const per = Math.max(8, Math.floor(width / (size * 0.5)));
    let lines = 0, len = 0;
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      if (len && len + 1 + word.length > per) { lines++; len = word.length; }
      else len += (len ? 1 : 0) + word.length;
    }
    return lines + 1;
  };

  // a callout's lead is bold, unless it already carries its own marks
  const calloutText = b => [b.title && !b.title.includes('**') ? '**' + b.title + '**' : b.title, b.text].filter(Boolean).join(' ');
  const boldLead = b => b.type === 'para' && /^\*\*[^*]+\*\*\s*$/.test(b.lines[0]);
  const textOf = blocks => blocks.flatMap(b => {
    if (b.type === 'para') return [b.lines.join(' ')];
    if (b.type === 'list') return b.items.map(t => '\u2022 ' + meter(t));
    if (b.type === 'callout') return [calloutText(b)];
    if (b.type === 'table') return b.rows.map(r => r.join(' | '));
    if (b.type === 'stats') return b.cards.map(c => [c.n, c.t].filter(Boolean).join(' '));
    if (b.type === 'heading') return ['**' + b.text + '**'];
    if (b.type === 'panel') return [(b.title ? '**' + b.title + '**' : '')].concat(textOf(b.blocks)).filter(Boolean);
    if (b.type === 'code') return b.lines;
    return [];
  });

  // Finds the repeated parts of an item that read as cards. Returns { before, cards, after } or null.
  function findCards(blocks) {
    const take = (isStart, make) => {
      const first = blocks.findIndex(isStart);
      if (first < 0) return null;
      const cards = [];
      let k = first;
      while (k < blocks.length && isStart(blocks[k])) { const got = make(k); cards.push(got.card); k = got.next; }
      return cards.length >= 2 ? { before: blocks.slice(0, first), cards, after: blocks.slice(k) } : null;
    };
    return take(boldLead, k => ({ card: { title: blocks[k].lines[0].trim().slice(2, -2), body: blocks[k].lines.length > 1 ? [blocks[k].lines.slice(1).join(' ')] : [] }, next: k + 1 }))
      || take(b => b.type === 'panel', k => ({ card: { title: blocks[k].title, body: textOf(blocks[k].blocks) }, next: k + 1 }))
      || take(b => b.type === 'heading' && b.level === 3, k => {
        let next = k + 1;
        while (next < blocks.length && !(blocks[next].type === 'heading' && blocks[next].level <= 3)) next++;
        return { card: { title: blocks[k].text, body: textOf(blocks.slice(k + 1, next)) }, next };
      })
      || (() => {
        const k = blocks.findIndex(b => b.type === 'stats' && b.cards.length >= 2);
        return k < 0 ? null : { before: blocks.slice(0, k), after: blocks.slice(k + 1), cards: blocks[k].cards.map(c => ({ number: c.n, title: c.t, body: c.p ? [c.p] : [] })) };
      })();
  }

  // Cards go six to a slide at most: 3 across, 2 down.
  function cardSlides(title, cards, intro, warnings) {
    const slides = [];
    for (let at = 0; at < cards.length; at += 6) {
      const group = cards.slice(at, at + 6), n = group.length;
      const cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
      const top = AREA.y + (at === 0 && intro ? 34 : 0), gap = 14;
      const w = (AREA.w - gap * (cols - 1)) / cols, h = (AREA.y + AREA.h - top - gap * (rows - 1)) / rows;
      // the largest text size at which every card on the slide fits its box
      const inner = w - 24;
      const need = size => Math.max(...group.map(c => (c.number ? (size + 18) * 1.2 : 0) +
        lineCount(plain(c.title), size + 3, inner) * (size + 3) * 1.2 +
        c.body.reduce((a, t) => a + lineCount(plain(t), size, inner) * size * 1.2 + 4, 0) + 30));
      let size = 18;
      while (size > 10 && need(size) > h) size--;
      if (need(size) > h) warnings.push('Text on the slide "' + title + '" is long and may run past a card');
      const shapes = [];
      if (at === 0 && intro) shapes.push({ type: 'text', x: AREA.x, y: AREA.y - 4, w: AREA.w, h: 34, paras: [{ text: intro, size: 14, color: 'muted' }] });
      group.forEach((c, k) => {
        const x = AREA.x + (k % cols) * (w + gap), y = top + Math.floor(k / cols) * (h + gap);
        const paras = [];
        if (c.number) paras.push({ text: c.number, size: size + 18, color: 'accent1', bold: true });
        if (c.title) paras.push({ text: c.title, size: size + 3, color: 'accent1', bold: true });
        c.body.forEach(t => paras.push({ text: t, size, color: 'dk1', before: 4 }));
        shapes.push({ type: 'card', x, y, w, h, paras });
      });
      slides.push({ title: title + (at ? ' (cont.)' : ''), shapes });
    }
    return slides;
  }

  // Everything else flows down the slide, continuing on further slides when it runs out of room.
  function flowSlides(title, blocks) {
    const slides = [];
    let shapes = [], y = AREA.y, box = null;
    const bottom = AREA.y + AREA.h;
    const flush = () => { if (shapes.length) slides.push({ title: title + (slides.length ? ' (cont.)' : ''), shapes }); shapes = []; y = AREA.y; box = null; };
    const addPara = (p) => {
      const h = lineCount(plain(p.text), p.size, AREA.w - 20 - (p.bullet ? 18 : 0)) * p.size * 1.2 + (p.before || 0);
      if (y + h > bottom && shapes.length) flush();
      if (!box) { box = { type: 'text', x: AREA.x, y, w: AREA.w, h: 8, paras: [] }; shapes.push(box); }
      box.paras.push(p); box.h += h; y += h;
    };
    const addTable = (head, rows) => {
      const cols = Math.max(head.length, ...rows.map(r => r.length), 1);
      const weight = Array.from({ length: cols }, (_, c) => Math.min(60, Math.max(8, ...[head, ...rows].map(r => plain(r[c] || '').length))));
      const sum = weight.reduce((a, v) => a + v, 0);
      const widths = weight.map(v => v / sum * AREA.w);
      const size = cols > 5 ? 11 : 13;
      const heightOf = r => Math.max(...widths.map((w, c) => lineCount(plain(r[c] || ''), size, w - 14))) * size * 1.2 + 10;
      const pad = r => Array.from({ length: cols }, (_, c) => r[c] || '');
      if (y + 8 + heightOf(head) + (rows.length ? heightOf(rows[0]) : 0) > bottom && shapes.length) flush();
      let k = 0;
      do {
        if (box) { y += 8; box = null; }
        const part = [pad(head)], heights = [heightOf(head)];
        let h = heights[0];
        while (k < rows.length && (part.length === 1 || y + h + heightOf(rows[k]) <= bottom)) { const rh = heightOf(rows[k]); part.push(pad(rows[k++])); heights.push(rh); h += rh; }
        shapes.push({ type: 'table', x: AREA.x, y, w: AREA.w, h, widths, heights, rows: part, size });
        y += h + 12;
        if (k < rows.length) flush();
      } while (k < rows.length);
    };
    const walk = list => list.forEach(b => {
      if (b.type === 'heading') addPara({ text: b.text, size: 20, color: 'accent1', bold: true, before: 8 });
      else if (b.type === 'para') addPara({ text: b.lines.join(' '), size: 16, color: 'dk1', before: 8 });
      else if (b.type === 'list') b.items.forEach(t => addPara({ text: t, size: 16, color: 'dk1', bullet: true, before: 4 }));
      else if (b.type === 'callout') addPara({ text: calloutText(b), size: 15, color: 'accent1', before: 12 });
      else if (b.type === 'code') b.lines.forEach(t => addPara({ text: '`' + t + '`', size: 12, color: 'dk1' }));
      else if (b.type === 'table') addTable(b.head, b.rows);
      else if (b.type === 'stats') b.cards.forEach(c => addPara({ text: '**' + c.n + '** ' + c.t, size: 18, color: 'dk1', before: 6 }));
      else if (b.type === 'panel') { if (b.title) addPara({ text: b.title, size: 18, color: 'accent1', bold: true, before: 10 }); walk(b.blocks); }
    });
    walk(blocks);
    flush();
    return slides;
  }

  function itemSlides(item, warnings) {
    const found = findCards(item.blocks);
    if (!found) {
      const slides = flowSlides(item.title, item.blocks);
      return slides.length ? slides : [{ title: item.title, shapes: [] }];
    }
    // one short line above the cards sits on the card slide; anything longer flows on its own slides
    const short = found.before.length === 1 && found.before[0].type === 'para' && plain(found.before[0].lines.join(' ')).length <= 110;
    const intro = short ? found.before[0].lines.join(' ') : '';
    const lead = short || !found.before.length ? [] : flowSlides(item.title, found.before);
    const rest = found.after.length ? flowSlides(item.title + ' (cont.)', found.after) : [];
    return lead.concat(cardSlides(item.title, found.cards, intro, warnings), rest);
  }

  // ---- XML -----------------------------------------------------------------------------------
  const x = s => String(s).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const emu = v => Math.round(v * EMU);
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const CT = 'application/vnd.openxmlformats-officedocument.';
  const rels = list => HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes(':') ? type : RT + type}" Target="${target}"/>`).join('') + '</Relationships>';

  const fill = c => `<a:solidFill><a:schemeClr val="${c}"/></a:solidFill>`;
  const mix = (c, pct) => `<a:solidFill><a:schemeClr val="${c}"><a:lumMod val="${pct * 1000}"/><a:lumOff val="${(100 - pct) * 1000}"/></a:schemeClr></a:solidFill>`;
  const color = c => c === 'muted' ? mix('dk1', 70) : fill(c);
  const xfrm = (s, tag) => `<${tag || 'a:xfrm'}><a:off x="${emu(s.x)}" y="${emu(s.y)}"/><a:ext cx="${emu(s.w)}" cy="${emu(s.h)}"/></${tag || 'a:xfrm'}>`;

  function runXml(p, r) {
    const attrs = `lang="en-US" sz="${Math.round(p.size * 100)}" b="${p.bold || r.b ? 1 : 0}" i="${r.i ? 1 : 0}" dirty="0"`;
    return `<a:r><a:rPr ${attrs}>${color(p.color || 'dk1')}${r.code ? '<a:latin typeface="Consolas"/>' : ''}</a:rPr><a:t>${x(r.text)}</a:t></a:r>`;
  }
  function paraXml(p) {
    const props = (p.bullet ? ' marL="228600" indent="-228600"' : ' marL="0" indent="0"') + (p.align ? ` algn="${p.align}"` : '');
    const bullet = p.bullet ? `<a:buClr><a:schemeClr val="accent2"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="\u2022"/>` : '<a:buNone/>';
    return `<a:p><a:pPr${props}><a:spcBef><a:spcPts val="${Math.round((p.before || 0) * 100)}"/></a:spcBef>${bullet}</a:pPr>${runs(p.text).map(r => runXml(p, r)).join('')}</a:p>`;
  }
  const body = (paras, pr) => `<p:txBody><a:bodyPr wrap="square" ${pr || 'lIns="91440" tIns="45720" rIns="91440" bIns="45720"'}><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras.length ? paras.map(paraXml).join('') : '<a:p/>'}</p:txBody>`;
  const sp = (id, name, s, look, text, nv) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${x(name)}"/><p:cNvSpPr${nv || ''}/><p:nvPr/></p:nvSpPr><p:spPr>${xfrm(s)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${look}</p:spPr>${text}</p:sp>`;
  const bar = (id, s, c) => sp(id, 'Accent ' + id, s, fill(c) + '<a:ln><a:noFill/></a:ln>', body([]));

  function tableXml(id, t) {
    const line = tag => `<a:${tag} w="6350">${mix('accent1', 20)}</a:${tag}>`;
    const none = tag => `<a:${tag} w="0"><a:noFill/></a:${tag}>`;
    const cell = (text, head, odd) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${paraXml({ text, size: t.size, color: head ? 'lt1' : 'dk1', bold: head })}</a:txBody>` +
      `<a:tcPr marL="91440" marR="91440" marT="45720" marB="45720">${none('lnL')}${none('lnR')}${line('lnT')}${line('lnB')}${head ? fill('accent1') : odd ? mix('accent1', 5) : fill('lt1')}</a:tcPr></a:tc>`;
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
      `${xfrm(t, 'p:xfrm')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>` +
      t.widths.map(w => `<a:gridCol w="${emu(w)}"/>`).join('') + '</a:tblGrid>' +
      t.rows.map((r, k) => `<a:tr h="${emu(t.heights[k])}">${r.map(c => cell(c, k === 0, k % 2 === 0)).join('')}</a:tr>`).join('') +
      '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
  }

  // ---- Logo ------------------------------------------------------------------------------------
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // A clear 1x1 PNG, the fallback an SVG picture needs for viewers that cannot draw SVG.
  const CLEAR_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
  const utf8 = s => new TextEncoder().encode(s);

  function imageSize(bytes, type) {
    const be = (o, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + bytes[o + k]; return v; };
    if (type === 'png' && bytes.length > 24) return [be(16, 4), be(20, 4)];
    if (type === 'gif' && bytes.length > 10) return [bytes[6] + bytes[7] * 256, bytes[8] + bytes[9] * 256];
    if (type === 'jpeg') {
      for (let o = 2; o + 9 < bytes.length && bytes[o] === 0xFF; o += 2 + be(o + 2, 2)) {
        if (bytes[o + 1] >= 0xC0 && bytes[o + 1] <= 0xC3) return [be(o + 7, 2), be(o + 5, 2)];
      }
    }
    return null;
  }

  // The template logo as media parts, or null. Returns { parts, svg, ratio }.
  function logoMedia(tpl, warnings) {
    const l = tpl.logo;
    if (!l) return null;
    let svg = l.svg, raster = null, type = '';
    if (!svg && l.src) {
      const m = l.src.match(/^data:image\/(png|jpe?g|gif|svg\+xml)(;base64)?,(.*)$/i);
      if (!m) { warnings.push('The template logo format is not supported in PowerPoint and was left out'); return null; }
      const data = m[2] ? b64(m[3]) : utf8(decodeURIComponent(m[3]));
      if (/svg/i.test(m[1])) svg = new TextDecoder().decode(data);
      else { raster = data; type = m[1].toLowerCase().replace('jpg', 'jpeg'); }
    }
    if (raster) {
      const size = imageSize(raster, type);
      return { parts: { ['ppt/media/logo.' + type]: raster }, raster: 'logo.' + type, svg: false, ratio: size ? size[0] / size[1] : 4 };
    }
    svg = svg.replace(/currentColor/g, l.color || '#ffffff');
    if (!/\sxmlns=/.test(svg)) svg = svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    const box = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    const ratio = box ? +box[1] / +box[2] : 4;
    const open = svg.match(/^<svg[^>]*>/i)[0];
    if (!/\swidth\s*=/.test(open)) svg = svg.replace(/^<svg/i, `<svg width="${Math.round(100 * ratio)}" height="100"`);
    return { parts: { 'ppt/media/logo.png': b64(CLEAR_PNG), 'ppt/media/logo.svg': utf8(svg) }, raster: 'logo.png', svg: true, ratio };
  }

  function picXml(id, s, logo) {
    const ext = logo.svg ? '<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="rId3"/></a:ext></a:extLst>' : '';
    return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Logo" descr="Logo"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
      `<p:blipFill><a:blip r:embed="rId2">${ext}</a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(s)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
  }

  // ---- Slides, layouts, master, theme ----------------------------------------------------------
  const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
  const ph = (id, name, type, idx, s, text) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr>` +
    `<p:spPr>${s ? xfrm(s) : ''}</p:spPr>${text}</p:sp>`;

  // where the title placeholders sit, shared by the layouts and the slides
  const POS = {
    title: { x: 36, y: 16, w: 710, h: 56 },
    cover: { x: 56, y: 170, w: 848, h: 150 },
    sub: { x: 56, y: 340, w: 848, h: 90 },
  };

  const slideXml = (shapes, bg) => HEAD + `<p:sld ${NS}><p:cSld>${bg ? `<p:bg><p:bgPr>${fill(bg)}<a:effectLst/></p:bgPr></p:bg>` : ''}<p:spTree>${GROUP}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

  function coverXml(report, logo) {
    const m = report.meta;
    let id = 2, out = '';
    out += bar(id++, { x: 0, y: H - 14, w: W, h: 14 }, 'accent2');
    if (logo) out += picXml(id++, { x: 56, y: 48, w: Math.min(260, 40 * logo.ratio), h: Math.min(260, 40 * logo.ratio) / logo.ratio }, logo);
    if (m.kicker) out += sp(id++, 'Kicker', { x: 56, y: 140, w: 848, h: 30 }, '<a:noFill/>', body([{ text: plain(m.kicker).toUpperCase(), size: 14, color: 'accent2', bold: true }]), ' txBox="1"');
    out += ph(id++, 'Title', 'ctrTitle', 0, POS.cover, body([{ text: report.title, size: report.title.length > 40 ? 36 : 44, color: 'lt1', bold: true }]));
    const sub = m.subtitle || m.tagline;
    if (sub) out += ph(id++, 'Subtitle', 'subTitle', 1, POS.sub, body([{ text: sub, size: 18, color: 'lt1' }]));
    return slideXml(out, 'accent1');
  }

  function contentXml(slide, footer, logo) {
    let id = 2, out = '';
    out += bar(id++, { x: 0, y: 0, w: W, h: 86 }, 'accent1');
    out += bar(id++, { x: 0, y: 86, w: W, h: 5 }, 'accent2');
    const size = slide.title.length > 44 ? 22 : 28;
    out += ph(id++, 'Title', 'title', 0, POS.title, body([{ text: slide.title, size, color: 'lt1', bold: true }]));
    if (logo) { const h = Math.min(28, 160 / logo.ratio); out += picXml(id++, { x: W - 36 - h * logo.ratio, y: 43 - h / 2, w: h * logo.ratio, h }, logo); }
    for (const s of slide.shapes) {
      if (s.type === 'table') out += tableXml(id++, s);
      else if (s.type === 'card') {
        out += sp(id++, 'Card ' + id, s, mix('accent1', 4) + `<a:ln w="9525">${mix('accent1', 18)}</a:ln>`, body(s.paras, 'lIns="152400" tIns="152400" rIns="152400" bIns="91440"'));
        out += bar(id++, { x: s.x, y: s.y, w: s.w, h: 4 }, 'accent1');
      } else out += sp(id++, 'Text ' + id, s, '<a:noFill/>', body(s.paras), ' txBox="1"');
    }
    if (footer) out += sp(id++, 'Footer', { x: 36, y: H - 30, w: W - 72, h: 22 }, '<a:noFill/>', body([{ text: footer, size: 10, color: 'muted' }]), ' txBox="1"');
    return slideXml(out);
  }

  function themeXml(tpl) {
    const c = tpl.colors;
    const hex = v => { v = v.slice(1); return (v.length === 3 ? v.replace(/./g, '$&$&') : v).toUpperCase(); };
    const font = x((tpl.font.split(',')[0] || 'Segoe UI').replace(/["']/g, '').trim() || 'Segoe UI');
    const clr = { dk1: c.ink, lt1: '#ffffff', dk2: c.primary, lt2: '#f4f6f9', accent1: c.primary, accent2: c.accent, accent3: c.success, accent4: c.info, accent5: c.danger, accent6: c.sage, hlink: c.info, folHlink: c.primary2 };
    const fontSet = `<a:latin typeface="${font}"/><a:ea typeface=""/><a:cs typeface=""/>`;
    const three = v => v + v + v;
    const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    return HEAD + `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${x(tpl.name)}"><a:themeElements><a:clrScheme name="${x(tpl.name)}">` +
      Object.entries(clr).map(([k, v]) => `<a:${k}><a:srgbClr val="${hex(v)}"/></a:${k}>`).join('') +
      `</a:clrScheme><a:fontScheme name="${x(tpl.name)}"><a:majorFont>${fontSet}</a:majorFont><a:minorFont>${fontSet}</a:minorFont></a:fontScheme>` +
      `<a:fmtScheme name="Flat"><a:fillStyleLst>${three(solid)}</a:fillStyleLst><a:lnStyleLst>${three(`<a:ln w="9525">${solid}</a:ln>`)}</a:lnStyleLst>` +
      `<a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three(solid)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  }

  function masterXml() {
    const style = (size, c) => `<a:lvl1pPr algn="l"><a:defRPr sz="${size}"><a:solidFill><a:schemeClr val="${c}"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr>`;
    return HEAD + `<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr>${fill('lt1')}<a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUP}` +
      ph(2, 'Title', 'title', 0, POS.title, body([{ text: 'Title', size: 28, color: 'accent1' }])) +
      ph(3, 'Body', 'body', 1, AREA, body([{ text: 'Text', size: 16 }])) +
      `</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>` +
      `<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/></p:sldLayoutIdLst>` +
      `<p:txStyles><p:titleStyle>${style(2800, 'dk1')}</p:titleStyle><p:bodyStyle>${style(1600, 'dk1')}</p:bodyStyle><p:otherStyle>${style(1800, 'dk1')}</p:otherStyle></p:txStyles></p:sldMaster>`;
  }

  // Layouts carry the same header band as the slides, so a slide added in PowerPoint matches.
  function layoutXml(kind) {
    const cover = kind === 'title';
    const shapes = cover
      ? bar(2, { x: 0, y: H - 14, w: W, h: 14 }, 'accent2') + ph(3, 'Title', 'ctrTitle', 0, POS.cover, body([{ text: 'Title', size: 44, color: 'lt1', bold: true }])) + ph(4, 'Subtitle', 'subTitle', 1, POS.sub, body([{ text: 'Subtitle', size: 18, color: 'lt1' }]))
      : bar(2, { x: 0, y: 0, w: W, h: 86 }, 'accent1') + bar(3, { x: 0, y: 86, w: W, h: 5 }, 'accent2') + ph(4, 'Title', 'title', 0, POS.title, body([{ text: 'Title', size: 28, color: 'lt1', bold: true }]));
    return HEAD + `<p:sldLayout ${NS} type="${cover ? 'title' : 'titleOnly'}" preserve="1"><p:cSld name="${cover ? 'Title Slide' : 'Title Only'}">${cover ? `<p:bg><p:bgPr>${fill('accent1')}<a:effectLst/></p:bgPr></p:bg>` : ''}<p:spTree>${GROUP}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
  }

  // ---- Zip -------------------------------------------------------------------------------------
  // Entries are stored, not compressed: decks of text are small and this stays synchronous everywhere.
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    const header = (size, fields) => {
      const u = new Uint8Array(size), v = new DataView(u.buffer);
      fields.forEach(([at, n, val]) => (n === 2 ? v.setUint16(at, val, true) : v.setUint32(at, val, true)));
      return u;
    };
    for (const [name, content] of Object.entries(files)) {
      const data = typeof content === 'string' ? utf8(content) : content, nm = utf8(name), crc = crc32(data);
      parts.push(header(30, [[0, 4, 0x04034b50], [4, 2, 20], [12, 2, 0x21], [14, 4, crc], [18, 4, data.length], [22, 4, data.length], [26, 2, nm.length]]), nm, data);
      central.push(header(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [14, 2, 0x21], [16, 4, crc], [20, 4, data.length], [24, 4, data.length], [28, 2, nm.length], [42, 4, offset]]), nm);
      offset += 30 + nm.length + data.length;
    }
    const size = central.reduce((a, p) => a + p.length, 0), count = central.length / 2;
    const all = parts.concat(central, header(22, [[0, 4, 0x06054b50], [8, 2, count], [10, 2, count], [12, 4, size], [16, 4, offset]]));
    const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
    let at = 0;
    for (const p of all) { out.set(p, at); at += p.length; }
    return out;
  }

  // ---- The deck --------------------------------------------------------------------------------
  // opts: template (a ReportKit template), pick (see select), titleSlide (default true)
  function buildPptx(md, opts) {
    opts = opts || {};
    const tpl = kit.normalizeTemplate(opts.template || kit.DEFAULT_TEMPLATE);
    const report = parseReport(md);
    const chosen = select(report.items, opts.pick);
    if (!chosen.length) throw new Error('Nothing was selected to export');
    const warnings = [];
    // blocks are shared between a panel and the section around it, so parse warnings are reported once
    report.warnings.forEach(w => { if (!warnings.includes(w)) warnings.push(w); });
    const logo = logoMedia(tpl, warnings);
    const footer = plain(report.meta.footer || '');
    const titleSlide = opts.titleSlide !== false;

    const slides = [];
    if (titleSlide) slides.push({ layout: 1, title: report.title, xml: coverXml(report, logo) });
    for (const item of chosen) for (const s of itemSlides(item, warnings)) slides.push({ layout: 2, title: s.title, xml: contentXml(s, footer, logo) });

    const files = {};
    const types = [
      ['/ppt/presentation.xml', 'presentationml.presentation.main+xml'],
      ['/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster+xml'],
      ['/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout+xml'],
      ['/ppt/slideLayouts/slideLayout2.xml', 'presentationml.slideLayout+xml'],
      ['/ppt/theme/theme1.xml', 'theme+xml'],
      ['/docProps/app.xml', 'extended-properties+xml'],
    ].concat(slides.map((s, i) => [`/ppt/slides/slide${i + 1}.xml`, 'presentationml.slide+xml']));
    files['[Content_Types].xml'] = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      [['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml'], ['png', 'image/png'], ['jpeg', 'image/jpeg'], ['gif', 'image/gif'], ['svg', 'image/svg+xml']]
        .map(([e, t]) => `<Default Extension="${e}" ContentType="${t}"/>`).join('') +
      types.map(([p, t]) => `<Override PartName="${p}" ContentType="${CT}${t}"/>`).join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    files['_rels/.rels'] = rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]);
    files['docProps/app.xml'] = HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>ReportKit</Application></Properties>';
    files['docProps/core.xml'] = HEAD + `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(report.title)}</dc:title></cp:coreProperties>`;
    files['ppt/presentation.xml'] = HEAD + `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
      `<p:sldIdLst>${slides.map((s, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst>` +
      `<p:sldSz cx="${emu(W)}" cy="${emu(H)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
    files['ppt/_rels/presentation.xml.rels'] = rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml']]
      .concat(slides.map((s, i) => [`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`])));
    files['ppt/theme/theme1.xml'] = themeXml(tpl);
    files['ppt/slideMasters/slideMaster1.xml'] = masterXml();
    files['ppt/slideMasters/_rels/slideMaster1.xml.rels'] = rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'slideLayout', '../slideLayouts/slideLayout2.xml'], ['rId3', 'theme', '../theme/theme1.xml']]);
    ['title', 'content'].forEach((kind, i) => {
      files[`ppt/slideLayouts/slideLayout${i + 1}.xml`] = layoutXml(kind);
      files[`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`] = rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]);
    });
    slides.forEach((s, i) => {
      files[`ppt/slides/slide${i + 1}.xml`] = s.xml;
      const list = [['rId1', 'slideLayout', `../slideLayouts/slideLayout${s.layout}.xml`]];
      if (logo) { list.push(['rId2', 'image', '../media/' + logo.raster]); if (logo.svg) list.push(['rId3', 'image', '../media/logo.svg']); }
      files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = rels(list);
    });
    if (logo) Object.assign(files, logo.parts);
    return { bytes: zip(files), slides: slides.map(s => s.title), title: report.title, warnings };
  }

  return { buildPptx, listItems, select };
});
