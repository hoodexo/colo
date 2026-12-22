/* =====================================================================
   Studio fixes — applied after sce-engine.js
   1) Eraser also erases fill colors (cvFill) with undo support.
   2) Mobile settings panel: starts below top bar + close button +
      backdrop + Escape key.
   Does NOT modify sce-engine.js.
   ===================================================================== */
(function () {
  'use strict';

  var app = document.getElementById('sce-app');
  if (!app) return;

  /* ------------------------------------------------------------------
     CSS injection
     ------------------------------------------------------------------ */
  var style = document.createElement('style');
  style.textContent = [
    '/* Panel must be positioned inside .sce-main so top bar stays visible */',
    '.sce-main{position:relative !important}',
    '',
    '/* Backdrop for mobile panel */',
    '.sce-backdrop{position:absolute;inset:0;background:rgba(15,23,42,.45);',
    '  z-index:30;display:none}',
    '#sce-app.panel-open .sce-backdrop{display:block}',
    '',
    '/* Close header inside panel */',
    '.sce-panel-header{display:none}',
    '@media (max-width:860px){',
    '  .sce-panel-header{display:flex;align-items:center;justify-content:space-between;',
    '    position:sticky;top:0;z-index:2;background:var(--bg2);padding:8px 10px;',
    '    margin:-10px -10px 10px;border-bottom:1px solid var(--line)}',
    '  .sce-panel-close{background:var(--bg3);border:1px solid var(--line);',
    '    border-radius:8px;padding:6px 12px;cursor:pointer;color:var(--txt);',
    '    font:inherit;font-size:13px}',
    '  .sce-panel-close:hover{background:#28344a}',
    '}'
  ].join('\n');
  document.head.appendChild(style);

  /* ------------------------------------------------------------------
     Close button inside panel
     ------------------------------------------------------------------ */
  var panel = document.getElementById('sce-panel');
  if (panel && !panel.querySelector('.sce-panel-header')) {
    var header = document.createElement('div');
    header.className = 'sce-panel-header';
    header.innerHTML =
      '<span style="font-weight:700;font-size:13px">Settings</span>' +
      '<button type="button" class="sce-panel-close" aria-label="Close settings">✕ Close</button>';
    panel.insertBefore(header, panel.firstChild);
    header.querySelector('.sce-panel-close').addEventListener('click', function () {
      app.classList.remove('panel-open');
    });
  }

  /* ------------------------------------------------------------------
     Backdrop (click outside panel closes it)
     ------------------------------------------------------------------ */
  var main = app.querySelector('.sce-main');
  if (main && !main.querySelector('.sce-backdrop')) {
    var bd = document.createElement('div');
    bd.className = 'sce-backdrop';
    main.appendChild(bd);
    bd.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      app.classList.remove('panel-open');
    }, true);
  }

  /* Escape closes panel */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') app.classList.remove('panel-open');
  });

  /* ------------------------------------------------------------------
     Eraser on fill layer (cvFill) + undo/redo entries
     ------------------------------------------------------------------ */
  var workspace = document.getElementById('sce-workspace');
  var stage = document.getElementById('sce-stage');
  var cvFill = document.getElementById('cvFill');
  if (!workspace || !stage || !cvFill) return;

  var ctxFill = cvFill.getContext('2d', { willReadFrequently: true });

  var active = false;
  var beforeFull = null;
  var bbox = null;
  var lastPt = null;
  var dabCv = null;
  var dabCtx = null;

  function getState() {
    return (window.SCE && window.SCE.state) ? window.SCE.state : null;
  }

  function toImage(e) {
    var st = getState();
    if (!st) return { x: -1, y: -1 };
    var r = stage.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / st.scale,
      y: (e.clientY - r.top) / st.scale
    };
  }

  function ensureDab(d) {
    if (!dabCv) {
      dabCv = document.createElement('canvas');
      dabCtx = dabCv.getContext('2d');
    }
    if (dabCv.width !== d || dabCv.height !== d) {
      dabCv.width = d;
      dabCv.height = d;
    }
    dabCtx.clearRect(0, 0, d, d);
  }

  function drawEraseDab(cx, cy) {
    var st = getState();
    if (!st) return;

    var r = Math.max(0.5, st.brushSize / 2);
    var d = Math.ceil(r * 2) + 4;
    ensureDab(d);

    var h = (st.hardness == null ? 0.75 : st.hardness);
    if (h < 0) h = 0; if (h > 1) h = 1;

    if (h >= 0.98 || r < 1.2) {
      dabCtx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      var inner = Math.max(0, r * h);
      var g = dabCtx.createRadialGradient(d / 2, d / 2, inner, d / 2, d / 2, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dabCtx.fillStyle = g;
    }
    dabCtx.beginPath();
    dabCtx.arc(d / 2, d / 2, Math.max(0.5, r - 0.5), 0, Math.PI * 2);
    dabCtx.fill();

    var bx = Math.round(cx - d / 2);
    var by = Math.round(cy - d / 2);

    ctxFill.globalCompositeOperation = 'destination-out';
    ctxFill.drawImage(dabCv, bx, by);
    ctxFill.globalCompositeOperation = 'source-over';

    if (bbox) {
      if (bx < bbox.x0) bbox.x0 = bx;
      if (by < bbox.y0) bbox.y0 = by;
      if (bx + d > bbox.x1) bbox.x1 = bx + d;
      if (by + d > bbox.y1) bbox.y1 = by + d;
    }
  }

  function segment(a, b) {
    var st = getState();
    if (!st) return;
    var dist = Math.hypot(b.x - a.x, b.y - a.y);
    var spacing = Math.max(1, st.brushSize * 0.18);
    var steps = Math.max(1, Math.ceil(dist / spacing));
    if (dist < 0.4) return;
    for (var i = 1; i <= steps; i++) {
      var t = i / steps;
      drawEraseDab(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
  }

  function cropImageData(img, x, y, w, h) {
    var out = new ImageData(w, h);
    for (var row = 0; row < h; row++) {
      var srcOff = ((y + row) * img.width + x) * 4;
      out.data.set(img.data.subarray(srcOff, srcOff + w * 4), row * w * 4);
    }
    return out;
  }

  function onDown(e) {
    var st = getState();
    if (!st || !st.ready || st.tool !== 'eraser') return;

    var p = toImage(e);
    if (p.x < 0 || p.y < 0 || p.x >= st.W || p.y >= st.H) return;

    active = true;
    try {
      beforeFull = ctxFill.getImageData(0, 0, st.W, st.H);
    } catch (_) {
      beforeFull = null;
    }
    bbox = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    lastPt = p;
    drawEraseDab(p.x, p.y);
  }

  function onMove(e) {
    if (!active) return;
    var events = (typeof e.getCoalescedEvents === 'function')
      ? e.getCoalescedEvents() : [e];
    var l = lastPt;
    for (var i = 0; i < events.length; i++) {
      var q = toImage(events[i]);
      segment(l, q);
      l = q;
    }
    lastPt = l;
  }

  function onUp() {
    if (!active) return;
    active = false;

    var st = getState();
    if (!st || !beforeFull || !bbox) {
      beforeFull = null; bbox = null; lastPt = null; return;
    }

    var x0 = Math.max(0, Math.floor(bbox.x0));
    var y0 = Math.max(0, Math.floor(bbox.y0));
    var x1 = Math.min(st.W, Math.ceil(bbox.x1));
    var y1 = Math.min(st.H, Math.ceil(bbox.y1));
    var w = x1 - x0, h = y1 - y0;

    if (w > 0 && h > 0) {
      try {
        var beforeCrop = cropImageData(beforeFull, x0, y0, w, h);
        var afterCrop = ctxFill.getImageData(x0, y0, w, h);
        if (!st.undo) st.undo = [];
        st.undo.push({
          type: 'pixels', canvas: 'fill',
          x: x0, y: y0, w: w, h: h,
          before: beforeCrop, after: afterCrop
        });
        if (st.undo.length > 40) st.undo.shift();
        st.redo.length = 0;

        var bu = document.getElementById('btnUndo');
        var br = document.getElementById('btnRedo');
        if (bu) bu.disabled = (st.undo.length === 0);
        if (br) br.disabled = (st.redo.length === 0);
      } catch (_) {}
    }

    beforeFull = null; bbox = null; lastPt = null;
  }

  workspace.addEventListener('pointerdown', onDown);
  workspace.addEventListener('pointermove', onMove);
  workspace.addEventListener('pointerup', onUp);
  workspace.addEventListener('pointercancel', onUp);
  workspace.addEventListener('pointerleave', function (e) {
    if (active && e.pointerType !== 'touch') onUp();
  });
})();
