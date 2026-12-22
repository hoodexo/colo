/* Home gallery — shows collections (groups) + search */
(function () {
  'use strict';

  const CONFIG = window.COLORING_CONFIG || {};
  const STUDIO = CONFIG.studioUrl || 'studio.html';

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const rgba = (hex, a) => (window.CLUtils && window.CLUtils.hexToRgba)
    ? window.CLUtils.hexToRgba(hex, a) : 'rgba(37,99,235,' + a + ')';

  const state = { groups: [], drawings: [], loading: true, error: null, query: '' };
  const params = new URLSearchParams(location.search);
  if (params.get('q')) state.query = params.get('q');

  async function init() {
    const si = $('#search');
    if (si) si.value = state.query;

    if (!window.ColoringLibrary) {
      state.error = 'Library module failed to load.';
      state.loading = false; render(); return;
    }

    try {
      const lib = new window.ColoringLibrary({ libraryUrl: CONFIG.libraryUrl || 'library/index.json' });
      await lib.load();
      state.groups = lib.getGroups();
      state.drawings = lib.getAllItems().map(it => ({
        id: it.id, title: it.title || it.id, file: it.file,
        thumb: it.thumb || it.file, group: it.group
      }));
    } catch (e) {
      state.error = e.message || String(e);
    }
    state.loading = false;
    render();
    bind();
  }

  let bound = false;
  function bind() {
    if (bound) return; bound = true;
    const si = $('#search');
    if (!si) return;
    let t = null;
    si.addEventListener('input', () => {
      state.query = si.value.trim();
      clearTimeout(t);
      t = setTimeout(() => {
        const q = state.query;
        const url = location.pathname + (q ? '?q=' + encodeURIComponent(q) : '');
        try { history.replaceState(null, '', url); } catch (_) {}
        render();
      }, 180);
    });
  }

  function countByGroup() {
    const c = {};
    state.drawings.forEach(d => { c[d.group.id] = (c[d.group.id] || 0) + 1; });
    return c;
  }

  function render() {
    const groupsView = $('#groups-view');
    const resultsView = $('#results-view');
    if (!groupsView || !resultsView) return;

    if (state.loading) {
      groupsView.hidden = false; resultsView.hidden = true;
      groupsView.innerHTML = '<div class="empty">⏳ Loading library...</div>';
      return;
    }
    if (state.error) {
      groupsView.hidden = false; resultsView.hidden = true;
      groupsView.innerHTML = '<div class="empty">⚠️ ' + esc(state.error) + '</div>';
      return;
    }

    const q = state.query.toLowerCase();
    if (!q) {
      groupsView.hidden = false; resultsView.hidden = true;
      renderGroups(groupsView);
    } else {
      groupsView.hidden = true; resultsView.hidden = false;
      renderResults(resultsView, q);
    }

    const stat = $('#stat');
    if (stat) {
      const nGroups = state.groups.length;
      const nDraw = state.drawings.length;
      stat.textContent = nDraw + ' drawing' + (nDraw === 1 ? '' : 's') +
        ' in ' + nGroups + ' collection' + (nGroups === 1 ? '' : 's');
    }
  }

  function renderGroups(root) {
    const counts = countByGroup();
    if (!state.groups.length) {
      root.innerHTML = '<div class="empty">No collections yet. Add some in <code>library/index.json</code>.</div>';
      return;
    }
    let html = '<div class="section-head"><h2>Collections</h2>' +
      '<span class="count">' + state.groups.length + '</span></div>' +
      '<div class="groups-grid">';
    state.groups.forEach(g => {
      const c = g.color || '#2563eb';
      const n = counts[g.id] || 0;
      html += '<a class="group-card" href="group.html?g=' + encodeURIComponent(g.id) + '" ' +
        'style="--c:' + esc(c) + ';--c-soft:' + rgba(c, 0.14) + ';--c-border:' + rgba(c, 0.3) + '">' +
        '<div class="group-icon" aria-hidden="true">' + esc(g.icon || '🎨') + '</div>' +
        '<div class="group-info"><h3>' + esc(g.name) + '</h3><p>' + n + ' drawing' + (n === 1 ? '' : 's') + '</p></div>' +
        '<span class="group-arrow" aria-hidden="true">→</span>' +
        '</a>';
    });
    html += '</div>';
    root.innerHTML = html;
  }

  function drawingCard(d) {
    const studioUrl = STUDIO +
      '?file=' + encodeURI(d.file) +
      '&title=' + encodeURIComponent(d.title) +
      '&g=' + encodeURIComponent(d.group.id);
    return '<article class="drawing-card">' +
      '<div class="drawing-thumb"><img loading="lazy" decoding="async" alt="' +
        esc(d.title) + ' — coloring page" src="' + esc(d.thumb) + '"></div>' +
      '<div class="drawing-body">' +
        '<div class="drawing-title">' + esc(d.title) + '</div>' +
        '<span class="badge" style="background:var(--ui-soft);color:var(--ui-accent);font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;align-self:flex-start">' +
          esc(d.group.icon) + ' ' + esc(d.group.name) + '</span>' +
        '<a class="btn" href="' + studioUrl + '">🎨 Start coloring</a>' +
      '</div></article>';
  }

  function renderResults(root, q) {
    const list = state.drawings.filter(d =>
      d.title.toLowerCase().includes(q) || d.group.name.toLowerCase().includes(q)
    );
    let html = '<div class="section-head"><h2>Search results</h2>' +
      '<span class="count">' + list.length + ' found</span></div>';
    if (!list.length) {
      html += '<div class="empty">No drawings match “' + esc(state.query) +
        '”. Try another keyword or <a href="./">browse collections</a>.</div>';
      root.innerHTML = html; return;
    }
    html += '<div class="drawings-grid">';
    list.forEach(d => { html += drawingCard(d); });
    html += '</div>';
    root.innerHTML = html;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
