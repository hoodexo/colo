/* صفحة المجموعة — تعرض رسومات مجموعة واحدة فقط */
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

  const params = new URLSearchParams(location.search);
  const gid = params.get('g') || '';

  const state = { group: null, items: [], query: '', sort: 'default', loading: true, error: null };

  function baseUrl() {
    return location.origin + location.pathname.replace(/group\.html$/, '');
  }

  async function init() {
    if (!window.ColoringLibrary) {
      state.error = 'وحدة المكتبة لم تُحمّل.';
      state.loading = false; render(); return;
    }
    try {
      const lib = new window.ColoringLibrary({ libraryUrl: CONFIG.libraryUrl || 'library/index.json' });
      await lib.load();
      const g = lib.getGroup(gid);
      if (!g) {
        state.error = 'هذه المجموعة غير موجودة أو تمت إزالتها.';
      } else {
        state.group = g;
        state.items = lib.getItemsByGroup(gid).map(it => ({
          id: it.id, title: it.title || it.id, file: it.file,
          thumb: it.thumb || it.file, group: it.group
        }));
        updateMeta(g);
      }
    } catch (e) {
      state.error = e.message || String(e);
    }
    state.loading = false;
    render();
    bindOnce();
  }

  function updateMeta(g) {
    const base = baseUrl();
    const name = g.name || 'المجموعة';
    const desc = 'مجموعة ' + name + ': ' + state.items.length +
      ' رسمة تلوين SVG جاهزة للتلوين أونلاين مجاناً. اختر رسمة وابدأ التلوين في متصفحك ثم نزّلها بصيغة PNG.';

    document.title = name + ' | استوديو التلوين الاحترافي';

    const setMeta = (sel, attr, val) => {
      const el = document.querySelector(sel);
      if (el) el.setAttribute(attr, val);
    };
    setMeta('meta[name="description"]', 'content', desc);
    setMeta('meta[property="og:title"]', 'content', document.title);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[name="twitter:title"]', 'content', document.title);
    setMeta('meta[name="twitter:description"]', 'content', desc);
    setMeta('link[rel="canonical"]', 'href', base + 'group.html?g=' + encodeURIComponent(g.id));

    try {
      const crumb = document.getElementById('crumbs');
      if (crumb) {
        crumb.innerHTML = '<a href="./">الرئيسية</a><span aria-hidden="true">/</span><span>' +
          esc(name) + '</span>';
      }
      const ld = document.getElementById('crumb-jsonld');
      if (ld) {
        ld.textContent = JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: base },
            { '@type': 'ListItem', position: 2, name: name, item: base + 'group.html?g=' + encodeURIComponent(g.id) }
          ]
        });
      }
    } catch (_) {}

    try {
      let s = document.getElementById('group-jsonld');
      if (!s) {
        s = document.createElement('script');
        s.type = 'application/ld+json';
        s.id = 'group-jsonld';
        document.head.appendChild(s);
      }
      const listUrl = base + 'group.html?g=' + encodeURIComponent(g.id);
      s.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: name + ' — رسومات تلوين',
        description: desc,
        url: listUrl,
        inLanguage: 'ar',
        isPartOf: { '@type': 'WebSite', name: 'استوديو التلوين الاحترافي', url: base },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: state.items.length,
          itemListElement: state.items.slice(0, 100).map((it, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: it.title,
            url: base + STUDIO + '?file=' + encodeURI(it.file) + '&g=' + encodeURIComponent(g.id)
          }))
        }
      });
    } catch (_) {}
  }

  function drawingCard(it, g) {
    const studioUrl = STUDIO +
      '?file=' + encodeURI(it.file) +
      '&title=' + encodeURIComponent(it.title) +
      '&g=' + encodeURIComponent(g.id);
    return '<article class="drawing-card">' +
      '<div class="drawing-thumb"><img loading="lazy" decoding="async" alt="' +
        esc(it.title) + ' — رسمة تلوين" src="' + esc(it.thumb) + '"></div>' +
      '<div class="drawing-body">' +
        '<div class="drawing-title">' + esc(it.title) + '</div>' +
        '<a class="btn" href="' + studioUrl + '">🎨 ابدأ التلوين</a>' +
      '</div></article>';
  }

  function render() {
    const head = $('#group-head');
    const grid = $('#group-grid');
    const toolbar = $('#group-toolbar');
    if (!head || !grid) return;

    if (state.loading) {
      head.innerHTML = '';
      grid.innerHTML = '<div class="empty">⏳ جاري تحميل المجموعة...</div>';
      if (toolbar) toolbar.style.display = 'none';
      return;
    }
    if (state.error) {
      head.innerHTML = '';
      if (toolbar) toolbar.style.display = 'none';
      grid.innerHTML = '<div class="empty">⚠️ ' + esc(state.error) +
        '<br><a href="./">← العودة إلى المجموعات</a></div>';
      return;
    }

    const g = state.group;
    const c = g.color || '#2563eb';
    const styleVars = '--c:' + esc(c) + ';--c-soft:' + rgba(c, 0.14) + ';--c-border:' + rgba(c, 0.3);

    head.innerHTML =
      '<div class="page-head" style="' + styleVars + '">' +
        '<div class="icon" aria-hidden="true">' + esc(g.icon || '🎨') + '</div>' +
        '<div>' +
          '<h1>' + esc(g.name) + '</h1>' +
          '<div class="sub">' + state.items.length + ' رسمة تلوين جاهزة</div>' +
        '</div>' +
      '</div>' +
      '<p style="color:var(--ui-muted);font-size:13.5px;margin:6px 0 14px;max-width:760px">' +
        'اختر أي رسمة من مجموعة ' + esc(g.name) +
        ' واضغط «ابدأ التلوين» لتفتحها في الاستوديو. يمكنك التعبئة الذكية، والرسم بالفرشاة الذكية داخل الحدود، ثم تنزيل النتيجة بصيغة PNG.' +
      '</p>';

    if (toolbar) toolbar.style.display = '';

    let list = state.items.slice();
    if (state.query) {
      const q = state.query.toLowerCase();
      list = list.filter(it => it.title.toLowerCase().includes(q));
    }
    if (state.sort === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'ar'));
    }

    if (!list.length) {
      grid.innerHTML = '<div class="empty">' +
        (state.items.length ? 'لا توجد رسومات مطابقة لبحثك.' : 'هذه المجموعة فارغة حالياً.') +
        '</div>';
      return;
    }

    let html = '';
    list.forEach(it => { html += drawingCard(it, g); });
    grid.innerHTML = html;
  }

  let bound = false;
  function bindOnce() {
    if (bound) return; bound = true;
    const si = $('#g-search');
    if (si) si.addEventListener('input', () => { state.query = si.value.trim(); render(); });
    const so = $('#g-sort');
    if (so) so.addEventListener('change', () => { state.sort = so.value; render(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
