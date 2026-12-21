/* المكتبة المركزية — تقرأ library/index.json */
(function (global) {
  'use strict';

  class ColoringLibrary {
    constructor(config) {
      this.config = Object.assign({
        libraryUrl: 'library/index.json'
      }, config || {});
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
      if (!resp.ok) {
        throw new Error('HTTP ' + resp.status + ' — الملف: ' + this.config.libraryUrl);
      }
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

    getGroups() {
      return (this.data && this.data.groups) || [];
    }

    getGroup(id) {
      return this.getGroups().find(g => g.id === id) || null;
    }

    getAllItems() {
      const out = [];
      this.getGroups().forEach(g => {
        (g.items || []).forEach(item => {
          out.push({
            ...item,
            group: { id: g.id, name: g.name, icon: g.icon || '🎨', color: g.color || '#4f8cff' }
          });
        });
      });
      return out;
    }

    getItemsByGroup(groupId) {
      const g = this.getGroup(groupId);
      if (!g) return [];
      return (g.items || []).map(item => ({
        ...item,
        group: { id: g.id, name: g.name, icon: g.icon || '🎨', color: g.color || '#4f8cff' }
      }));
    }
  }

  global.ColoringLibrary = ColoringLibrary;
})(window);
