# رحّال | المعمارية القابلة للتوسع (Scalable Architecture)

**الإصدار:** 1.1 — Curriculum/Free Beta · 26 ديسمبر 2026
**المسؤولية:** البنية البرمجية المستهدفة، قرارات التصميم والحدود والعقود والهجرات، وتحليل الوضع الحالي/الفجوات/الديون التقنية. لا يكرر الرؤية أو خطة التنفيذ التفصيلية أو تقديرات التكلفة.
**الحالة:** تصميم مرجعي فقط؛ لا تغيير في كود الإنتاج، ولا اختيار خدمات مدفوعة، ولا بدء C. **Free Beta:** كل المحتوى/الخصائص التعليمية متاحة؛ لا فوترة/أسعار ظاهرة؛ التخطيط التجاري داخلي فقط. **التركيز الحالي:** الإنجليزية والصينية؛ المناهج/الكتب/المواد الأخرى استعداد معماري.
**مراجع:** [الرؤية](RAHAL_PRODUCT_VISION.md) · [المحتوى](RAHAL_CONTENT_ARCHITECTURE.md) · [الذكاء](RAHAL_AI_STRATEGY.md) · [خارطة الطريق](RAHAL_TECHNICAL_ROADMAP.md) · [البنية التحتية](RAHAL_INFRASTRUCTURE_PLAN.md) · [التسويق](RAHAL_MONETIZATION_STRATEGY.md) · [الخطة الرئيسية](RAHAL_MASTER_PLAN.md).

## 1. مبادئ معمارية غير قابلة للتفاوض

1. **Modular Monolith أولًا:** تطبيق/خلفية واحدة بوحدات واضحة وعقود داخلية؛ لا Microservices حتى يثبت ضغط مستقل (فرق/تحميل/نشر) بمقياس موثق.
2. **الاتجاه نحو الداخل (Clean/DI):** نواة التعلم والمحتوى والتقييم لا تعتمد على المتصفح أو IndexedDB أو SQL أو مزود AI أو بوابة دفع؛ تُحقن عبر Ports/Adapters.
3. **المادة ليست في النواة:** لا شروط `en/zh` أو `F/R/U` أو `ladder` إلا في سياسة/موائم مادة مسجلة بإصدار.
4. **الحقيقة في السجل:** أحداث التعلم append-only مع تدقيق؛ الحالة الحالية إسقاط قابل لإعادة الحساب، لا تُكتب فوق التاريخ.
5. **العقود قبل التنفيذ:** كل حد بين وحدتين له عقد إصدار (JSON Schema/TypeScript/OpenAPI) واختبارات توافق وعقود.
6. **تغيير متوافق:** Schema Versioning + Migrations + Feature Flags + Backward Compatibility؛ لا كسر بيانات طالب صامت.
7. **الخصوصية بالتصميم:** فصل بيانات التعلم عن الهوية/الفوترة؛ أقل صلاحية ممكنة؛ سجلات تدقيق بلا محتوى طفل خام.
8. **بساطة التشغيل:** مصدر حقيقة واحد للتعريفات، بيئات dev/staging/prod لاحقًا، CI/CD واختبار انحدار قبل أي إنتاج.
9. **قابلية النقل:** تصدير منظّم، لا احتكار مزود، أسرار خارج المستودع؛ قرارات موثقة بـ ADR.

## 2. وضع المستودع الحالي (مراجعة 26 ديسمبر 2026)

| الطبقة | الموجود | قابل لإعادة الاستخدام | الفجوة/الدين |
|---|---|---|---|
| نواة التعلم `p2/` | `events` schema 3، `replay`/`learning`، `day`/`planner`/`checks`/`routes`/`schedule`، `storage` legacy، `segments`/`parts`/`backup` | **ممتازة كنواة مرجعية**: سجل أحداث، إعادة بناء حتمية، تدقيق كامل/تدريجي، استعادة، سياسة `LEARN-P2.1` | ربط بـ track/lang/عربية وصينية في `day/planner/learning/checks`؛ `fixedTarget` وسياسات المادة داخل النواة؛ لا Ports/Adapters صريحة؛ لا عقود API خارجية |
| التخزين | IndexedDB صفحات/حالات + أرشيف `.rah` v1/v2/v3 + checksums | نماذج سلامة/تنسيق/تجزئة/استعادة قيّمة | محركان (legacy + segments) يتشاركان المسؤولية؛ لا تشفير/مفاتيح؛ لا مزامنة/تعارض؛ صيغة محلية غير سحابية |
| الواجهة `web/` | HTML/CSS/JS عالمي V1، RTL عربي، localStorage `rahalV1`، ألعاب/قصص/صوت Web Speech | أصول/تجربة عربية/منطق عرض قابل للاستخراج | شيفرة إجرائية كبيرة بلا وحدات/دوم مكوّنات؛ نصوص مكتوبة داخل JS؛ لا فصل API؛ أنماط عامة وnative DOM مباشر؛ تكرارات ومخاطر صيانة |
| الاختبارات | Node test + سكربتات متصفح/Python + أدلة JSON/TXT | ثقافة RED→GREEN قوية واختبارات سلوك/استعادة/تلف | لا CI موحّد؛ لا تغطية كمية معلنة؛ اختبارات Python/CDP مرتبطة ببيئة ونظام ملفات؛ لا عقود OpenAPI/JSON Schema مركزية |
| المحتوى | محتوى إنجليزي/صيني مضمّن في `web/` واختبارات اصطناعية | إثبات وحدة F/R/U ومسار صيني | لا مخطط محتوى عام/موارد/وسائط/ترخيص/إصدارات/CMS؛ لا مستويات/صفوف/مناهج/بلدان |
| الحسابات/المنصة | لا شيء (مختبر محلي فقط) | لا | لا هوية/أدوار/عزل/مزامنة/فوترة/Admin/AI/مراقبة |
| الوثائق | وثائق مرحلة 01/02/GQ قوية | مصدر قرارات وسياق ممتاز | تشتّت أسماء/إصدارات؛ حاجة فهرس مراجع واحد في master plan |

**خلاصة:** لا نعيد كتابة النواة. نعيد تغليفها تدريجيًا كوحدة محايدة داخل Modular Monolith، ونفصل الواجهة إلى مكوّنات/واجهة API لاحقًا، ونستبدل الجزء اللغوي المحدد بسياسات مواد. العمل الحالي يثبت المفاهيم ولا يُهدر.

## 3. الشكل المستهدف: Modular Monolith + Ports/Adapters

```
apps/web-pwa (واجهة/تجربة)
apps/api-gateway (HTTP/REST أو tRPC محدود؛ جلسات/تفويض)
apps/worker (مهام غير متزامنة: تصدير، تحليل، AI، تذكيرات)
─── وحدات الخلفية (Modular Monolith) ───
Identity & Access | Tenant/Org (Family/School) | Content & Authoring
Learning Engine | Assessment & Activity Engine | Scheduling/Planner
Progress & Reporting | Billing & Entitlements | AI Orchestration
Notifications | Admin/Ops | Audit & Privacy
─── المنافذ (Ports) ───
ContentRepository | LearningEventStore | SnapshotProjection | IdentityProvider
PaymentGateway | AIProvider | ObjectStorage | NotificationTransport | Analytics (privacy-safe)
─── المحولات (Adapters) ───
IndexedDB/local (web) | PostgreSQL + object storage (cloud) | Stripe/محلي لاحقًا | مزود AI ... | SMTP/WebPush ...
```

**قواعد التبعية:** تطبيقات خارجية → وحدات Application → Domain → Ports؛ لا استيراد Adapter مباشرة داخل Domain؛ لا يستورد Content محركَ التعلم لتقييم حالة طالب؛ الاتصال بين الوحدات عبر Application Services/الأحداث الداخلية، لا استعلام قاعدة متقاطع عشوائيًا.

### 3.1 حدود الوحدات (Bounded Contexts)

| الوحدة | تملك | لا تملك | ملاحظة |
|---|---|---|---|
| **Identity & Access** | المستخدمون، الجلسات، الأدوار (Student, Parent, Teacher, Creator, Reviewer, School Admin, Platform Admin, Super Admin)، MFA/استعادة | محتوى/سجلات تعلم خام | Tenant boundaries تُفرض هنا + RLS لاحقة |
| **Tenant/Org** | الأسرة/المدرسة/الفصل، العضويات، الدعوات، الموافقات | الفواتير (تحت Billing) أو التقدم | عزل صارم بين tenants |
| **Content & Authoring** | Country/EducationSystem/Curriculum/AcademicYear/Grade/Semester/Subject/Textbook/Edition/Chapter/Unit/Lesson/الأهداف/المهارات/الأنشطة/الأسئلة/الواجبات/الاختبارات/الوسائط، الإصدارات، المراجعة والنشر، **تغطية المنهج (Coverage)** | حالة الطالب والتقدم والإتقان | راجع [بنية المحتوى](RAHAL_CONTENT_ARCHITECTURE.md)؛ أكثر من كتاب للمادة؛ ربط الدرس بالطبعة/الصفحة |
| **Learning Engine** | أحداث التعلم الدلالية، التقييم/الدليل، تعلم المهارة، سياسات المادة | تأليف المحتوى أو الفوترة | متعدد المواد عبر سياسات؛ لا `en/zh` ثابتة؛ مساران School/Independent |
| **Assessment & Activity Engine** | عقود الأنشطة، تقييم الإجابات، المكافآت، بيانات التفاعل | حالة المادة/الخطة اليومية | يشمل الاختبارات: تشخيص/درس/وحدة/شهري/منتصف/نهائي/نماذج/محاكاة/مقالي؛ التصحيح الجزئي وفق سياسة المادة |
| **Scheduling & Planner** | خطة اليوم/الأسبوع، أولويات، استئناف، متابعة واجبات | الفوترة | قابلية التوسع عبر سياسات أهداف/مسارات؛ يعمل للصف/الفصل والمسار المستقل |
| **Progress & Reporting** | إسقاطات التقدم، **إسقاط تغطية المنهج المنفصل**، لوحة الأسرة/المعلم، مؤشرات §9 في GQ | تعديل السجل الأصلي | إعادة حساب من الأحداث + إسقاطات قابلة للإبطال؛ لا خلط تغطية المحتوى بإتقان الطالب |
| **Billing & Entitlements** | الخطط/الأسعار/الاشتراكات/الفواتير/القسائم/الصلاحيات مستقبلًا فقط؛ **معطلة بالكامل في Free Beta** (`free_beta`) | سجل التقدم/التقييم | أسعار من Admin لا Hardcoded؛ لا عرض للمستخدم في Beta؛ راجع [التسويق](RAHAL_MONETIZATION_STRATEGY.md) |
| **AI Orchestration** | طلبات AI، RAG، مزودون، حدود، تقييم، تكلفة | حكم الإتقان النهائي | راجع [استراتيجية AI](RAHAL_AI_STRATEGY.md) |
| **Admin/Ops** | إعدادات، تقارير، نسخ احتياطي، ميزات، مراقبة | بيانات طفل خام بلا سبب | صلاحيات دقيقة + تدقيق |
| **Audit & Privacy** | سجل وصول/تصدير/حذف/موافقات، سياسات احتفاظ | منطق الأعمال | قابل للتصدير والمراجعة |

## 4. نموذج البيانات والسجل

### 4.1 فصل ثلاثي

1. **المحتوى (بطيء التغير، إصدارات):** Country, EducationSystem, Curriculum, AcademicYear, Grade, Semester, Subject, Textbook, Edition, Chapter, Unit, Lesson, LearningObjective, Skill, ActivityTemplate, Item, Homework, Assessment, MediaAsset، مع `version`, `status (draft/review/approved/published/archived)`, `license`, `owner`, `locale`, `sourceRefs[{editionId,pages[]}]`؛ الهيراركية الكاملة في [المحتوى §2](RAHAL_CONTENT_ARCHITECTURE.md). `accessTier` مستقبلي فقط ولا يقفل شيئًا في Beta.
2. **التعلم (append-only):** `LearningEvent` (معرّف، tenant/profile، محاولة/نشاط/هدف/مهارة/إصدار محتوى/سياسة، وقت/منطقة، نتيجة/دعم/سبب)، `Plan/Decision` كأحداث تحكم، `Checkpoint`. لا حذف/تعديل للتاريخ؛ التصحيح حدث/إشعار جديد.
3. **المشتقات (قابلة لإعادة البناء):** بطاقات مهارة، تقدم، تقارير، خطط، مؤشرات جودة، **إسقاط Coverage** المنهج — قابلة للإبطال وإعادة الحساب؛ لا تُخلط تغطية المحتوى المعتمد مع تقدم الطالب/إتقانه.

### 4.2 الهوية والإصدارات

- معرّفات UUID/ULID دائمة؛ **لا تُشتق هوية السؤال/الهدف/المهارة من نص العنوان** (يسمح بالترجمة وإعادة الترتيب دون تصفير تقدم).
- `contentVersionId` مرتبط بكل محاولة؛ تحديث lesson/answer key لا يغيّر تاريخ إجابة سابقة؛ سحب بند لا يمحو محاولة.
- `skillId` + `skillVersion` (دلالة المهارة) + `policyVersion` + `evaluatorVersion` لتفسير أي قرار لاحق.
- بيانات التعريف/الفوترة في جداول منفصلة عن أحداث التعلم؛ تصدير/حذف يُدار بسياسة وصلاحيات.

### 4.3 التهجير والتوافق

- ترقيم مخطط لكل عقد (مثال: `learning_event.schema`, `content_bundle.schema`, `api.v1`).
- قاعدة: **Expand → Dual-read/dual-write إن لزم → Backfill → Contract**؛ لا حذف عمود قبل نسخة احتياطية واختبار رجوع.
- هجرات قاعدة بيانات بإصدار ومراجعة، تُختبر على بيانات اصطناعية/لقطة، مع خطة رجوع؛ ترقيات المحتوى عبر فهرس إصدارات وحزمة قابلة للتحقق كما في P2-15/P2-20.
- **Feature Flags:** على مستوى tenant/role/نسبة، افتراضيًا معطلة، تدقيق تغييرات؛ لا تفتح ميزة تجارية/ذكاء لطفل بلا مراجعة.
- عقود API: REST/JSON أو RPC محدود بإصدار `/v1`، JSON Schema/OpenAPI، أخطاء مجال موحدة (`ErrorCode`, `details`, `requestId` بلا محتوى طفل)، ترقيم/صفحات، Idempotency-Key للعمليات الحساسة.

## 5. محرك التعلم متعدد المواد

- **Domain:** `LearningEvent` عام: `tenantId`, `profileId`, `contentRef{country?, educationSystem?, curriculum?, academicYear?, grade?, semester?, subject, textbook?, edition?, chapter?, unit, lesson, objective, skill, skillVersion, activity, item, contentVersion}`, `pathKind`, `interaction` (input/response metadata بلا حفظ نص حر/صوت افتراضيًا), `evaluation` (score? support? errorCode? novelty? mode?), `context` (day, zone, policy, tool/device type), `timestamps`.
- **استقلال المواد والدروس:** كل `Lesson`/`Item` مرتبط بمعرّفات ثابتة (ليس بالعنوان/رقم الصفحة)؛ إضافة مادة/كتاب/صف أو إعادة ترتيب لا تغيّر `contentRef`/المهارات القائمة؛ اختبارات عزل إلزامية: إضافة مادة/كتاب تجريبي جديد لا تغيّر أحداث/تقدم/تغطية الإنجليزية أو الصينية.
- **سياسة المادة (Policy Plugin):** تسجيل سياسة لكل مادة/نوع مهارة:
  - لغات: F/R/U، استدعاء/اختيار/إنتاج/نطق/كتابة، فواصل 1/3/7/14/30 كافتراضية، دعم التلميح.
  - رياضيات: خطوات حل، صيغ، دقة رمزية/عددية، أنواع أخطاء، تقديم برهان/رسم.
  - علوم: مفاهيم، فرضيات، إجراء/محاكاة، تقييم تفسير.
  - `policyId/version` محفوظان مع كل قرار؛ إضافة مادة = تسجيل سياسة/مستخلص (schema + evaluator) لا تعديل شرط `if language==='en'`.
- **الواجهات العامة (مقترح):** `evaluate(activityAttempt, itemVersion, policy) -> EvaluationReceipt`، `nextActivity(profileState, goal, constraints) -> PlannedActivity`، `explain(decisionId) -> DecisionExplanation`، `project(events) -> ProgressView`، `validateTransition(prev, next)`.
- **إعادة الاستخدام:** `p2/learning.mjs` يصبح `policies/language_LEARN-P2.1` (أو adapter حوله)؛ `day/planner` تأخذ `track` ديناميكيًا لا `['en','zh','neutral']`؛ `checks/routes` تُعمم إلى `probe/challenge` حسب `PolicyCapabilities`؛ لا تغيير سلوك القائم بلا اختبارات انحدار مطابقة.

## 6. محرك الأنشطة التفاعلية (Activity Engine)

عقد موحد لكل نوع نشاط (مستقبليًا):

```ts
type ActivityContract = {
  type: string;                 // multiple_choice | fill_blanks | drag_drop | matching | ...
  schemaVersion: string;
  capabilities: ('offline'|'scored'|'assisted'|'accessible'|'ai_gradable'|'media')[];
  renderSpec: object;           // بيانات العرض من المحتوى، بلا منطق تقييم
  evaluate(input: ActivityAttempt, spec: ActivitySpec): EvaluationReceipt;
  a11y: {keyboard: boolean; screenReader: boolean; textAlternative: boolean};
  telemetry: {allowed: string[]; forbidden: string[]}; // لا نص حر/صوت افتراضيًا
  migration?: (oldAttempt, from, to) => ActivityAttempt;
};
```

- الأنواع: Multiple Choice، Fill Blanks، Drag/Drop، Matching، Sentence Ordering، Listening/Speaking، Handwriting، Math Expressions، Step-by-Step، Interactive Graphs، Geometry Viz، Physics Simulations، Virtual Labs، Diagrams، 2D/3D Models، Flashcards، Games، Stories.
- **فصل:** `ActivityDefinition` (محتوى/spec) عن `ActivityRenderer` (واجهة/Web Components/React لاحقًا) عن `Evaluator` (خلفية/محلي) عن `ScoringPolicy` (سياسة المادة). النشاط المعقد (محاكاة/مختبر) يعزل في iframe/Worker بحذر أمان وأداء وترخيص.
- **التنفيذ المحلي:** Evaluators بسيطة تعمل client-side دون شبكة؛ المعقدة/غير الموثوقة على الخادم عند توفره؛ نتائج غير حاسمة = `needs review` لا صفر.
- **التقييم:** `EvaluationReceipt` يحمل `score|null`, `support`, `errorCode`, `confidence`, `requiresReview`, `evidenceRefs`؛ لا تحويل نص/صوت خام إلى حكم نهائي بلا مراجعة عند الحاجة.
- **الاختبار:** golden fixtures لكل نوع + عزل الأنواع الجديدة عن النواة + اختبارات وصول وRTL/LTR.

## 7. واجهة API والواجهة الأمامية (PWA)

- **Frontend:** الانتقال التدريجي من `web/` الإجرائي إلى TypeScript + Web Components/إطار خفيف (قرار لاحق) مع Design System موحد؛ لا إعادة كتابة شاملة بلا مبرر. استخراج المحرك المنطقي من `web/play4.js` إلى وحدات؛ فصل Data Access عن العرض؛ `previewStore` يبقى عزل demo.
- **PWA/Offline-first:** Service Worker/IndexedDB/حزم محتوى محلية، طابور مزامنة، حالة «محفوظ محليًا/متزامن»، تعارض ظاهر لا دمج صامت؛ لا يعتمد الأساس على AI/شبكة.
- **API Gateway:** AuthZ/AuthN، tenant context، rate limiting، idempotency، تدفق أحداث/دفعات؛ WebSocket/SSE لاحقًا للتحديثات لا كأساس.
- **العقود مع الواجهة:** لا تصل صلاحيات/مفاتيح إدارة للمتصفح؛ لا تصل بيانات طفل خام إلى لوحة محتوى؛ لا تُعرض إجابات صحيحة قبل المحاولة.
- **المنصات:** responsive web/PWA أولًا؛ تغليف Capacitor/Tauri/متجر عند حاجة موثقة؛ نفس عقود الـ API/التصميم؛ اختلاف إدخال/ملفات/إشعارات في Adapters.

## 8. أمان وخصوصية وامتثال معماري

- **Tenant isolation:** `tenantId` في كل صف/استعلام + سياسة RLS (Postgres) + اختبار اختراق/عزل آلي؛ لا استعلام عابر tenants.
- **الأدوار:** RBAC + ABAC خفيف (صف/مدرسة/طفل)؛ مبدأ أقل صلاحية؛ Creator/Reviewer لا يريان سجلات أطفال؛ Platform Admin/Super Admin بأقل عدد وبلا محتوى خام افتراضيًا.
- **مصادقة:** جلسات آمنة، كلمات مرور hashed (Argon2/bcrypt)، MFA للبالغين/الإداريين، استعادة حساب آمنة، لا تخزين أسرار في الواجهة/المستودع.
- **البيانات:** تصنيف (عام/شخصي/طفل حساس/مالي/سري)؛ تشفير أثناء النقل (TLS) وفي الراحة عند السحابة لاحقًا؛ سجلات تدقيق وصول/تصدير/حذف؛ سياسة احتفاظ لكل فئة؛ نسخ احتياطي مشفر ومستقل وتجربة استعادة دورية.
- **الطفل:** حسابات طفل بموافقة ولي الأمر، بريد/هاتف غير ضروري للأطفال، لا إعلانات/تتبع، لا تسجيل صوت دائم، حدود AI صارمة (§AI).
- **الفوترة:** لا تخزن بطاقات على خادمك؛ tokenization عبر مزود دفع؛ فصل بيانات الفوترة عن بيانات التعلم.
- **امتثال:** COPPA/GDPR/القانون المحلي تُقيّم مع مختص قبل الإطلاق؛ إمكانية تصدير/حذف/نقل؛ DPA مع المزودين لاحقًا.

## 9. التطوير والصيانة

- **المستودع:** قد ننتقل إلى monorepo تدريجيًا (`apps/`, `packages/`) دون تفكيك التاريخ؛ إبقاء `p2/` كأساس مُختبر مع adapters.
- **الجودة:** CI موحدم (Node/Python/متصفحات) → اختبارات وحدة/عقود/تكامل/E2E/أمان/أداء؛ منع الدمج عند فشل حرج؛ تقرير تغطية للمناطق الحرجة (learning/replay/auth/payments) لا كهدف أعمى.
- **الأنماط:** TypeScript للواجهة/الخلفية الجديدة؛ قواعد lint/format؛ مراجعات كود؛ اختبارات حتمية للوقت/العشوائية (Clock/ID injection).
- **ADRs:** قالب في `docs/adr/` لاحقًا (الحالة، السياق، البدائل، القرار، العواقب، تاريخ المراجعة)؛ القرارات الأولى المقترحة:
  - ADR-01: Modular Monolith + قواعد تبعية.
  - ADR-02: أحداث append-only للمتعلمين + إسقاطات.
  - ADR-03: سياسات مواد قابلة للتسجيل (`PolicyPlugin`).
  - ADR-04: PostgreSQL + Object Storage كمرشح سحابي مع محولات قابلة للاستبدال.
  - ADR-05: عقود API/JSON Schema مركزية.
  - ADR-06: AI Gateway مع RAG/حدود ومزودين قابلين للاستبدال.
  - ADR-07: Billing منفصل عن التقدم ومزود دفع قابل للاستبدال.
- **دليل المطور الجديد:** خريطة `docs/README.md` (لاحقًا)، تدفق حدث واحد من المحتوى→العرض→التقييم→الحفظ→التقرير، اختبارات اصطناعية، أوامر تحقق، قواعد الخصوصية، وكيفية إضافة مادة/نشاط عبر سياسة وعقد لا عبر تعديل النواة.

## 10. الفجوات والديون التقنية مرتبة بالأثر

| # | الدين/الفجوة | الأثر | المعالجة المقترحة | التوقيت |
|---|---|---|---|---|
| T1 | ربط track/language في `day/planner/checks/learning` | يمنع تجاوز اللغات بسهولة | استخراج `PolicyPlugin` + capabilities؛ اختبارات انحدار P2 كاملة | المرحلة 03/04 (بعد B/C) |
| T2 | لا فصل نواة/مخازن/API صريح | صعوبة اختبار السحابة والتبديل | Ports/Adapters تدريجية حول `p2` دون كسر | 03 |
| T3 | `web/` إجرائي ضخم وتكرار منطق | صيانة/توسيع مكلف | استخراج وحدات/مكوّنات TypeScript تدريجيًا + Design System | 06 (وبعض التيسير مبكرًا) |
| T4 | محركان للتخزين (legacy + segments) | تعقيد/تضاعف | تثبيت segments كمسار رئيسي، legacy كموائم قراءة/هجرة فقط | 03 |
| T5 | لا محتوى مجرد/CMS/ترخيص | لا توسع مواد/لغات | مخطط المحتوى + مُصادقة حزم + CMS | 04–05 |
| T6 | لا CI/CD موحد ولا package/lock | خطر انحدار | CI موحد + بيئات + أسرار | 03 |
| T7 | CRC/checksum ليس مصادقة ولا تشفير | تلاعب/سرية | توقيع/تشفير حاوية النسخ لاحقًا؛ TLS وهوية سحابية | 03 |
| T8 | غياب حسابات/مزامنة/تعارض | لا استخدام متعدد الأجهزة | Identity + Sync + outbox/idempotency | 03 |
| T9 | لا AI Gateway/تقييم/حدود | مخاطر تكلفة/خصوصية/أطفال | عقد AI منفصل مع RAG/حدود/fallback | 07–08 |
| T10 | لا فوترة/صلاحيات محتوى | لا تجارة | Billing/Entitlements مستقلة + دفع عبر البالغ | 10+ |
| T11 | اختبارات Python/CDP مرتبطة ببيئة | نقص قابلية النقل | تغليف أوامر موحدة + CI container اختياري | 03 |
| T12 | وثائق متشعبة/نسخ إصدارات | تشويش | فهرس مسؤوليات + master plan حيّ | الآن (هذه الدورة) |

**قرارات تُتخذ الآن (تخطيطًا):** Modular Monolith؛ PolicyPlugin/ContentRef عام؛ فصل Billing/AI عن نواة التعلم؛ PWA أولًا؛ PostgreSQL/Object Storage مرشحان مع محولات؛ CI/عقود/إصدارات شرط لأي عمل سحابي.
**ما يؤجل:** Microservices، Kubernetes، قاعدة مخصصة للبحث/التحليلات، تطبيقات أصلية، AI مدفوع، استضافة/دفع حقيقي، Admin متقدم، محرك محاكاة/3D متقدم، حذف legacy قبل تغطية هجرة.

## 11. البدائل والمبررات

| القرار | البديل المرفوض | لماذا |
|---|---|---|
| Modular Monolith | Microservices من الآن | تعقيد نشر/شبكة/معاملات/مراقبة بلا حجم يبرره؛ يبطئ التعلّم والصيانة |
| سجل أحداث + إسقاطات | تحديث حالة مباشر فقط | يفقد التدقيق/إعادة الحساب/الاستعادة التي بُني عليها P2 |
| PolicyPlugin للمواد | شروط `if subject` في النواة | يخلط المواد بالنواة ويعقّد كل إضافة؛ يخالف قابلية الصيانة |
| PWA أولًا | تطبيقات أصلية لكل منصة | تكلفة/إصدارات أعلى؛ PWA يخدم Android/Windows/ماك/Linux/متصفحات ثم يضيف تغليفًا عند الحاجة |
| مزودان محتملان DB+Storage مع Ports | ربط عميق بمزود واحد | تجنب Vendor lock-in وقابلية نقل؛ التكلفة تُقاس قبل الالتزام |
| AI Gateway منفصل | استدعاءات AI متفرقة في الواجهة | يمنع تسريب المفاتيح/التحكم بالتكلفة/الحدود/الأطفال |

**معايير قبول المعمارية:** مراجعة ADR؛ اختبارات عقد وحدات (لا استيراد محظور)؛ إضافة مادة/نوع نشاط تجريبي دون تعديل نواة؛ هجرة مخطط ناجحة مع رجوع؛ عزل tenant مثبت؛ تصدير/استعادة مكافئ؛ نشر CI/SBOM/أسرار بلا تسريب؛ واجهة API موثقة.
