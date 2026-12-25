# رحّال | معمارية المحتوى التعليمي (Content Architecture)

**الإصدار:** 1.1 — Curriculum & Free Beta · 26 ديسمبر 2026
**المسؤولية:** نموذج المحتوى متعدد المواد/المناهج/اللغات، هيراركية المناهج والكتب، دورة التأليف والمراجعة والنشر والإصدارات، وتتبع التغطية. لا يكرر محرك الأنشطة/التقييم أو المعمارية العامة أو التصميم.
**الحالة:** تصميم مرجعي؛ **لا جمع مناهج/كتب حقيقية، لا تأليف مقررات كاملة، لا CMS/نشر، ولا محتوى رياضيات/فيزياء/أحياء الآن**. التركيز التنفيذي الحالي: **الإنجليزية والصينية فقط**؛ الباقي استعداد معماري.
**Free Beta:** جميع الدروس/الخصائص التعليمية الحالية مجانية؛ لا أسعار/خطط/Locked-by-payment؛ صلاحيات الدفع مستقبلية فقط.
**مراجع:** [المعمارية](RAHAL_SCALABLE_ARCHITECTURE.md) · [محرك الأنشطة §6](RAHAL_SCALABLE_ARCHITECTURE.md) · [رؤية المنتج](RAHAL_PRODUCT_VISION.md) · [الذكاء](RAHAL_AI_STRATEGY.md) · [خارطة الطريق](RAHAL_TECHNICAL_ROADMAP.md) · [التسويق](RAHAL_MONETIZATION_STRATEGY.md).

## 1. المبادئ

- **المحتوى بيانات لا كود:** الدروس/الأسئلة/الكتب/الوسائط/الإجابات تُخزّن كبيانات مُصدّرة بإصدار، لا نصوصًا مدفونة في ملفات JS.
- **هوية دلالية مستقرة:** المعرّفات UUID/ULID دائمة عبر الترتيب/الترجمة/الإصدارات؛ تغيير العنوان أو رقم الصفحة لا يصفّر الإنجاز.
- **فصل الطبقات:** Curriculum (هيكل) ≠ Textbook/Edition (مصدر) ≠ ContentVersion (نص/وسائط) ≠ AssessmentSpec (كيف يُقاس) ≠ LearningPolicy (كيف يُقرأ الدليل) ≠ MediaAsset (الأصل والترخيص).
- **فصل المنهج عن محرك التعلم:** المحرك يستهلك `ContentRef` (معرّفات + إصدار + مهارة/هدف) ولا يعرف «كتاب الصف الخامس» إلا كسياق/تنظيم.
- **مساران:** `school_curriculum` (منهج مدرسي كامل: صف/فصل/كتاب/أبواب) و`independent_learning` (لغات/مهارات/دورات مستقلة عن الصف). كلاهما يستخدم نواة التعلم نفسها.
- **التحقق قبل التفعيل:** حزمة/سؤال ناقص الهدف/العائلة/البديل/الترخيص/الإجابة يُرفض قبل الوصول للطفل (P2-15).
- **مراجعة بشرية:** لا يُعتمد محتوى مستخرج/مولد آليًا من كتب قبل مراجعة لغوية/علمية/تربوية بشرية وترخيص موثق.
- **Free Beta:** لا تُستخدم `accessTier` لقفل أي محتوى/خاصية تعليمية الآن؛ التخطيط المستقبلي فقط.
- **العمل دون شبكة:** المحتوى المعتمد يُحزم محليًا مع بصمات وإصدار؛ التحديث تدريجي وقابل للرجوع (P2-20).
- **الخصوصية:** لا محتوى طفل ضمن CMS؛ صلاحيات المحرر لا تفتح سجلات المتعلمين؛ لا نصوص/صور أشخاص دون ترخيص.

## 2. الهرمية التعليمية (ممتدة ومرنة)

```
Country (الدولة)
└─ EducationSystem (النظام التعليمي/السلطة/المسار)
   └─ Curriculum (المنهج/الإصدار)
      └─ AcademicYear (السنة الدراسية)
         └─ Grade (الصف الدراسي)
            └─ Semester (الفصل الدراسي: أول/ثاني/سنوي)
               └─ Subject (المادة: English/Chinese/... مستقبلًا)
                  └─ Textbook (الكتاب المدرسي؛ أكثر من كتاب للمادة)
                     └─ Edition (إصدار الكتاب/الطبعة/السنة/الترخيص)
                        └─ Chapter (الباب)
                           └─ Unit (الوحدة)
                              └─ Lesson (الدرس؛ مرتبط بصفحات/مصدر)
                                 ├─ Learning Objective (هدف قابل للقياس)
                                 │  └─ Skill (مهارة + إصدار دلالة)
                                 ├─ Activity / Homework / Assessment (أنشطة/واجب/اختبار)
                                 └─ MediaAsset / SourceReference
```

- **المرونة:** بعض الأنظمة بلا `Semester` أو بفصول ثلاثية، أو كتاب موحد للسنة، أو وحدة تعبر بابًا؛ الحقول اختيارية/قابلة للتكوين مع `orderPath[]`/`structureProfile` لكل نظام/منهج. لا نفرض ترتيب الدول نفسه.
- **مسارات مستقلة:** `independent_learning` قد تتخطى Country/Curriculum/Grade/Textbook وتُربط بمستوى/مسار/دورة/مهارة؛ لا تظهر كصف مدرسي ولا تتطلب كتابًا.
- **تعدد المواد:** إضافة مادة/منهج/كتاب/صف جديد = بيانات + سياسة مادة + محتوى؛ **لا تعديل للنواة**.
- **العالمية:** `locale` للواجهة و`targetLanguage`/`languageOfInstruction` للمحتوى؛ العناوين مترجمة بلا تغيير المعرّف.
- **الأولوية الحالية:** English + Chinese فقط (School/Independent حيث يلزم)؛ الرياضيات/العلوم لاحقًا حسب أولوية المالك (الرياضيات ثم الفيزياء والأحياء) دون إنشاء محتوى الآن.

## 3. الكيانات والمخطط المقترح (مفاهيمي)

| الكيان | حقول أساسية | ملاحظات |
|---|---|---|
| `Country` | id, code, name, defaultLocale, educationSystems[] | اليمن/السعودية/مصر... لاحقًا؛ لا افتراض منهج موحد |
| `EducationSystem` | id, countryId, name, authority?, structureProfileId | يحدد وجود فصول/أعوام/مراحل |
| `Curriculum` | id, educationSystemId, name, version, license, status, effectiveYear? | منهج رسمي/إطار/مسار مستقل |
| `AcademicYear` | id, label, start/end?, curriculumId | 2026/2027 افتراضيًا لاحقًا |
| `Grade` | id, educationSystemId, name, levelOrder, ageHint? | الصف الخامس ثم السابع أولوية لاحقة |
| `Semester` | id, academicYearId, name, order?, kind | أول/ثاني/سنوي/رباعي حسب النظام |
| `Subject` | id, code, name, gradingModel, policyId | لغة/رياضيات/فيزياء... |
| `Textbook` | id, subjectId, curriculumId, gradeId?, title, locale, editionIds[], accessTier (مستقبلي) | أكثر من كتاب للمادة نفسها |
| `Edition` | id, textbookId, editionLabel, publisher?, publishedYear?, license, sourceRef, status | طبعة/إصدار كتاب مستقل عن إصدار المحتوى الرقمي |
| `Chapter` | id, editionId, order, title, pageRange? | باب الكتاب |
| `Unit` | id, chapterId?, order, title, objectives[], estimatedMinutes | وحدة تعلم |
| `Lesson` | id, unitId, title, order, sourceRefs[{editionId,pages[]}], objectives[], skillRefs[], body blocks, version, status | ربط بالكتاب/الطبعة/الصفحة |
| `LearningObjective` | id, statement, measurableVerb, standardRefs?, skillRefs[], successCriteria[] | قابل للملاحظة |
| `Skill` + `SkillVersion` | id, subjectId, code, semanticVersion, description, prerequisites[], policyProfile | إصدار دلالي مستقل |
| `ActivityTemplate` | id, type, schemaVersion, renderSpec, capabilities[], accessibilitySpec | عقد مع محرك الأنشطة |
| `Item` | id, templateId, skillRefs/metricRef, familyId, situationId?, difficultyBand?, stem/body, choices/tokens/formula, answerKey, distractors/errorMap, hints[], explanation, mediaRefs[], locale, version, status, license | بنك أسئلة/تمارين |
| `Homework` | id, lessonId/unitId, assignmentRefs[], duePolicy?, description, status | واجب منزلي؛ اختياري لكل درس |
| `Assessment` | id, scope(lesson/unit/month/midterm/final/placement/past-paper/simulation), blueprint, itemRefs/families, timeLimit?, attemptsPolicy, status | أنواع الاختبارات المطلوبة |
| `MediaAsset` | id, type, storageKey, bytes, hash, license, altText{locale}, locale?, transcript?, provenance | وسائط ثقيلة لا base64 |
| `ContentRelease` | id, version, manifest hash, item/asset ids+hashes, policy versions, createdBy, approvedBy, publishedAt, rollbackOf | حزمة موثقة قابلة للتحقق/الرجوع |
| `ReviewRecord` | id, contentRef, reviewer, role, checks[], decision, notes, timestamp | مساءلة الاعتماد |

- **الأسئلة:** `correct`/`acceptedAnswers`/rubric، `errorMap`، `familyId` يمنع التسريب، `situationId` للنقل، `difficultyBand` تصنيف مبدئي لا معايرة تلقائية.
- **الرياضيات/العلوم (استعداد فقط):** `formula` (LaTeX/AsciiMath/MathML بإصدار)، `units`, `tolerance`/symbolic equivalence، خطوات/محاكاة معزولة؛ **لا محتوى فعلي الآن**.
- **الأسئلة المقالية:** rubric/معايير/درجات جزئية ومراجعة بشرية؛ لا تُصحح آليًا بلا معيار واضح.
- **`ContentRef` الموحد:** `{contentId, contentVersionId, subjectId, course/curriculum/grade? , unitId/lessonId/objectiveId/skillId/skillVersion, activity/itemId, policyId}` — يستخدمه المحرك والتقارير بلا افتراض مادة.

## 4. استيراد الكتب والمصادر (مستقبلي)

| الخطوة | الوصف | قواعد القبول |
|---|---|---|
| 1. الإذن والمصدر | تسجيل كتاب/ملف PDF/Word/صور/JSON مع مالك الترخيص ونطاق الاستخدام | لا استيراد بلا ترخيص/تصريح واضح؛ لا رفع كتب محمية بلا إذن |
| 2. استخراج أولي | OCR/استخراج نص/صور/فهرس (PDF/Word/صور) مع ثقة/موضع صفحة | الاحتفاظ بالأصل القابل للتحقق وبصماته؛ لا ادعاء دقة OCR كاملة |
| 3. بناء الفهرس | مقترح أبواب/وحدات/دروس/صفحات/أهداف/مفاهيم/قوانين | مسودة قابلة للتصحيح البشري؛ لا نشر تلقائي |
| 4. ربط وتأليف أصلي | ربط الدرس بالكتاب/الطبعة/الصفحة + كتابة شرح/أمثلة/تمارين أصلية | محتوى أصلي/مصرح؛ لا نسخ حرفي محمي؛ إسناد للمصدر |
| 5. مراجعة بشرية | لغوية/علمية/تربوية/وصول/حقوق لكل درس/سؤال | سجل مراجعة موقّع؛ **لا اعتماد لمحتوى مولّد آليًا قبل المراجعة** |
| 6. النشر والإصدار | حزمة إصدار مع بصمات/ترخيص/فهرس | اجتياز الفحوص الآلية + العينة البشرية |
| 7. التحديث | إصدار جديد/كتاب بديل/ترتيب جديد/سحب بند | تقدم الطالب وتاريخه لا يتأثران؛ الإصدار القديم يبقى للسجل (P2-20) |

- **استيراد/تصدير:** JSON/CSV/JSONL + ZIP/JSONL+وسائط ببصمات؛ Dry-run قبل الكتابة؛ تقرير أخطاء صفّي؛ حزم `.rah` للتعلم منفصلة عن `content-release`.
- **المعاينة:** هاتف/تابلت/حاسوب، RTL/LTR/لغات، صحيح/خطأ/تلميح/وصول/بدون اتصال.
- **الحذف:** أرشفة/سحب؛ لا حذف نهائي لمحتوى ارتبط بمحاولات؛ بديل عند سحب بند قياس.

## 5. تتبع تغطية المنهج (Curriculum Coverage)

يُحسب لكل `Edition/Textbook/Grade/Subject` في نافذة إصدار محددة، منفصلًا تمامًا عن تقدم المتعلم:

| المؤشر | الصيغة/المصدر | قاعدة |
|---|---|---|
| عدد الدروس الرسمية | `officialLessonCount` من فهرس الكتاب/المنهج المعتمد | لا يُستنتج من عناوين قائمة فحسب |
| الدروس المتوفرة | دروس لها `status=published` + محتوى أصلي + مراجعة | أسماء بلا محتوى لا تُحتسب |
| الدروس الناقصة | الرسمية − المتوفرة (مع قائمة) | تظهر بوضوح |
| الدروس المراجعة/المعتمدة | دروس لها `ReviewRecord` معتمد + أهداف/تقييم | «مراجعة» ≠ «منشورة»؛ نعرض الحالتين |
| الأهداف المغطاة | أهداف رسمية لها درس معتمد + أنشطة/تقييم مناسب | لا يُعد الهدف مغطى بمجرد ذكره |
| التمارين/الاختبارات | عدد البنود/العائلات/الاختبارات المعتمدة لكل درس/وحدة | تظهر التغطية لا العدد فقط |
| نسبة اكتمال المنهج | midpoint مقيد | **لا يُعلن 100% لمجرد وجود أسماء دروس؛ تحتاج محتوى معتمد + تقييم + مراجعة** |
| تقدم المتعلم | من أحداث التعلم/بطاقات المهارة/الخطط | منفصل: «طلبه إتقان طالب» ≠ «المحتوى مكتمل» |

- إسقاط Coverage يُحسب من بيانات المحتوى/الإصدارات (خلفية/عند النشر)؛ لا يُخلط مع `Progress` أو `Mastery`.
- واجهة الأسرة/المعلم تعرض «المنهج: 3/4 دروس معتمدة (75%)» و«تقدم الطالب: 2/4 دروس، إتقان: ...» منفصلين مع سبب الفرق.
- **معايير القبول:** لا 100% بلا محتوى/تقييم/مراجعة؛ تحديث الإصدار يعيد حساب التغطية دون مسّ التقدم؛ تقرير فجوات لكل مادة/كتاب/صف؛ اختبارات تأكد أن إضافة مادة/كتاب جديد لا تغيّر تغطية/سجلات الإنجليزية/الصينية القائمة.

## 6. دورة حياة المحتوى وCMS

```
Draft → Automated Validation → Linguistic/Subject Review → Accessibility & Rights
      → Pilot/QA (synthetic) → Approved → Published (versioned release)
      ← Changes via new Draft/Version (immutable published versions)
      ↳ Rollback to previous Release (history preserved)
```

- **أدوار:** Creator (مسودة)، Reviewer (لغوي/مادة/وصول)، Approver (نشر/ترخيص)، Admin (إعدادات)؛ فصل المهام؛ صلاحيات بلا وصول لسجلات الأطفال.
- **تعديل/حذف:** أرشفة/سحب من الإصدارات الجديدة؛ لا حذف تاريخ مرتبط بمحاولات.
- **إدارة من اللوحة:** إضافة Country/EducationSystem/Curriculum/AcademicYear/Grade/Semester/Subject/Textbook/Edition/Chapter/Unit/Lesson/Objective/Skill/Activity/Homework/Assessment دون تعديل الكود؛ المحتوى منفصل عن العرض.
- **Free Beta مقابل المستقبل:** `accessTier` حقل تخطيطي مستقبلي؛ خلال Beta كل الدروس/الخصائص متاحة؛ التفعيل لاحقًا من Admin عبر إعدادات/Feature Flags بلا Hardcoded Pricing.

## 7. التحقق وقواعد الجودة الآلية

| الفحص | مثال | مانع نشر؟ |
|---|---|---|
| سلامة المخطط | حقول ناقصة/نوع خاطئ/إصدار غير مدعوم | نعم |
| المراجع الدلالية | هدف/مهارة/متطلب/كتاب/طبعة/صفحة غير موجود/دورة تبعيات | نعم |
| عدم تسريب الإجابة | prompt/خيار/صورة/تلميح يكشف إجابة قياس | نعم |
| عائلات/بدائل | قياس بلا عائلة/بديل مطلوب/عناوين مكررة | نعم |
| لغوي/رمز/نغمة | Pinyin/رمز/نغمة غير مفصولة؛ إجابة ناقصة | نعم للقياس |
| وصول | alt/تباين/تسميات/بديل نصي للصوت/تخطي | نعم للأساسيات |
| ترخيص/مصدر | أصل/كتاب بلا ترخيص أو مصدر | نعم |
| تغطية | درس «منشور» بلا محتوى/هدف/تقييم | نعم للاعتماد |
| اختبار حزمة | بصمة/عدد/تحميل دون اتصال/فهرس | نعم للتفعيل (P2-15/19) |

## 8. هندسة CMS والبيئات

- **Backend:** وحدة `Content & Authoring` داخل Modular Monolith؛ PostgreSQL (جداول علائقية + JSONB للـ spec) + Object Storage للوسائط + CDN لاحقًا.
- **API:** CRUD/إصدارات/سير عمل/معاينة/استيراد/تصدير؛ تحقق مركزي مشترك مع التفعيل/الاستعادة؛ أذونات لكل عملية.
- **تسليم المحتوى:** `content-release` موقّع/مبصوم، تحميل تفاضلي/محلي، فهرس إصدارات؛ العميل يرفض الناقص/المتعارض ويعمل بآخر سليم.
- **بيئات:** Dev/Staging/Production؛ Feature Flags؛ لا نشر مباشر من مسودة.

## 9. الهجرة والقرارات

**الهجرة الحالية:** استخراج محتوى `web` إلى مخطط بيانات لاحقًا مع حفظ المعرّفات/النصوص؛ تعريف `PolicyProfile` للغات؛ حزمة إصدار أولى للوحدة الحالية؛ لا فقد نصوص/أصول/تاريخ. **لا** جمع مناهج/كتب قبل تحديد المالك الدولة/المنهج/الكتب.

**مؤجل:** CMS UI متقدم، محتوى الرياضيات/الفيزياء/الأحياء، محتوى مساهمين، متجر دورات، ترحيل كتب حقيقية، تصحيح مقالي آلي.
**معايير القبول:** مخطط JSON Schema/DB موثق؛ تحقق يمنع النشر الناقص؛ سير مراجعة/إصدار/رجوع؛ استيراد/تصدير مستدير؛ حزمة تعمل دون اتصال؛ إضافة مادة/كتاب/درس دون تغيير نواة؛ اختبارات عزل المواد؛ تقارير تغطية منفصلة عن تقدم المتعلم.
