(() => {
  'use strict';

  const ru = document.documentElement.lang === 'ru';
  const one = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const fits = (count, index) => index >= 1 && index <= count;

  // A candidate index is tested against both controllers at once.
  function showChannel() {
    const index = Number(one('[name=channel]:checked').value);
    const messages = [];
    for (const unit of all('[data-unit]')) {
      const count = unit.querySelectorAll('[data-jack]').length;
      const ok = fits(count, index);
      unit.classList.toggle('pass', ok);
      unit.classList.toggle('fail', !ok);
      unit.querySelector('.formula').textContent = `1 ≤ ${index} ≤ ${count}`;
      unit.querySelector('.symbol').setAttribute('d', ok ? 'M-7 0l5 5 10-11' : 'M-6 -6l12 12M-6 6l12-12');
      for (const jack of unit.querySelectorAll('[data-jack]')) {
        jack.classList.toggle('lit', Number(jack.dataset.jack) === index);
      }
      messages.push(ru
        ? `Устройство ${unit.dataset.unit}. Канал ${index} ${ok ? 'доступен' : 'отсутствует'}.`
        : `Device ${unit.dataset.unit}. Channel ${index} ${ok ? 'exists' : 'is missing'}.`);
    }
    one('#reading').textContent = messages.join(' ');
  }

  // This trace uses the six sample rows in the HTML.
  const modeText = {
    all: '(select ?device ?index)',
    valid: '(valid? (ChannelIndex ?count) ?index)',
    violations: '(not (valid? (ChannelIndex ?count) ?index))'
  };

  function showRows() {
    const mode = one('[name=mode]:checked').value;
    const pairs = [];
    for (const row of all('.trace-table tbody tr')) {
      const {device, index} = row.dataset;
      const count = Number(one(`[name=unit${device}]`).value);
      const ok = fits(count, Number(index));
      row.cells[1].textContent = count;
      row.cells[3].textContent = `1 ≤ ${index} ≤ ${count}`;
      row.cells[4].textContent = ok ? '✓ true' : '× false';
      row.cells[4].className = ok ? 'pass' : 'fail';
      row.hidden = mode !== 'all' && ok !== (mode === 'valid');
      if (!row.hidden) pairs.push(`(${device} ${index})`);
    }
    one('.mode-code').textContent = modeText[mode];
    one('.pairs').textContent = `(${pairs.join(' ')})`;
  }

  one('.channel-chooser').addEventListener('change', showChannel);
  one('.lab-controls').addEventListener('change', showRows);
  one('.reset').addEventListener('click', () => {
    one('[name=unit1]').value = '2';
    one('[name=unit2]').value = '1';
    one('[name=mode][value=all]').checked = true;
    showRows();
  });
  showChannel();
  showRows();
  for (const el of all('.channel-chooser, .lab-controls, .interactive-hint')) el.hidden = false;

  for (const box of all('.codebox')) {
    const button = box.querySelector('.copy');
    const toggle = box.querySelector('.whole');
    const fragment = box.querySelector('pre');
    const full = box.querySelector('pre.full');
    const original = button.textContent;
    let timer;
    if (toggle && full) {
      toggle.hidden = false;
      toggle.addEventListener('click', () => {
        full.hidden = !full.hidden;
        fragment.hidden = !full.hidden;
        toggle.setAttribute('aria-pressed', String(!full.hidden));
        toggle.textContent = full.hidden
          ? (ru ? 'Целиком' : 'Full program')
          : (ru ? 'Фрагмент' : 'Excerpt');
        button.textContent = original;
      });
    }
    button.hidden = false;
    button.addEventListener('click', async () => {
      const source = box.querySelector('pre:not([hidden]) code');
      try {
        await navigator.clipboard.writeText(source.textContent);
        button.textContent = ru ? 'Скопировано' : 'Copied';
      } catch {
        window.getSelection().selectAllChildren(source);
        button.textContent = ru ? 'Код выделен' : 'Code selected';
      }
      clearTimeout(timer);
      timer = setTimeout(() => { button.textContent = original; }, 1800);
    });
  }

  const menu = one('.glue-site-sections');
  const language = one('.glue-site-language');
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
  const sections = all('article > section');
  const links = all('.toc a');
  let active;
  function showSection() {
    const threshold = Math.max(180, window.innerHeight * .4);
    const current = sections.filter(section => section.getBoundingClientRect().top <= threshold).pop();
    // Keep an explicitly selected chapter while it is still in view.
    const chapter = sections.find(section => '#' + section.id === location.hash);
    const rect = chapter?.getBoundingClientRect();
    const target = rect && rect.top < window.innerHeight && rect.bottom > threshold ? chapter : current;
    const hash = target ? '#' + target.id : '';
    if (language.hash !== hash) language.hash = hash;
    if (current === active) return;
    active = current;
    for (const link of links) {
      if (current && link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  showSection();
  window.addEventListener('scroll', showSection, {passive: true});
  window.addEventListener('resize', showSection);
  window.addEventListener('hashchange', showSection);
})();
