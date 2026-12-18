// The PowerPoint dialog: pick which panels and sections become slides, then download the deck.
(function () {
  const ov = $('pptOv'), box = $('pptItems'), msg = $('pptMsg');
  const boxes = () => Array.from(box.querySelectorAll('input[data-id]'));
  const sync = () => {
    box.querySelectorAll('fieldset').forEach(set => {
      const all = set.querySelector('input[data-all]'), own = Array.from(set.querySelectorAll('input[data-id]'));
      all.checked = own.every(c => c.checked);
      all.indeterminate = !all.checked && own.some(c => c.checked);
    });
    $('pptGo').disabled = !boxes().some(c => c.checked);
  };
  function row(label, checked, attr, value, cls) {
    const l = document.createElement('label'); l.className = 'chk' + (cls ? ' ' + cls : '');
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = checked; c.setAttribute(attr, value);
    l.append(c, document.createTextNode(' ' + label));
    return l;
  }
  function open() {
    const items = ReportKitPptx.listItems(src.value);
    const chosen = ReportKitPptx.select(items, '').map(i => i.id);
    box.textContent = ''; msg.textContent = '';
    for (const [kind, name] of [['panel', 'Panels'], ['section', 'Sections']]) {
      const group = items.filter(i => i.kind === kind);
      if (!group.length) continue;
      const set = document.createElement('fieldset'), legend = document.createElement('legend');
      legend.textContent = name;
      set.append(legend, row('All ' + name.toLowerCase(), false, 'data-all', kind, 'all'));
      group.forEach(i => set.append(row(i.title, chosen.includes(i.id), 'data-id', i.id)));
      box.append(set);
    }
    sync();
    ov.hidden = false;
    $('pptClose').focus();
  }
  box.addEventListener('change', e => {
    if (e.target.hasAttribute('data-all')) e.target.closest('fieldset').querySelectorAll('input[data-id]').forEach(c => { c.checked = e.target.checked; });
    sync();
  });
  const close = () => { ov.hidden = true; };
  $('pptx').onclick = open;
  $('pptClose').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  $('pptGo').onclick = () => {
    try {
      const pick = boxes().filter(c => c.checked).map(c => +c.getAttribute('data-id'));
      const deck = ReportKitPptx.buildPptx(src.value, { template: activeTpl(), pick, titleSlide: $('pptCover').checked });
      download(slug() + '.pptx', deck.bytes, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
      msg.textContent = 'Saved ' + deck.slides.length + ' slides.' + (deck.warnings.length ? ' Note: ' + deck.warnings.join('; ') + '.' : '');
    } catch (e) { msg.textContent = e.message; }
  };
})();
