/* Studio bridge — reads ?file= and ?g= from the URL and loads the drawing */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const fileUrl = params.get('file');
  const title = params.get('title') || 'Coloring Studio';
  const gid = params.get('g');

  const titleEl = document.getElementById('studio-title');
  if (titleEl) titleEl.textContent = title;

  document.title = title + ' — Color Online | Coloring Studio';
  const m = document.querySelector('meta[name="description"]');
  if (m) m.setAttribute('content',
    'Color the “' + title + '” drawing online for free with smart tools. Export as PNG. Works right in your browser, no sign-up.');

  const backEl = document.getElementById('studio-back');
  if (backEl) {
    backEl.addEventListener('click', (e) => {
      e.preventDefault();
      if (gid) location.href = 'group.html?g=' + encodeURIComponent(gid);
      else location.href = (window.COLORING_CONFIG && window.COLORING_CONFIG.galleryUrl) || 'index.html';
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
    if (!ok) { alert('Coloring engine failed to load. Please check the console.'); return; }

    if (!fileUrl) {
      if (window.SCE.loadSample) window.SCE.loadSample();
      return;
    }

    try {
      const resp = await fetch(fileUrl, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' — ' + fileUrl);
      const text = await resp.text();
      if (!text.includes('<svg')) throw new Error('File is not valid SVG');

      const blob = new Blob([text], { type: 'image/svg+xml' });
      const fileName = fileUrl.split('/').pop() || 'drawing.svg';
      const file = new File([blob], fileName, { type: 'image/svg+xml' });
      await window.SCE.loadFile(file);
    } catch (e) {
      console.error(e);
      alert('Could not load drawing:\n' + e.message +
        '\n\nCheck the path in library/index.json and that the file exists.');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
})();
