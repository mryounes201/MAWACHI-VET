# mawachi.vet

تطبيق ويب عربي لإدارة القطيع وحجز المواعيد البيطرية والمحادثة، مع **Node/Express + SQLite** ولوحة تحكم للمسؤول.

## الميزات
- حسابات: تسجيل/دخول/خروج (JWT في cookie HttpOnly).
- قطيع: CRUD لكل مستخدم، محفوظ في SQLite.
- مواعيد: حجز/إلغاء/عرض.
- محادثة: محفوظة لكل مستخدم وبيطري (رد تجريبي).
- لوحة تحكم مسؤول: إحصاءات، مستخدمون، حجوزات، إضافة بياطرة.
- PWA manifest/icon، RTL، مظهر فاتح/داكن.

## الإعداد المحلي / الإنتاج

```powershell
cd "C:\Users\LENOVO\Documents\Projet par défaut\mawachi-vet"
Copy-Item .env.example .env
# عدّل .env: JWT_SECRET قوي، ADMIN_EMAIL/PASSWORD، و NODE_ENV
npm.cmd install
npm.cmd run build
npm.cmd run start:win
```

افتح: `http://localhost:3001`

للتطوير: `npm.cmd run dev` (Vite + API proxy).

## متغيرات البيئة
- `PORT` - منفذ الخادم (افتراضي 3001)
- `JWT_SECRET` - **مطلوب في الإنتاج**، سر طويل عشوائي
- `NODE_ENV` - `production` للإطلاق
- `COOKIE_SECURE` - `true` خلف HTTPS، `false` للاختبار المحلي على HTTP
- `DB_PATH` - مسار قاعدة البيانات (افتراضي `data/mawachi.db`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` - إنشاء/ترقية حساب مسؤول عند بدء الخادم

## النشر العام
انشره كخدمة Node واحدة (VPS/Render/Railway/Fly):
- Build: `npm run build`
- Start: `npm run start`
- ضع `JWT_SECRET` قويًا و`COOKIE_SECURE=true` خلف HTTPS.
- **مهم**: اجعل `data/` على Volume/قرص دائم للحفاظ على SQLite.

## حدود النسخة الحالية
- SQLite مناسب لخادم واحد/حجم صغير؛ للتوسع استخدم Postgres مُدار.
- المحادثة رد تجريبي؛ للإنتاج الحقيقي أضف WebSocket/مزود دردشة.
- لا يوجد دفع/إشعارات push بعد.