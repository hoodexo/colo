/* Translates the engine's Arabic runtime strings to English at runtime.
   Safe to keep running alongside sce-engine.js — does not modify its code. */
(function () {
  'use strict';
  if (window.__SCE_I18N__) return;
  window.__SCE_I18N__ = true;

  /* Exact-match replacements (trimmed text) */
  const EXACT = {
    /* Tool names (set by engine's updateUI) */
    'تعبئة': 'Fill',
    'فرشاة ذكية': 'Smart brush',
    'فرشاة حرة': 'Free brush',
    'ممحاة': 'Eraser',
    'قطارة': 'Picker',
    'تحديد': 'Select',
    'تحريك': 'Pan',

    /* Toast messages */
    'تعذّر قراءة الصورة (قيود أمنية من المتصفح).': 'Could not read image (browser security restriction).',
    'ملف SVG غير صالح.': 'Invalid SVG file.',
    'تعذّر تحميل الصورة': 'Could not load image.',
    'تعذّر التقاط اللون.': 'Could not pick color.',
    'لا يمكن التعبئة على خط أسود.': 'Cannot fill on a black line.',
    'لم يتم العثور على منطقة قابلة للتعبئة.': 'No fillable region found.',
    'هذه النقطة على خط أو خارج المناطق القابلة للتلوين.': 'That point is on a line or outside colorable regions.',
    'حدّد منطقة أولاً بأداة التحديد.': 'Select a region first using the Select tool.',
    'تم مسح لون المنطقة.': 'Region color cleared.',
    'تم مسح كل التلوين.': 'All coloring cleared.',
    'تم تحميل الصورة وتحليلها بنجاح.': 'Image loaded and analyzed successfully.',
    'تم التراجع.': 'Undone.',
    'تمت الإعادة.': 'Redone.',
    'انقر داخل منطقة قابلة للتلوين أولاً.': 'Click inside a colorable region first.',
    'تم مسح طبقة الفرشاة.': 'Brush layer cleared.',
    'تم تحويل الصورة.': 'Image transformed.',
    'تم تصدير PNG.': 'Exported PNG.',
    'تم تصدير SVG (يحتوي صورة نقطية مضمّنة).': 'Exported SVG (with embedded bitmap).',
    'تم حفظ المشروع.': 'Project saved.',
    'تم استعادة المشروع.': 'Project restored.',
    'صيغة HEX غير صحيحة.': 'Invalid HEX format.',
    'إعادة التحليل ستُبقي الألوان لكنها ستُفرغ سجل التراجع. متابعة؟':
      'Re-analyzing keeps your colors but clears undo history. Continue?',

    /* Test names */
    'اكتشاف المناطق تلقائياً': 'Auto region detection',
    'وجود منطقة اختبار صالحة': 'Valid test region exists',
    'تعبئة منطقة مغلقة': 'Fill a closed region',
    'عدم تسرّب اللون إلى منطقة أخرى': 'No color leak into other regions',
    'الفرشاة الذكية مقيدة بحدود المنطقة': 'Smart brush clipped to region bounds',
    'الفرشاة الحرة ترسم': 'Free brush draws',
    'الممحاة تمسح': 'Eraser erases',
    'الخطوط الأصلية محفوظة في طبقة مستقلة': 'Original outlines kept in separate layer',
    'التراجع والإعادة يعملان': 'Undo and redo work',
    'عرض المناطق المفتوحة يعمل': 'Open regions display works',

    /* Test failure messages */
    'لم يتم العثور على منطقة قابلة للتلوين': 'No colorable region found',
    'لا توجد منطقة': 'No region available',
    'لا يوجد بكسل داخل المنطقة': 'No pixel inside region',
    'لم تُرسم أي بكسل': 'No pixel was drawn',
    'لم يتم المسح': 'Not erased'
  };

  /* Pattern replacements for dynamic strings (order matters) */
  const PATTERNS = [
    [/^النتيجة: (\d+) \/ (\d+) اختبار ناجح$/, 'Result: $1 / $2 tests passed'],
    [/^تم اكتشاف (\d+) منطقة، منها (\d+) منطقة مفتوحة.*$/,
      'Detected $1 regions, $2 of them open (fill may spread).'],
    [/^تم اكتشاف (\d+) منطقة قابلة للتلوين\.?$/, 'Detected $1 colorable regions.'],
    [/^المنطقة #(\d+) — المساحة (\d+) بكسل( \(مفتوحة\))?$/,
      'Region #$1 — area $2 px$3'],
    [/^تم التقاط اللون (#[0-9a-fA-F]{6})$/, 'Picked color $1'],
    [/^عدد المناطق: (\d+)$/, 'Region count: $1'],
    [/^عدد بكسلات الخطوط: (\d+)$/, 'Outline pixel count: $1'],
    [/^اللون الفعلي: (.+)$/, 'Actual color: $1'],
    [/^تسرّب اللون إلى المنطقة (\d+)$/, 'Color leaked into region $1'],
    [/^تسرّب في (\d+) بكسل خارج المنطقة$/, 'Leak in $1 pixels outside region'],
    [/^قبل=(\d+) بعد التراجع=(\d+) بعد الإعادة=(\d+)$/,
      'before=$1 after undo=$2 after redo=$3'],
    [/^تعذّر فتح المشروع: (.+)$/, 'Could not open project: $1'],
    [/^خطأ: (.+)$/, 'Error: $1']
  ];

  const ARABIC_RE = /[\u0600-\u06FF]/;

  function translate(text) {
    if (!text || !ARABIC_RE.test(text)) return text;
    const trimmed = text.trim();
    if (!trimmed) return text;

    if (EXACT[trimmed] !== undefined) {
      const lead = text.match(/^\s*/)[0];
      const trail = text.match(/\s*$/)[0];
      return lead + EXACT[trimmed] + trail;
    }
    for (let i = 0; i < PATTERNS.length; i++) {
      const p = PATTERNS[i];
      if (p[0].test(trimmed)) return trimmed.replace(p[0], p[1]);
    }
    return text;
  }

  function walk(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      const t = n.nodeValue;
      if (!t || !ARABIC_RE.test(t)) continue;
      const tr = translate(t);
      if (tr !== t) n.nodeValue = tr;
    }
  }

  /* Intercept native dialogs */
  const origConfirm = window.confirm;
  window.confirm = function (m) { return origConfirm.call(window, translate(String(m))); };
  const origAlert = window.alert;
  window.alert = function (m) { return origAlert.call(window, translate(String(m))); };

  const OBSERVED_IDS = ['sce-toast', 'stMsg', 'sce-test-list', 'stTool'];

  function observeOne(el) {
    if (!el || el.__sceI18nObserved) return;
    el.__sceI18nObserved = true;
    walk(el);
    const mo = new MutationObserver(function (muts) {
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.type === 'childList') {
          m.addedNodes.forEach(function (node) {
            if (node.nodeType === 3) {
              const t = node.nodeValue;
              if (t && ARABIC_RE.test(t)) {
                const tr = translate(t);
                if (tr !== t) node.nodeValue = tr;
              }
            } else if (node.nodeType === 1) walk(node);
          });
        } else if (m.type === 'characterData') {
          const t = m.target.nodeValue;
          if (t && ARABIC_RE.test(t)) {
            const tr = translate(t);
            if (tr !== t) m.target.nodeValue = tr;
          }
        }
      }
    });
    mo.observe(el, { childList: true, subtree: true, characterData: true });
  }

  function init() {
    OBSERVED_IDS.forEach(function (id) {
      observeOne(document.getElementById(id));
    });
    /* Re-check when the app grows (e.g. test modal appears) */
    const app = document.getElementById('sce-app');
    if (app) {
      const mo = new MutationObserver(function () {
        OBSERVED_IDS.forEach(function (id) { observeOne(document.getElementById(id)); });
      });
      mo.observe(app, { childList: true, subtree: false });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
