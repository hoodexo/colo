/* المكتبة المركزية — تقرأ library/index.json */
(function (global) {
  'use strict';

  function hexToRgba(hex, a) {
    hex = String(hex || '#2563eb').replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length !== 6) hex = '2563eb';
    const n = parseInt(hex, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  global.CLUtils = { hexToRgba: hexToRgba };

  class ColoringLibrary {
    constructor(config) {
      this.config = Object.assign({ libraryUrl: 'library/index.json' }, config || {});
      this.data = null;
    }

    async load() {
      const url = this.config.libraryUrl + '?t=' + Date.now();
      let resp;
      try {
        resp = await fetch(url, { cache: 'no-store' });
      } catch (e) {
        throw new Error('تعذّر الاتصال بالخادم: ' + e.message);
      }
      if (!resp.ok) throw new Error('HTTP ' + resp.status + ' — الملف: ' + this.config.libraryUrl);
      try {
        this.data = await resp.json();
      } catch (e) {
        throw new Error('ملف JSON غير صالح: ' + e.message);
      }
      if (!this.data || !Array.isArray(this.data.groups)) {
        throw new Error('البنية غير صحيحة: يجب أن يحتوي على groups[]');
      }
      return this.data;
    }

    getGroups() { return (this.data && this.data.groups) || []; }
    getGroup(id) { return this.getGroups().find(g => g.id === id) || null; }

    getAllItems() {
      const out = [];
      this.getGroups().forEach(g => {
        (g.items || []).forEach(item => {
          out.push(Object.assign({}, item, {
            group: { id: g.id, name: g.name, icon: g.icon || '🎨', color: g.color || '#2563eb' }
          }));
        });
      });
      return out;
    }

    getItemsByGroup(groupId) {
      const g = this.getGroup(groupId);
      if (!g) return [];
      return (g.items || []).map(item => Object.assign({}, item, {
        group: { id: g.id, name: g.name, icon: g.icon || '🎨', color: g.color || '#2563eb' }
      }));
    }
  }

  global.ColoringLibrary = ColoringLibrary;
})(window);
