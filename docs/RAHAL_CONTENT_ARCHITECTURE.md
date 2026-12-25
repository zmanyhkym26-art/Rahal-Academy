# رحّال | معمارية المحتوى التعليمي (Content Architecture)

**الإصدار:** 1.0 · 26 ديسمبر 2026
**المسؤولية:** نموذج المحتوى متعدد المواد/المناهج/اللغات، دورة التأليف والمراجعة والنشر والإصدارات، وعقد الحزمة والوسائط. لا يكرر محرك الأنشطة/التقييم أو المعمارية العامة أو التصميم.
**الحالة:** تصميم مرجعي؛ لا CMS أو استيراد/نشر أو محتوى حقيقي الآن.
**مراجع:** [المعمارية](RAHAL_SCALABLE_ARCHITECTURE.md) · [محرك الأنشطة §6](RAHAL_SCALABLE_ARCHITECTURE.md) · [رؤية المنتج](RAHAL_PRODUCT_VISION.md) · [الذكاء](RAHAL_AI_STRATEGY.md) · [خارطة الطريق](RAHAL_TECHNICAL_ROADMAP.md).

## 1. المبادئ

- **المحتوى بيانات لا كود:** الدروس/الأسئلة/الوسائط/الإجابات تُخزّن كبيانات مُصدّرة بإصدار، لا نصوصًا مدفونة في ملفات JS.
- **هوية دلالية مستقرة:** المعرّفات UUID/ULID دائمة عبر الترجمات وإعادة الترتيب؛ تغيير العنوان لا يصفّر الإنجاز.
- **فصل الطبقات:** Curriculum (هيكل) ≠ ContentVersion (نص/وسائط) ≠ AssessmentSpec (كيف يُقاس) ≠ LearningPolicy (كيف يُقرأ الدليل) ≠ MediaAsset (الأصل والترخيص).
- **إصدار ⇄ مراجعة ⇄ اعتماد:** لا ينشر محتوى للطفل بلا مراجعة بشرية حسب النوع/الخطر (لغوي/علمي/صوت/ترجمة/حقوق).
- **التحقق قبل التفعيل:** حزمة/سؤال ناقص الهدف/العائلة/البديل/الترخيص/الإجابة يُرفض قبل الوصول للطفل (يرتبط P2-15).
- **العمل دون شبكة:** المحتوى المعتمد يُحزم محليًا مع بصمات وإصدار؛ التحديث تدريجي وقابل للرجوع (P2-20).
- **الخصوصية:** لا محتوى طفل ضمن CMS؛ صلاحيات المحرر لا تفتح سجلات المتعلمين؛ لا نصوص/صور أشخاص دون ترخيص وموافقة.

## 2. الهرمية التعليمية (مرنة وخارج المدرسة أيضًا)

```
Country (اختياري)
└─ Curriculum (مثال: ministère/معيار/مسار بديل/Cambridge/IB/غير مناهج)
   └─ EducationLevel (ابتدائي/إعدادي/ثانوي/جامعي/بالغ/حر)
      └─ Grade (صف/سنة دراسية/بدون)
         └─ Subject (لغة/رياضيات/فيزياء/...)
            └─ Course (نسخة/إصدار/نطاق)
               └─ Unit
                  └─ Lesson
                     └─ Learning Objective (هدف أداء قابل للقياس)
                        └─ Skill (مهارة/مستوى/إصدار دلالة)
                           └─ Activity / Assessment (نشاط/بند)
                              └─ ActivityTemplate / Item / MediaAsset
```

- **خارج المناهج:** `curriculum` nullable أو `custom`، `grade` nullable؛ مسارات حسب الاهتمام/الاستعداد/العمر لا الصف حصرًا.
- **الصلابة:** المقرر قد يعبر مستويين/صفين؛ المهارة قد تتكرر في مقررات متعددة بلا تكرار سجل الطالب (تربط عبر `skillVersionId`). لا اعتماد على عنوان الدرس كهوية.
- **الصف ≠ مستوى اللغة:** مستوى اللغة (CEFR/HSK/YCT أو إطار المادة) مستقل عن الصف؛ المقرر يحدد متطلباته.
- **التنظيم متعدد اللغات:** `locale` للواجهة و`targetLanguage` للمحتوى اللغوي؛ ترجمة العنوان/الوصف لا تغيّر المعرّف.

## 3. الكيانات والمخطط المقترح (مفاهيمي)

| الكيان | حقول أساسية | ملاحظات |
|---|---|---|
| `Subject` | id, code, defaultLocale, gradingModel, policyId | مثال: language/zh, math/algebra, physics, cs/programming |
| `Curriculum` | id, country?, authority?, version, license | لا حصر ببلد/منهج |
| `EducationLevel` / `Grade` | id, name, levelOrder, ageHint? | ageHint إرشادي لا حكم |
| `Course` | id, subjectId, curriculumId?, gradeId?, title, locale, version, status, accessTier (free/paid/trial), prerequisites | `accessTier` قرار أعمال لا حالة تعلم |
| `Unit` | id, courseId, order, objectives[], estimatedMinutes | إعادة الترتيب لا تكسر المهارة |
| `Lesson` | id, unitId, title, body blocks (نص/صورة/فيديو/صوت/تفاعل), objectives[], skillRefs[], version, status | نص عربي/إنجليزي/صيني؛ اتجاه محتوى معزول |
| `LearningObjective` | id, statement, measurableVerb, academicStandardRefs?, skillRefs[], successCriteria[] | هدف قابل للملاحظة |
| `Skill` + `SkillVersion` | id, subjectId, code, semanticVersion, description, prerequisites[], policyProfile, language? | إصدار دلالي مستقل عن إصدار المقرر |
| `ActivityTemplate` | id, type (multiple_choice/fill_blanks/order/...), schemaVersion, renderSpec, capabilities[], accessibilitySpec | عقد مع محرك الأنشطة |
| `Item` | id, templateId, skillRefs/metricRef, familyId, situationId?, difficultyBand?, stem/body, choices/tokens/formula, answerKey, distractors/errorMap, hints[], explanation, mediaRefs[], locale, version, status, license, author, reviewer | بند تقييم/تمرين؛ عائلات تمنع التسريب |
| `Assessment` | id, course/unit, blueprint{objective weights, item families/band}, timeLimit?, attemptsPolicy, accessTier, status | اختبار وحدة/بوابة/تشخيص/مهارة |
| `MediaAsset` | id, type(image/audio/video/svg/font), storageKey, bytes, hash, license{type, holder, expires?}, altText{locale}, locale?, transcript?, provenance | وسائط ثقيلة لا تُدرج في JSON كـ base64 |
| `ContentRelease` | id, version, manifest hash, item/asset ids+hashes, policy versions, createdBy, approvedBy, publishedAt, rollbackOf | حزمة قابلة للتحقق/التراجع |
| `ReviewRecord` | id, contentRef, reviewer, role, checks[], decision, notes, timestamp | مساءلة الاعتماد |

**الأسئلة والبدائل:** لكل بند `correct`/`acceptedAnswers` أو معيار تقييم؛ `errorMap` يربط الخطأ المتوقع بفئة (word/order/tone/calculation/concept...)؛ `familyId` يمنع تكرار نفس القالب في قياس واحد؛ `situationId` يميز موقف النقل عن الاحتفاظ؛ `difficultyBand` تصنيف مبدئي لا معايرة تلقائية.

**الرياضيات/العلوم:** `formula` (LaTeX/AsciiMath/MathML معرّف بإصدار)، `units`, `tolerance`/symbolic equivalence، خطوات حل/محاكاة كـ spec معزول؛ لا يُقبل نص لغوي لمقارنة صيغة. **البرمجة:** كود/اختبارات معزولة/بيئة تنفيذ آمنة (sandbox) كعقد منفصل. **المهارات العملية:** rubric/observational evidence لا تُحوّل إلى اختيار من متعدد.

## 4. دورة حياة المحتوى وCMS

```
Draft → Automated Validation → Linguistic/Subject Review → Accessibility & Media Rights
      → Pilot/QA (synthetic) → Approved → Published (versioned release)
      ← Changes via new Draft/Version (immutable published versions)
      ↳ Rollback to previous Release (history preserved)
```

- **أدوار:** Creator (مسودة)، Reviewer (لغوي/مادة/وصول)، Approver (نشر/ترخيص)، Admin (إعدادات)؛ فصل المهام للسلامة (Reviewer مستقل عن منشئ نفس البند عند الإعلان). صلاحيات دقيقة بلا وصول لسجلات الأطفال.
- **تعديل/حذف:** «حذف» = أرشفة/سحب من الإصدارات الجديدة؛ لا حذف نهائي لمحتوى ارتبط بمحاولات/تقارير؛ لا حذف أصل مستخدم في نسخة منشورة بلا بديل/خطة.
- **المعاينة:** معاينة هاتف/تابلت/حاسوب، RTL/LTR/لغات، حالات صحيحة/خاطئة/تلميح/وصول/بدون اتصال؛ معاينة الصوت/الفيديو/الوسائط قبل النشر.
- **الاستيراد/التصدير:** JSON/CSV للأسئلة + ZIP/JSONL + وسائط ببصمات؛ استيراد تحقّق جاف (dry-run) قبل الكتابة؛ تقرير أخطاء صفّيًا؛ حزم `.rah` للتعلم/النسخ منفصلة عن حزم المحتوى `content-release`.
- **النسخ والترجمة:** استنساخ وحدة/درس/سؤال مع معرّفات جديدة و`derivedFrom`؛ ترجمة الواجهة/الشرح دون نسخ سجل الطالب؛ لا تغيير إجابة صحيحة في إصدار منشور.

## 5. التحقق وقواعد الجودة الآلية

| الفحص | مثال | مانع نشر؟ |
|---|---|---|
| سلامة المخطط | حقول ناقصة/نوع خاطئ/إصدار غير مدعوم | نعم |
| المراجع الدلالية | هدف/مهارة/متطلب غير موجود أو دورة تبعيات | نعم |
| عدم تسريب الإجابة | نص prompt/خيار/صورة يكشف إجابة بند قياس/مفتاح تلميح | نعم |
| عائلات/بدائل | بند قياس بلا عائلة أو بديل مطلوب/عناوين مكررة | نعم |
| تصحيحات وبدائل | إجابة صحيحة ناقصة/مربكة؛ Pinyin/رمز/نغمة غير مفصولة | نعم للقياس |
| وصول | alt text، تباين، تسميات، بديل نصي للصوت، تخطي | نعم للأساسيات |
| ترخيص | أصل بلا ترخيص/مصدر/انتهاء | نعم |
| وسائط | حجم/صيغة/بصمة/فيديو بلا ترجمة/نص | حسب النوع |
| لغوي/موضوعي | مراجعة بشرية موقعة | نعم للنشر |
| اختبار حزمة | بصمة/عدد/ترتيب صفحات/تحميل دون اتصال | نعم للتفعيل (P2-15/19) |

- تقارير تحقق آلية + قائمة مراجعة بشرية لكل إصدار؛ لا يكفي اجتياز آلي.
- **العناصر المجانية/المدفوعة:** `accessTier` على المقرر/الوحدة/الدرس/الاختبار (free/trial/paid/entitled)؛ الصلاحية تُحسب من الاشتراك/الشراء في Billing، والمحتوى المجاني يبقى قابلًا للاستخدام؛ لا يُقفل سجل/محاولة سابقة عند انتهاء الاشتراك.

## 6. هندسة CMS والبيئات

- **Backend:** وحدة `Content & Authoring` داخل Modular Monolith؛ PostgreSQL (جداول علائقية + JSONB للـ spec) + Object Storage للوسائط + CDN للتسليم؛ لا DB منفصلة الآن.
- **API:** CRUD/إصدارات/سير عمل/معاينة/استيراد/تصدير؛ تحقق مركزي (نفس مكتبة التحقق المستخدمة عند التفعيل/الاستعادة)؛ أذونات لكل عملية.
- **تخزين:** مراجعات/سجل تغييرات كامل؛ نسخ احتياطي للوسائط ومصادرها؛ حد حجم ونوع؛ فحص أمان للوسائط المرفوعة.
- **بيئات:** Dev (بيانات اصطناعية) → Staging (نسخة محتوى/اختبار) → Production؛ لا نشر مباشر من مسودة؛ Feature flag للمحتوى التجريبي/الدروس المدفوعة.
- **تسليم المحتوى للعميل:** `content-release` موقّع/مبصوم، تحميل تفاضلي/محلي، فهرس إصدارات؛ العميل يرفض حزمة ناقصة/معارضة (P2-15) ويعمل بآخر إصدار سليم عند الفشل.

## 7. الهجرة من الحالة الحالية

1. استخراج بيانات `web/course.js/journey.js` الحالية إلى مخطط محتوى مُصدّر مع الحفاظ على المعرّفات/النصوص (خطوة تخطيط لاحقة، لا تُنفذ الآن).
2. تعريف `PolicyProfile` لكل مادة: اللغة الحالية `LEARN-P2.1`؛ الرياضيات/العلوم لاحقًا بسياسات مستقلة.
3. إنشاء حزمة إصدار أولى من وحدة المقصف/اللغة الحالية مع ترخيص ومراجعة واختبارات عدم كسر.
4. أدوات استيراد جاف + تقرير فجوات + مقارنة مع المحتوى الحالي؛ لا فقد نصوص/ترتيب/أصول.
5. توثيق ما لا يصلح للترحيل (نصوص داخلية، صيغ قديمة) وقرارات المالك.

## 8. القرارات المؤجلة والمعايير

- **مؤجل:** CMS UI متقدم، تدفق ترجمة آلي، محاكاة 3D/مختبرات، محتوى مساهمين، متجر دورات، ترحيل المحتوى الحقيقي قبل موافقة.
- **معايير القبول:** مخطط JSON Schema/قاعدة بيانات موثق؛ تحقق يمنع النشر الناقص؛ سير عمل مراجعة/إصدار/رجوع مثبت؛ استيراد/تصدير مستدير بلا فقد؛ حزمة تعمل دون اتصال وتُرفض عند التلف؛ اختبار إضافة مادة/بند جديد دون تغيير نواة؛ تقارير مراجعة/ترخيص لكل بند.
