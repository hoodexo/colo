/* منطق المعرض — يقرأ index.json ويعرض البطاقات */
(function () {
  'use strict';

  const CONFIG = window.COLORING_CONFIG || {};
  const STUDIO_URL = CONFIG.studioUrl || 'studio.html';

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };

  const esc = (s) => String(s || '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    library: null,
    groups: [],
    drawings: [],
    activeGroup: 'all',
    query: '',
    sort: 'default',
    loading: false,
    error: null
  };

  async function loadLibrary() {
    state.loading = true; state.error = null;
    render();
    try {
      const lib = new window.ColoringLibrary({ libraryUrl: CONFIG.libraryUrl || 'library/index.json' });
      await lib.load();
      state.library = lib;
      state.groups = lib.getGroups();
      state.drawings = lib.getAllItems().map(it => ({
        id: it.id,
        title: it.title || it.id,
        file: it.file,
        thumb: it.thumb || it.file,
        group: it.group
      }));
    } catch (e) {
      state.error = e.message;
    }
    state.loading = false;
    render();
  }

  function render() {
    const root = $('#pg-gallery');
    if (!root) return;

    /* Chips */
    const chips = $('#pg-chips');
    chips.innerHTML = '';
    const counts = {};
    state.drawings.forEach(d => { counts[d.group.id] = (counts[d.group.id] || 0) + 1; });
    const allChip = el('button', 'pg-chip' + (state.activeGroup === 'all' ? ' active' : ''),
      `📚 الكل <span class="pg-count">${state.drawings.length}</span>`);
    allChip.onclick = () => { state.activeGroup = 'all'; render(); };
    chips.appendChild(allChip);
    state.groups.forEach(g => {
      const c = el('button', 'pg-chip' + (state.activeGroup === g.id ? ' active' : ''),
        `${g.icon || '🎨'} ${esc(g.name)} <span class="pg-count">${counts[g.id] || 0}</span>`);
      c.onclick = () => { state.activeGroup = g.id; render(); };
      chips.appendChild(c);
    });

    /* Filter */
    let list = state.drawings.slice();
    if (state.activeGroup !== 'all') list = list.filter(d => d.group.id === state.activeGroup);
    if (state.query) {
      const q = state.query.toLowerCase();
      list = list.filter(d => d.title.toLowerCase().includes(q));
    }
    if (state.sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
    else if (state.sort === 'group') list.sort((a, b) => a.group.name.localeCompare(b.group.name, 'ar'));

    /* Grid */
    const grid = $('#pg-grid');
    grid.innerHTML = '';
    if (state.loading) {
      grid.appendChild(el('div', 'pg-info', '⏳ جاري تحميل المكتبة...'));
    } else if (state.error) {
      grid.appendChild(el('div', 'pg-info pg-err', '⚠️ ' + esc(state.error)));
    } else if (!list.length) {
      grid.appendChild(el('div', 'pg-info',
        'لا توجد رسومات. أضف ملفات SVG إلى <code>drawings/</code> وسجّلها في <code>library/index.json</code>.'));
    } else {
      list.forEach(d => grid.appendChild(renderCard(d)));
    }

    $('#pg-stat').textContent = state.drawings.length + ' رسمة في ' +
      state.groups.length + ' مجموعة';
  }

  function renderCard(d) {
    const card = el('div', 'pg-card');
    card.innerHTML = `
      <div class="pg-thumb">
        <img loading="lazy" alt="${esc(d.title)}" src="${esc(d.thumb)}"
             onerror="this.style.opacity=.15;this.alt='⚠️'">
      </div>
      <div class="pg-body">
        <div class="pg-title">${esc(d.title)}</div>
        <div class="pg-meta">
          <span class="pg-badge" style="background:${esc(d.group.color)}">
            ${esc(d.group.icon)} ${esc(d.group.name)}
          </span>
        </div>
        <button class="pg-start">🎨 ابدأ التلوين</button>
      </div>`;
    card.querySelector('.pg-start').onclick = () => openStudio(d);
    return card;
  }

  function openStudio(d) {
    const url = STUDIO_URL +
      '?file=' + encodeURIComponent(d.file) +
      '&title=' + encodeURIComponent(d.title);
    location.href = url;
  }

  function bind() {
    const q = $('#pg-search');
    if (q) q.oninput = () => { state.query = q.value.trim(); render(); };
    const s = $('#pg-sort');
    if (s) s.onchange = () => { state.sort = s.value; render(); };
    const r = $('#pg-refresh');
    if (r) r.onclick = loadLibrary;
  }

  function init() {
    bind();
    loadLibrary();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
