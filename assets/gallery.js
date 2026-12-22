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
