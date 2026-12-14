# مركز ألعاب مِنَصَّةُ الهِلِّيهِي (`games-hub`)

## 1. تنظيم المجلدات
- `core/`: الملفات المشتركة لكل الألعاب (الربط بـ Supabase، قراءة جلسة الطالب وصفه، الأصوات، محرك الأسئلة).
- `assets/shared/sfx/`: ضع هنا ملفات الصوت `.mp3` الحقيقية (`click.mp3`, `coin.mp3`, `build.mp3`, `march.mp3`, `strike.mp3`, `victory.mp3`, `defeat.mp3`).
- `data/questions_seed.json`: بنك الأسئلة المبدئي المصنّف حسب الصف الدراسي.
- `games/kingdoms/`: لعبة **«ممالك الفصحى»** مستقلة بالكامل لتسهيل التعديل أو إضافة ألعاب جديدة بجانبها.

## 2. خطوات تشغيل Supabase (دقيقتين فقط — مجاني 100%)
1. أنشئ مشروعاً مجانياً على [supabase.com](https://supabase.com).
2. افتح **SQL Editor** ← انسخ محتوى `supabase_schema.sql` واضغط **Run**.
3. افتح **Project Settings ← API** وانسخ:
   - `Project URL`
   - `anon public key`
4. الصقهما داخل ملف `games-hub/core/config.js` وارفع مجلد `games-hub/` إلى ريبو GitHub.

## 3. فتح اللعبة من المنصة والتطبيق
افتح الرابط التالي مع تمرير بيانات الطالب من `student.html` أو `app.html`:
`/games-hub/games/kingdoms/index.html?code=STUDENT_CODE&name=STUDENT_NAME&grade=STUDENT_GRADE`
