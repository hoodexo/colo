/* =====================================================================
   ADS CONFIGURATION — edit this block to change ads site-wide.
   =====================================================================
   Provider options per slot:
     'placeholder' → dashed box (for dev / selling ad space)
     'adsense'     → Google AdSense (needs adsenseSlot)
     'custom'      → raw HTML (scripts are re-executed)
     'image'       → image banner + link (direct ad sales)
     'off'         → hide the slot completely

   Every slot in ADS_CONFIG.slots can override the global provider.
   ===================================================================== */

window.ADS_CONFIG = {
  /* Master switch — set to false to disable every ad on the site */
  enabled: true,

  /* Default provider when a slot doesn't specify one */
  provider: 'placeholder',

  /* Used by every slot that resolves to 'adsense' */
  adsense: {
    client: 'ca-pub-0000000000000000'   // ← your AdSense publisher ID
  },

  /* Slot definitions — keys match [data-ad-slot="..."] in HTML */
  slots: {

    'top-banner': {
      enabled: true,
      provider: 'placeholder',
      label: 'Advertisement',
      placeholderText: 'Top banner — responsive (728×90 / 970×90)',
      minHeight: 90,
      maxWidth: 970,
      adsenseSlot: '1111111111',
      format: 'auto'
    },

    'bottom-banner': {
      enabled: true,
      provider: 'placeholder',
      label: 'Advertisement',
      placeholderText: 'Bottom banner — responsive (728×90 / 970×90)',
      minHeight: 90,
      maxWidth: 970,
      adsenseSlot: '2222222222',
      format: 'auto'
    },

    'group-in-grid': {
      enabled: true,
      provider: 'placeholder',
      label: 'Advertisement',
      placeholderText: 'In-feed ad (336×280)',
      minHeight: 280,
      maxWidth: 336,
      adsenseSlot: '3333333333',
      format: 'rectangle',
      /* insert after every N cards per breakpoint */
      every: { mobile: 4, tablet: 6, desktop: 8 }
    },

    'studio-panel': {
      enabled: true,
      provider: 'placeholder',
      label: 'Advertisement',
      placeholderText: 'Studio sidebar (160×600)',
      minHeight: 280,
      maxWidth: 240,
      adsenseSlot: '4444444444',
      format: 'vertical',
      desktopOnly: true   /* hidden on screens ≤ 860px */
    }

    /* ── Example: image banner (direct ad sale) ─────────────
    'top-banner': {
      enabled: true,
      provider: 'image',
      label: 'Sponsored',
      image: {
        src: 'https://example.com/banner.jpg',
        href: 'https://example.com/offer',
        alt: 'Special offer'
      },
      maxWidth: 728
    }
    */

    /* ── Example: custom HTML (ads from another network) ────
    'bottom-banner': {
      enabled: true,
      provider: 'custom',
      label: 'Advertisement',
      html: '<a href="https://partner.example"><img src="https://partner.example/ad.png" alt=""></a>'
    }
    */
  }
};

/* =====================================================================
   ADS MANAGER — you normally don't need to edit below this line.
   ===================================================================== */
(function () {
  'use strict';

  const CFG = window.ADS_CONFIG || { enabled: false, slots: {} };
  let adsenseLoaded = false;

  function loadAdsenseScript() {
    if (adsenseLoaded) return;
    const c = CFG.adsense && CFG.adsense.client;
    if (!c || c.indexOf('0000') !== -1) {
      console.warn('[ads] AdSense client not set — falling back to placeholder.');
      return;
    }
    adsenseLoaded = true;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
      encodeURIComponent(c);
    s.crossOrigin = 'anonymous';
    document.head.appendChild(s);
  }

  function resolveProvider(slot) {
    if (slot && slot.provider) return slot.provider;
    if (CFG.provider) return CFG.provider;
    if (slot && slot.adsenseSlot) return 'adsense';
    return 'off';
  }

  function execScripts(container) {
    container.querySelectorAll('script').forEach(function (old) {
      const s = document.createElement('script');
      Array.from(old.attributes).forEach(function (a) { s.setAttribute(a.name, a.value); });
      s.text = old.textContent;
      old.parentNode.replaceChild(s, old);
    });
  }

  function renderAdsense(inner, slot, slotId) {
    loadAdsenseScript();
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.style.width = '100%';
    if (slot.maxWidth) ins.style.maxWidth = slot.maxWidth + 'px';
    if (slot.minHeight) ins.style.minHeight = slot.minHeight + 'px';
    ins.setAttribute('data-ad-client', CFG.adsense.client);
    ins.setAttribute('data-ad-slot', slot.adsenseSlot || slotId);
    ins.setAttribute('data-ad-format', slot.format || 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');
    inner.appendChild(ins);
    /* Push on next tick — ensures the <ins> is attached to the DOM first */
    setTimeout(function () {
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); }
      catch (e) { console.warn('[ads] adsbygoogle push failed', e); }
    }, 0);
  }

  function renderImage(inner, slot) {
    const cfg = slot.image || {};
    if (!cfg.src) { inner.style.display = 'none'; return; }
    const a = document.createElement('a');
    a.href = cfg.href || '#';
    a.target = '_blank';
    a.rel = 'noopener sponsored';
    a.style.display = 'block';
    a.style.maxWidth = (slot.maxWidth || 970) + 'px';
    a.style.margin = '0 auto';
    const img = document.createElement('img');
    img.src = cfg.src;
    img.alt = cfg.alt || 'Advertisement';
    img.loading = 'lazy';
    img.style.width = '100%';
    img.style.height = 'auto';
    img.style.borderRadius = '12px';
    img.style.display = 'block';
    a.appendChild(img);
    inner.appendChild(a);
  }

  function buildSlot(slotId, override) {
    if (!CFG.enabled) return null;
    const slot = Object.assign({}, (CFG.slots && CFG.slots[slotId]) || {}, override || {});
    if (slot.enabled === false) return null;
    const provider = resolveProvider(slot);
    if (provider === 'off' || provider === 'none') return null;

    const wrap = document.createElement('div');
    wrap.className = 'ad-slot ad-slot--' + provider;
    wrap.setAttribute('data-ad-slot', slotId);
    wrap.setAttribute('role', 'complementary');
    wrap.setAttribute('aria-label', 'Advertisement');
    if (slotId === 'group-in-grid') wrap.classList.add('ad-in-grid');
    if (slot.maxWidth) wrap.style.maxWidth = slot.maxWidth + 'px';

    if (slot.label) {
      const l = document.createElement('span');
      l.className = 'ad-slot__label';
      l.textContent = slot.label;
      wrap.appendChild(l);
    }

    const inner = document.createElement('div');
    inner.className = 'ad-slot__inner';
    wrap.appendChild(inner);

    if (provider === 'placeholder') {
      const box = document.createElement('div');
      box.className = 'ad-slot__ph-box';
      box.textContent = slot.placeholderText || ('Ad slot: ' + slotId);
      if (slot.minHeight) box.style.minHeight = slot.minHeight + 'px';
      inner.appendChild(box);
    } else if (provider === 'adsense') {
      renderAdsense(inner, slot, slotId);
    } else if (provider === 'custom') {
      const c = document.createElement('div');
      c.innerHTML = slot.html || '';
      execScripts(c);
      inner.appendChild(c);
    } else if (provider === 'image') {
      renderImage(inner, slot);
    }

    return wrap;
  }

  function mountAll() {
    if (!CFG.enabled) return;
    document.querySelectorAll('[data-ad-slot]').forEach(function (marker) {
      const slotId = marker.getAttribute('data-ad-slot');
      const slot = (CFG.slots && CFG.slots[slotId]) || {};

      if (slot.enabled === false) { marker.remove(); return; }
      if (slot.desktopOnly && window.matchMedia('(max-width: 860px)').matches) {
        marker.remove(); return;
      }

      const wrap = buildSlot(slotId);
      if (wrap) marker.replaceWith(wrap);
      else marker.remove();
    });
  }

  /* Insert an ad every N cards inside a grid */
  function insertInGrid(gridEl, slotId) {
    if (!CFG.enabled || !gridEl) return;
    const slot = CFG.slots && CFG.slots[slotId];
    if (!slot || slot.enabled === false) return;
    const provider = resolveProvider(slot);
    if (provider === 'off' || provider === 'none') return;

    const every = slot.every || { mobile: 4, tablet: 6, desktop: 8 };
    const w = window.innerWidth;
    const n = (typeof every === 'number') ? every
      : (w < 640 ? (every.mobile || 4)
        : w < 1024 ? (every.tablet || 6)
        : (every.desktop || 8));

    const cards = Array.from(gridEl.children).filter(function (c) {
      return !c.classList.contains('ad-in-grid');
    });

    for (let i = n - 1; i < cards.length - 1; i += n) {
      const anchor = cards[i];
      const wrap = buildSlot(slotId);
      if (!wrap) continue;
      anchor.parentNode.insertBefore(wrap, anchor.nextSibling);
    }
  }

  window.AdsManager = { config: CFG, mountAll: mountAll, insertInGrid: insertInGrid };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll);
  } else {
    mountAll();
  }
})();
