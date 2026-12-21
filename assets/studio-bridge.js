/* جسر الاستوديو — يقرأ ?file= ويحمّل الرسم داخل المحرك */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const fileUrl = params.get('file');
  const title = params.get('title') || 'استوديو التلوين';

  const titleEl = document.getElementById('studio-title');
  if (titleEl) titleEl.textContent = title;

  const backEl = document.getElementById('studio-back');
  if (backEl) {
    backEl.addEventListener('click', (e) => {
      e.preventDefault();
      const cfg = window.COLORING_CONFIG || {};
      location.href = cfg.galleryUrl || 'index.html';
    });
  }

  async function waitForEngine() {
    for (let i = 0; i < 200; i++) {
      if (window.SCE && typeof window.SCE.loadFile === 'function') return true;
      await new Promise(r => setTimeout(r, 50));
    }
    return false;
  }

  async function main() {
    const ok = await waitForEngine();
    if (!ok) {
      alert('محرك التلوين لم يُحمّل. تحقق من console.');
      return;
    }

    if (!fileUrl) {
      /* لا معامل — اعرض الرسم التجريبي */
      window.SCE.loadSample && window.SCE.loadSample();
      return;
    }

    try {
      const resp = await fetch(fileUrl, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' — ' + fileUrl);
      const text = await resp.text();
      if (!text.includes('<svg')) throw new Error('الملف ليس SVG صالحاً');

      const blob = new Blob([text], { type: 'image/svg+xml' });
      const fileName = (fileUrl.split('/').pop() || 'drawing.svg');
      const file = new File([blob], fileName, { type: 'image/svg+xml' });

      await window.SCE.loadFile(file);
    } catch (e) {
      console.error(e);
      alert('تعذّر تحميل الرسم:\n' + e.message +
        '\n\nتحقق من المسار في index.json، وأن الملف موجود فعلاً.');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
})();
