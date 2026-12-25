'use strict';
// Presentation only. No text input, attempts, scores, clocks or storage.
window.rahGuide=(()=>{
 const root=$('#companion'),body=$('#buddyBody'),text=$('#buddyText');
 const tips={
  word:['انظر إلى الكلمة، ثم غطِّ معناها وحاول تذكّره.','انطق الكلمة ببطء ثم جرّبها في جملة قصيرة.'],
  hanzi:['انظر إلى شكل الرمز قبل أن تقرأ نطقه.','غطِّ سطر النطق. هل تتذكّر صوت الرمز ومعناه؟'],
  dialogue:['جرّب الردّ بطريقتك قبل كشف المثال.','قد يكون للسؤال أكثر من ردّ مناسب. قارن المعنى.'],
  recall:['اختر مجموعة صغيرة وابدأ بأربع بطاقات.','بعد الكلمات، جرّب ملء الفراغ في جملة.'],
  gap:['اقرأ الجملة كاملة وتخيّل الكلمة الناقصة.','اقرأ معنى الجملة ثم حاول مرة أخرى قبل الكشف.'],
  retrieve:['خذ لحظة لتقول الكلمة في ذهنك.','تخيّل شيئًا يذكّرك بالمعنى، ثم قارن.'],
  compare:['قارن ما تذكّرته بالمثال. لا توجد نقاط هنا.','اقرأ الجملة مرة أخرى مع الكلمة في مكانها.'],
  reflection:['اختر كلمة واحدة لتستخدمها غدًا.','جرّب جملة من عندك، ولو كانت قصيرة.'],
  dictate:['استمع ثم اكتب. راجع أول حرف وآخر حرف.','جرّب الاستماع ببطء قبل طلب التلميح.'],
  pinyin:['حاول كتابة الرمز أو حروف النطق. لا نفحص النغمات هنا.','بعد الإجابة، قارن الرمز بسطر النطق.'],
  hint:['استخدم التلميح لتكمل بنفسك.','في المرة القادمة حاول قبل طلب التلميح.'],
  written:['أحسنت الكتابة! اقرأ ما كتبت مرة أخرى.','غطِّ الكلمة ثم جرّب كتابتها من الذاكرة.','clap','win'],
  romanized:['تطابقت حروف النطق. لم نفحص النغمات.','انظر إلى الرمز وحاول تذكّر نغمته.','clap','win'],
  rewrite:['قارن ما كتبت بالمثال. أين يختلفان؟','جرّب كتابة الكلمة مرة أخرى على ورقة.','nod','warm'],
  pairs:['اختر بطاقة، ثم ابحث عن معناها في العمود الآخر.','ابدأ بزوج تعرفه، واترك الأصعب للنهاية.'],
  pairWin:['وجدت زوجًا! جرّب الآن بطاقة أخرى.','قل الكلمة ومعناها في ذهنك.','clap','win'],
  pairRetry:['جرّب ربط الكلمة بصورة في ذهنك.','انظر إلى البطاقات الباقية واختر زوجًا مختلفًا.','nod','warm'],
  build:['ابدأ بما يأتي أولًا في الجملة، من اليسار.','ركّب جزءًا صغيرًا ثم اقرأه قبل أن تواصل.'],
  reorder:['اضغط كلمة لإرجاعها، ثم جرّب مكانًا آخر.','قارن ترتيب الكلمات بما تسمعه أو جرّب التلميح.','nod','warm'],
  sentence:['أحسنت ترتيب الكلمات! اقرأ الجملة كاملة.','جرّب قول الجملة دون النظر إليها.','clap','win'],
  story:['ابحث في القصة عن جملة تؤيّد اختيارك.','تتبّع الشخصيات: من فعل ماذا؟'],
  library:['اختر قصة يلفت عنوانها انتباهك.','توقّع ما سيحدث من العنوان، ثم قارن توقّعك بالقصة.'],
  readWin:['أحسنت! أيّ عبارة في القصة دلّتك على الإجابة؟','حاول أن تروي هذا الجزء بكلماتك.','clap','win'],
  readAgain:['لنعد إلى القصة. أين وردت هذه الفكرة؟','اقرأ السطر السابق أيضًا، فقد يوضّح المعنى.','nod','warm'],
  letters:['قارن الحرف الكبير بالصغير. ما الذي تغيّر؟','تتبّع الحرف على اللوحة أو ارسمه على ورقة.'],
  tones:['اختر نغمة أخرى وقارن كيف يتغيّر الصوت.','تتبّع بيدك صعود الصوت أو هبوطه وأنت تستمع.'],
  exam:['اقرأ المطلوب في كل سؤال؛ نوع السؤال يتغيّر.','خذ وقتك في مقارنة البدائل قبل أن تختار.'],
  complete:['أحسنت متابعة التدريب! خذ استراحة إن أحببت.','ما الشيء الذي تريد تذكّره غدًا؟','clap','win'],
  practiceMore:['اختر شيئًا واحدًا لمراجعته. لا حاجة للعجلة.','يمكنك أخذ استراحة والعودة لاحقًا.','nod','warm'],
  question:['قبل أن تختار، جرّب تذكّر الإجابة من دون النظر إلى الخيارات.','اقرأ كل خيار بهدوء قبل أن تقرّر.'],
  listen:['استمع أوّلًا، ثم اختر المعنى.','إذا تعذّر الصوت، استخدم زر عرض الكلمة.'],
  revealed:['اقرأ الكلمة الآن، ثم حاول من دون عرضها في جولة لاحقة.','غطِّ الكلمة بيدك وجرّب تذكّرها.'],
  correct:['اختيار صحيح! جرّب أن تقولها في جملة.','غدًا، جرّب الإجابة من دون خيارات.','clap','win'],
  reviewed:['أحسنت في التدريب! جرّبها لاحقًا بلا مساعدة.','بعد قليل، غطِّ الإجابة وحاول تذكّرها.','clap','win'],
  retry:['لا بأس. قارن اختيارك بالصواب، ما الفرق بينهما؟','جرّب تذكّر المعنى قبل أن تراه في المراجعة.','nod','warm'],
  resume:['عدنا إلى التصحيح. اقرأه ثم تابع من هنا.','لا تحتاج إلى إعادة الإجابة عن هذا السؤال.'],
  practice:['خذ وقتك. ما أول خطوة ستجرّبها؟','إذا احتجت إلى راحة، توقّف قليلًا ثم عُد.'],
  home:['لنبدأ بخطوة صغيرة. اختر درسًا من خريطة الرحلة.','جرّب المراجعة قبل أن تفتح درسًا جديدًا.','wave'],
  pendingQuestion:['اختر «تابع الاختبار» للعودة إلى سؤالك.','يبقى السؤال هنا ما دامت الصفحة مفتوحة دون تحديث.'],
  pendingFeedback:['اختر «تابع التصحيح» لتراجع إجابتك.','يمكنك قراءة التصحيح دون الإجابة مرة أخرى.'],
  dictionary:['ابحث بالكلمة أو بمعناها بالعربية.','اختر درسًا واحدًا لتضييق البحث.'],
  games:['جرّب «تذكّر ثم قارن» إذا أردت التدرّب بلا خيارات.','إذا وجدت كلمة صعبة، جرّب مراجعة الأخطاء.'],
  awards:['النجوم للتدريب. جرّب غدًا تذكّر كلمة دون خيارات.','افتح تقرير تقدّمي لترى خطوتك التالية في كل لغة.']
 };
 const next=$('#buddyNext'),motion=$('#buddyMotion'),fold=$('#buddyFold'),announce=$('#buddyAnnounce');
 const preference='(prefers-reduced-motion: reduce)';
 const systemQuiet=()=>!!window.matchMedia?.(preference)?.matches;
 let paused=false,folded=false,tipIndex=0;
 const quiet=()=>paused||systemQuiet();
 const attr=(el,key,value)=>el.setAttribute?.(key,String(value));
 function stop(){root.dataset.motion='still'}
 function sync(){
  const reduced=systemQuiet(),silent=paused||reduced;
  root.dataset.quiet=String(silent);root.dataset.folded=String(folded);
  body.hidden=folded;
  attr(fold,'aria-expanded',!folded);attr(fold,'aria-label',fold.title=folded?'إظهار رحّال':'إخفاء رحّال');
  fold.textContent=folded?'إظهار رحّال':'×';
  attr(motion,'aria-pressed',silent);attr(motion,'aria-disabled',reduced);
  motion.title=reduced?'الحركة متوقفة حسب إعداد الجهاز':paused?'تشغيل حركة رحّال':'إيقاف حركة رحّال';
  attr(motion,'aria-label',reduced?motion.title:'إيقاف حركة رحّال');
  motion.textContent=reduced?'ثابت':silent?'▷':'Ⅱ';
  if(silent||folded)stop()
 }
 function react(action){
  const repeat=action&&root.dataset.motion===action;
  stop();
  if(!action||folded||quiet()||document.hidden)return;
  if(repeat)void root.offsetWidth; // Restart a short gesture on a new matching pair.
  root.dataset.motion=action
 }
 function show(key){
  const scene=Object.hasOwn(tips,key)?key:'practice';
  const [message,,action,tone]=tips[scene];
  tipIndex=0;announce.textContent='';
  root.dataset.scene=scene;root.dataset.tone=tone||'guide';
  text.textContent=message;react(action)
 }
 next.onclick=()=>{
  if(folded)return;
  tipIndex=1-tipIndex;
  text.textContent=tips[root.dataset.scene][tipIndex];
  announce.textContent=text.textContent;react('nod')
 };
 function motionStatus(){
  sync();
  // The V1 finish screen may already have started a burst outside this panel.
  if(quiet())document.querySelectorAll?.('.burst').forEach(el=>{el.hidden=true});
  announce.textContent=folded?'':systemQuiet()?'الحركة متوقفة حسب إعداد الجهاز.':paused?'توقّفت حركة رحّال.':'عادت حركة رحّال.'
 }
 motion.onclick=()=>{
  if(!systemQuiet())paused=!paused;
  motionStatus()
 };
 fold.onclick=()=>{folded=!folded;stop();sync();announce.textContent=folded?'':text.textContent};
 window.matchMedia?.(preference)?.addEventListener?.('change',motionStatus);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 sync();
 function enter(scene){
  // Move the same controls, never trap focus or cover an answer.
  const anchor=$('#app .choices, #app .hero, #app .pairs, #app .heading, #app #tokens, #app #myWord, #app .recallIntro, #app #result, #app .letters, #app .reply, #app .libraryIntro');
  if(anchor?.after)(anchor.closest('form')||anchor).after(root);
  else ($('#app .box')||$('#app')).append?.(root);
  root.hidden=false;show(scene)
 }
 return Object.freeze({enter,show,quiet});
})();
