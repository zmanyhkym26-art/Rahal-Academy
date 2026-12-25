# تقرير إصلاحات فرع fix/phase-b-review — 26 ديسمبر 2026

**الأساس:** فرع `review/phase-b` عند `6c2d6aef820fea938784dc06b044e9638d772279`، ويبقى هذا الفرع ثابتًا دون تعديل. جميع الإصلاحات أدناه محلية على `fix/phase-b-review`؛ لا Push ولا Merge ولا نشر ولا بدء C. تشمل الوثيقة دورة الإصلاح الأولى (Commit `6020d404…`) ودورة R14/R15 اللاحقة، مع تمييز نتائج كل نسخة.

## 1. مصفوفة السبب الجذري → الإصلاح → الاختبار → الدليل

| المعرّف | السبب الجذري | الإصلاح | اختبار الفشل ثم النجاح | الدليل |
|---|---|---|---|---|
| R1 | `planDay` أعاد `resume` قبل فحص تراجع الساعة/تغير المنطقة | نقل فحص `old.context.zone/savedDay/old.time/gate.time` قبل فرع `resume` في `p2/day.mjs`؛ لا تغيير على السجل أو الخطة المحفوظة | `tests/day.test.mjs`: «an open attempt cannot bypass clock or zone guards and remains resumable» كان يفشل بـ`plan != null` ثم نجح مع بقاء `plan/resume` نفسهما | `node --test tests/day.test.mjs` |
| R2 | `candidate()` ينسخ pinned، و`all` ينسخ المرشحين، فالمقارنة `c===pinned` لا تطابق أبدًا | استبعاد نشاط pinned من `all` بمقارنة `canonical` في `p2/planner.mjs` | `tests/planner.test.mjs`: «a resumed activity present in candidates is selected once, not also deferred as duplicate» كان يفشل ثم نجح | `node --test tests/planner.test.mjs` |
| R3 | `safeIndex` يفكّ `JSON.parse('null')` و`h[1]` دون فحص؛ `limits` لا يفحص شكل state/rows | إرجاع `INVALID_ARCHIVE` من `p2/parts.mjs` و`INVALID_ENTRY`/`INVALID_ROW`/`UNKNOWN_BACKUP` من `p2/backup.mjs`؛ دعم الصفوف المضغوطة v2 قبل التوسيع فقط | اختبارات null في `tests/backup.test.mjs` و`tests/parts.mjs` كانت حمراء/فشل الفحص ثم خضراء | parts: 3 حالات null؛ backup: state/row/event/JSON |
| R4 | `suspended` استخدم `today <= nextDay(cycleDay)` فضمّ يوم إتمام الدورة | صار `today > cycleDay && today <= nextDay(cycleDay)`؛ يوم الدورة الثانية `rest` و`notify=false`، واليوم التالي `switch` ثم العودة | اختبار `tests/learning.test.mjs` أضاف فحص يوم 3 (كان switch) وأصبح rest، مع بقاء switch يوم 4 والعودة يوم 5 | `node --test tests/learning.test.mjs` |
| R5 | `probe(...,true)` لكل الأهداف؛ `transfer=true` يستبعد كل موقف سبق رؤيته | `p2/day.mjs` يستدعي `probe(events,t,now,bank)` للاحتفاظ؛ `p2/checks.mjs` يبقي `transfer` لهدف U في البوابة فقط | `tests/day.test.mjs`: probe احتفاظ بموقف مألوف كان يفشل ثم نجح؛ `tests/checks.test.mjs` يثبت `transfer=false` مع إعادة استخدام الموقف و`stock` عند طلب النقل | `node --test tests/day.test.mjs tests/checks.test.mjs` |
| R6 | `gap=shown-last`، و`last` لم يُحدّث عند `presented`؛ عرض غير مقاس لا يحدّث التعرّض | `p2/learning.mjs`: حفظ `exposureGap` عند العرض ثم تحديث `last=t` بعد تسجيل العرض | اختبار «abandoned presentation counts as last exposure» فشل (gap 47 ساعة بدل 23) ثم نجح | `node --test tests/learning.test.mjs` |
| R7 | `takeOver()` بلا انتظار ثم `append()` يلتقط epoch قديم قبل الطابور | إزالة مقارنة epoch من `append` والاعتماد على token المالك الفريد في المحركين | `tests/strict.mjs` و`tests/audit.mjs`: «unawaited takeover allows same-handle append» كانا يفشلان ثم نجحا في المتصفح | strict/browser 130+ check |
| R8 | فشل `sweep` غير المكتشف يضبط `frozen` محليًا فقط دون `blocked` | `p2/segments.mjs` يكتب `status='blocked'` في الذخيرة عند فشل sweep غير المكتشف؛ إن فشل الحاجز يسجل `QUARANTINE_FAILED` | `tests/strict.mjs`: «sweep failure freezes the affected handle» و«sweep failure fences a peer handle» فشل الثاني ثم نجح | strict 58 checks |
| R9 | `append` لبروفايل جديد يفحص الصفحة `[id,0]` فقط | `p2/segments.mjs` يفحص أي صفحة للمعرّف الجديد باستخدام نطاق المفاتيح | `tests/strict.mjs`: «never ignore an orphan later page» كان يفشل ثم نجح | strict |
| R10 | أسبقية `DOMException || list && verified` تسمح لأي DOMException بتجاوز العزل | إضافة أقواس حول الشرط في `p2/segments.mjs` | strict diagnostic abort وcrash quota يغطيان الطرفين؛ لا تراجع | strict/crash |
| R11 | اختبارات تقبل أي خطأ/تعارض أو لا تعيد قراءة الحالة | `parts.refused` يطلب رمزًا/اسمًا؛ strict يتحقق من `INVALID_PROFILE` و`STALE_GENERATION`؛ restore يتحقق من `AbortError/UNKNOWN_BACKUP/DAMAGED_BACKUP`؛ crash يعيد قراءة owner/generation ويقارن الصفوف كاملة؛ quarantine/owner tests | الفشل قبل الإصلاح/التشديد ظهر في parts/strict السابق، ثم كل الاختبارات المشددة نجحت | strict 58، browser 130، recovery 33، parts 40، crash 7×2 |
| R12 | أرشيف v3 معاد التوقيع بتبديل صفوف صالح البصمات | لا إصلاح إنتاجي مطلوب؛ رفض `PAGE_ORDER` من `installPages` | أُضيف اختبار forged archive في `tests/parts.mjs` ونجح | parts |
| R13 | تلف بنية الفهرس/الدليل وصفحة يتيمة وtakeOver بعد تلف صفحة/ذيل | فحص كامل موجود؛ أُضيفت تغطية | 4 اختبارات تلف دليل + takeOver page/tail مع مقارنة owner/generation في `tests/strict.mjs`، و7 اختبارات crash | strict 58، crash 7 |
| R14 | `planDay` فحص `old.time`/`gate.time` فقط، ولم يفحص أحدث حدث للمحاولة المفتوحة (present/hint)؛ عند إرجاع الساعة بعد عرض 11:00 إلى 10:30 أعاد `resume` | فحص كل أحدث `state.positions` `time>now` قبل resume في `p2/day.mjs`؛ لا تغيير على السجل أو الخطة أو الاستئناف عند عودة الوقت | اختبارا `tests/day.test.mjs` (عرض لاحق ثم تلميح لاحق) كانا يعيدان الخطة/`resume` ثم صارا `clock`، وعاد `resume` عند 11:30/11:05؛ `card` بعد إجابة 10:30 أعطى `clockUnsafe=true` و`next=null` | `node --test tests/day.test.mjs` |
| R14b | المراجعة المستقلة: شرط `old &&` كان يحجب فحص زمن المحاولة المفتوحة عند غياب خطة يومية محفوظة، مع أن السجل يقبل present/hint دون planned (`p2/replay.mjs` لا يشترط الخطة؛ اختبارات learning/day تنشيء أحداثًا دون خطة) | فصل فحص الساعة عن `old`: `open.some(e=>e.context.zone!==profile.zone) || positions.some(e=>e.time>now)` قبل resume، مع إبقاء فحوص `old` الخاصة بها | اختبارا `tests/day.test.mjs`: محاولة مفتوحة بلا خطة (عرض 11:00 ثم 10:30؛ وتلميح 11:00 مع عرض 10:15 ثم 10:30) كانا `resume` ثم صارا `clock`، وعاد `resume` عند 11:30/11:05؛ اختبار التدريب الآمن `skewed` بقي يعيد practice | `node --test tests/day.test.mjs` |
| R15 | `exposureGap` استخدم `null` كقيمة ابتدائية ودلالة "لا تعرض سابق"، ثم fallback `shown-last` عند `?? null`؛ أول تعرض أعطى 0، وتلميح بعد 5 ثوانٍ أعطى -5000 | استخدام `undefined` كعلم "لم يُحسب بعد"، و`gap = exposureGap === undefined ? null : exposureGap` دون fallback؛ الاحتفاظ بـ`last` عند hint كما كان | اختبارات `tests/learning.test.mjs`: أول تعرض 0→`null`، تلميح أول -5000→`null`، تلميح عادي يحفظ فجوة `DAY`، وتراجع ساعة حقيقي يبقي gap=-5000 مع `clockUnsafe=true` و`next=null`؛ اختبار العرض المهجور 23 ساعة بقي أخضر | `node --test tests/learning.test.mjs` |

## 2. ما أُغلق من B_REVIEW_FOLLOWUP وما استُبعد بمبرر

- **أُغلقت:** resume/clock/zone، switch timing، gap/last، planner duplicate، sweep local freeze، epoch race في المحركين، null index/backup، DOMException precedence، orphan page، signed semantic archive، directory damage، takeOver page/tail، exportParts corruption، tightened tests، crash owner/generation readback، crash quota row comparison.
- **مبررات استبعاد موثقة:**
  - `f.novel` في `challenge`: `offer` يستبعد المواقف المرئية مسبقًا، واختبار mismatch يرفض قبل الشرط؛ `f.novel` حارس دفاعي غير قابل للوصول عبر مسار صالح موثق.
  - `QuotaExceededError` غير المتزامن الحقيقي: الاختبار الحالي يحاكي DOMException متزامنة ويثبت عدم الإقرار وretry؛ ضغط تخزين المتصفح الفعلي يحتاج بيئة جهاز ولا يُدعى.
  - انهيار المتصفح أثناء الاستعادة/التفعيل: اختبارات abort/interrupted/staging تغطي الأثر الذري؛ قتل العملية في منتصف الاستعادة يحتاج حاضنة قتل منفصلة.
  - سباق إعادة تثبيت الحاجز مع كاتب منتظر: اختبارات retry quarantine/peer fence تغطي السلوك الحالي؛ لا وسيلة حتمية لفرض ترتيب الطابور في هذا النطاق.
  - سياسة `switch` (يوم تعليق واحد) ما زالت قرار مالك/تربويًا معلنًا، لا يعتمدها التقرير تلقائيًا.

## 3. نتائج Commit 6020d404 (الدورة الأولى — محفوظة)

هذه النتائج تخص نسخة الإصلاح الأولى التي رُفعت للمراجعة المستقلة عند `6020d4045721757bcbdce5c93524d83cabfe5ca7`، وتُحفظ كما هي لتمييزها عن دورة R14/R15.

- `node check.cjs`: PASS (تحقق الأصول/المنهج/اللغة/العزل).
- `node --test tests/*.test.mjs`: **109/109**.
- `node --test tests/ui-review.cjs tests/companion.cjs`: **34/34** (لم تتغير واجهة V1).
- `tests/crash.py`: **7/7** في Chrome و**7/7** في Edge.
- `tests/verify.py --scale --edge`: **PASS، الخروج 0**؛ Node **109/109**؛ لكل من Chrome وEdge: **130 + 26 + 10 + 58 + 40 = 264** تحققًا (browser، learning، bulk/scale، strict، parts)؛ سجل التشغيل المحلي `fix-phase-b-verify.log`. ملاحظة: لم تُعَد كتابة `ACCEPTANCE_RESULTS.json`/`.zip` القديمة الخاصة بلقطة المراجعة.

## 4. نتائج دورة R14/R15 (النسخة الجديدة — محلية)

قبل الإصلاح أُعيد إنتاج المشكلتين فعليًا: R14 أعاد خطة/`resume` بدل `clock` في الحالتين (عرض 11:00 ثم 10:30، وتلميح 11:00 مع عرض 10:15 ثم 10:30)؛ R15 أعطى `gap=0` لأول تعرض و`gap=-5000` مع تلميح بعد 5 ثوانٍ. ثم طُبقت الإصلاحات فأصبحت الاختبارات الجديدة خضراء.

- `node check.cjs`: PASS.
- `node --test tests/*.test.mjs`: **116/116** (109 السابقة + 5 اختبارات R14/R15 + 2 لـR14b للمحاولة المفتوحة دون خطة)، 0 فشل.
- `node --test tests/ui-review.cjs tests/companion.cjs`: **34/34** دون تغيير.
- `tests/verify.py --edge`: **PASS، الخروج 0**؛ Node **116/116**؛ Chrome: browser **130** + learning **26**؛ Edge: browser **130** + learning **26**؛ `baseline + contract + browser(s): 2`. سجل التشغيل المحلي `fix-phase-b-r14-r15-verify.log` (أُعيد تشغيله بعد R14b).
- اختبارات التثبيت القائمة (الاحتفاظ/الإتقان/التلميحات/جدولة المراجعات) ضمن `learning.test.mjs` و`day.test.mjs` و`browser.py` و`learning_browser.py` بقيت خضراء؛ اختبار العرض المهجور (23 ساعة) وفجوة `DAY` مع تلميح عادي مؤكدان.
- أدلة الدورة الأولى (`fix-phase-b-verify.log` وبصمات/ملفات `ACCEPTANCE_RESULTS.json`/`.zip` القديمة) محفوظة ولم تُستبدل؛ النسخة البعيدة ما زالت عند `6020d4045721757bcbdce5c93524d83cabfe5ca7`، ولم يُنفذ Push لهذه الدورة.
- `git status` بعد الالتزام المحلي: نظيف؛ الفروع main/develop/review/phase-b دون تغيير.

## 5. الحالة

`review/phase-b` مرجع ثابت عند `6c2d6ae`. فرع العمل `fix/phase-b-review` محلي؛ دورة R14/R15 ملتزمة محليًا فقط، ولا Push ولا Merge ولا نشر ولا بدء C.
