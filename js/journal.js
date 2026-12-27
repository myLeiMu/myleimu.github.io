(() => {
  const config = window.BLOG_CONFIG?.effects?.journal;
  if (!config?.enabled) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine) and (hover: hover)');

  function setupArchive(archive, on) {
    const print = archive.querySelector('.archive-print');
    const sheet = print.querySelector('.archive-sheet');
    const description = print.querySelector('.archive-description');
    let rows = [...archive.querySelectorAll('.article-sort-item:not(.year)')];
    if (!rows.length) return;
    let last = -1;
    function select(row, i) {
      if (i < 0 || i === last) return;
      const direction = i > last ? 1 : -1;
      rows[last]?.classList.remove('is-preview');
      row.classList.add('is-preview');
      const cover = row.querySelector('.article-sort-item-img')?.firstElementChild?.cloneNode(true);
      const title = row.querySelector('.article-sort-item-title').textContent;
      sheet.replaceChildren(cover || title);
      if (cover?.tagName === 'IMG') {
        cover.alt = '';
        cover.onerror = () => sheet.replaceChildren(title);
        if (cover.complete && !cover.naturalWidth) sheet.replaceChildren(title);
      }
      description.textContent = row.dataset.summary || title;
      if (folio) {
        const href = row.querySelector('.article-sort-item-title').href;
        press.href = description.href = href;
        press.setAttribute('aria-label', '阅读 ' + title);
        const pad = n => String(n).padStart(2, '0');
        folio.textContent = pad(i + 1) + ' / ' + pad(rows.length) + '　' + row.dataset.category;
        buttons.forEach(button => { button.hidden = rows.length < 2; });
      }
      if (last !== -1 && !reduced.matches && sheet.offsetWidth && sheet.animate) {
        sheet.animate([{clipPath: direction > 0 ? 'inset(0 0 100% 0)' : 'inset(100% 0 0 0)'}, {clipPath:'inset(0)'}],
          {duration:360, easing:'cubic-bezier(.2,.8,.25,1)'});
        print.querySelectorAll('.archive-type > span').forEach((span, n) => {
          span.animate([{translate:'0'}, {translate:(n%2 ? -10 : 10)*direction + '%'}, {translate:'0'}],
            {duration:460, delay:n*16, easing:'ease-out'});
        });
      }
      last = i;
    }
    const allRows = rows.slice();
    const buttons = archive.querySelectorAll('[data-turn]');
    const filters = archive.querySelectorAll('[data-group]');
    const input = document.querySelector('.archive-find input');
    const years = [...archive.querySelectorAll('.year')];
    const folio = archive.querySelector('.archive-folio');
    const press = archive.querySelector('.archive-type');
    let group = '';
    function updateList(restore = false) {
      const query = input?.value.toLowerCase().trim() || '';
      rows = allRows.filter(row => {
        const text = [row.textContent, row.dataset.summary, row.dataset.category].join(' ').toLowerCase();
        row.hidden = (group && row.dataset.category !== group) || !text.includes(query);
        return !row.hidden;
      });
      years.forEach(year => {
        const count = rows.filter(row => row.dataset.year === year.textContent).length;
        year.hidden = count === 0;
        year.dataset.count = count + ' 篇文章';
      });
      archive.querySelector('.no-archive').hidden = rows.length > 0;
      print.hidden = rows.length === 0;
      last = -1;
      allRows.forEach(row => row.classList.remove('is-preview'));
      const saved = restore === true && history.state?.journalPost;
      const index = saved ? Math.max(0, rows.findIndex(row => row.querySelector('.article-sort-item-title').pathname === saved)) : 0;
      if (rows.length) select(rows[index], index);
    }
    function turn(dir) {
      if (!rows.length) return;
      const i = (last + dir + rows.length) % rows.length;
      select(rows[i], i);
    }
    if (folio) {
      if (input) on(input, 'input', updateList);
      filters.forEach(button => on(button, 'click', () => {
        group = button.dataset.group;
        filters.forEach(el => el.setAttribute('aria-pressed', String(el === button)));
        updateList();
      }));
      buttons.forEach(button => on(button, 'click', () => turn(+button.dataset.turn)));
      on(archive, 'keydown', event => {
        if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        turn(event.key === 'ArrowLeft' ? -1 : 1);
      });
      let origin, dragged = false;
      on(press, 'pointerdown', e => { origin = e.clientX; dragged = false; });
      on(press, 'pointerup', e => {
        if (origin == null || Math.abs(e.clientX - origin) < 40) return;
        dragged = true;
        turn(e.clientX < origin ? 1 : -1);
      });
      on(press, 'click', e => { if (dragged && e.detail) e.preventDefault(); });
    }
    allRows.forEach(row => {
      on(row, 'pointerenter', e => { if (print.offsetWidth && e.pointerType !== 'touch') select(row, rows.indexOf(row)); });
      on(row, 'focusin', () => select(row, rows.indexOf(row)));
      if (folio) on(row, 'click', () => select(row, rows.indexOf(row)));
    });
    if (folio) updateList(true);
    else {
      select(rows[0], 0);
      print.hidden = false;
    }
    archive.classList.add('has-preview');
  }

  let dispose = () => {};
  function init() {
    dispose();
    const controller = new AbortController();
    const cleanup = [() => controller.abort()];
    dispose = () => cleanup.forEach(stop => stop());
    const on = (el, type, fn, options) => el.addEventListener(type, fn, { ...options, signal: controller.signal });
    const archive = document.querySelector('.journal-archive');
    if (archive) setupArchive(archive, on);
    if (config.magnetic) {
      const controls = '.home-carousel-actions button, .card-gallery-controls button, .gallery-filter, .favorites-filter';
      document.querySelectorAll(controls).forEach(button => {
        on(button, 'pointermove', e => {
          if (reduced.matches || !fine.matches || e.pointerType !== 'mouse') return;
          const rect = button.getBoundingClientRect();
          const dx = (e.clientX - rect.left) / rect.width - .5;
          const dy = (e.clientY - rect.top) / rect.height - .5;
          button.style.translate = dx * 7 + 'px ' + dy * 7 + 'px';
        });
        on(button, 'pointerleave', () => button.style.removeProperty('translate'));
      });
    }
    const targets = document.querySelectorAll('.editorial-profile, .editorial-lead > *, .editorial-post, .editorial-moment, .shuoshuo-item, .favorite-card');
    if (config.scroll && targets.length && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        entries.forEach(({target, isIntersecting}) => {
          if (!isIntersecting) return;
          observer.unobserve(target);
          if (reduced.matches || !target.animate) return;
          target.animate([{opacity:.65, translate:'0 16px'}, {opacity:1, translate:'0 0'}],
            {duration:480, easing:'cubic-bezier(.16,.78,.24,1)'});
        });
      });
      targets.forEach(node => observer.observe(node));
      cleanup.push(() => observer.disconnect());
    }
  }
  init();
  document.addEventListener('pjax:send', () => dispose());
  document.addEventListener('pjax:complete', init);
})();
