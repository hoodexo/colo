# 🎨 Coloring Studio

منصة تلوين احترافية تعمل بالكامل في المتصفح، مستضافة على GitHub Pages.
لا خادم، لا Blogger، لا قاعدة بيانات. كل شيء ملفات ثابتة.

## التشغيل المحلي (اختياري)

تحتاج خادماً محلياً لأن `fetch()` لا يعمل على `file://`:

    python -m http.server 8000

ثم افتح: http://localhost:8000/

## النشر على GitHub Pages

1. أنشئ مستودعاً باسم `coloring-studio` (Public).
2. ارفع كل الملفات.
3. Settings → Pages → Deploy from branch → main → / (root) → Save.
4. انتظر دقيقة، ثم افتح: `https://USERNAME.github.io/coloring-studio/`

## إضافة رسمة جديدة

1. ارفع ملف `.svg` إلى `drawings/<group-id>/my-drawing.svg`
2. أضف سطراً في `library/index.json`:

        { "id": "my-drawing", "title": "اسم الرسمة", "file": "drawings/<group-id>/my-drawing.svg" }

3. انتهى. أعد تحميل المعرض.

## إضافة مجموعة جديدة

أضف كائناً في `library/index.json`:

    {
      "id": "cars",
      "name": "السيارات",
      "icon": "🚗",
      "color": "#e53935",
      "items": [ ... ]
    }

## متطلبات SVG

- كل مسار يجب أن يكون مغلقاً (`Z` في نهاية `d`).
- الخطوط يجب أن تكون واضحة (سماكة ≥ 2px).
- لا تستخدم `<image>` داخل SVG (المحرك يحلل المسارات فقط).
