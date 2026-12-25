const stage=()=>d.stage??Math.floor((d.bookmark?.[0]||0)/12);
const subjects=(s=stage())=>units.slice(s*12,s*12+12);
const stagePool=()=>subjects().flatMap(u=>u.words);
const getLine=(r,l=L)=>l===2?r[2].replaceAll(' ',''):r[l];
const choice=(arr)=>arr[Math.floor(Math.random()*arr.length)];
const examples=i=>[talks[i],replies[i]||scenes[i]];
const timeNow=()=>Date.now();
const dueWords=()=>words.filter((w,i)=>d[w[1]]===1||d.reviews?.[i]?.due<=timeNow());
function scheduleWord(w,ok){
 let k=words.indexOf(w);d.reviews??={};let old=d.reviews[k],n=ok?Math.min(5,(old?.n||0)+(!old||!old.n||timeNow()>=old.due?1:0)):0;
 if(ok&&old?.n&&old.due>timeNow())return;
 d.reviews[k]={n,due:timeNow()+[0,1,3,7,14,30][n]*86400000}
}
function dailyReview(){
 let a=dueWords();if(!a.length)a=shuffle(stagePool().filter(mastered));
 startQuiz(1,-1,(a.length?a:shuffle(subjects()[0].words)).slice(0,10))
}
function stageBar(){
 return '<div class="levels" aria-label="اختر المرحلة">'+stages.map(([t],i)=>btn('<span>'+(passed(i)?'✓':i+1)+'</span><strong>'+t+'</strong>','selectLevel('+i+')',stage()===i?'active':'')).join('')+'</div>'
}
// حساب التقدّم من سجل واحد، دون تبديل لغة الواجهة أو الكتابة في التخزين.
function stageProgress(record,i){
 const lessons=subjects(i),books=[2*i,2*i+1];
 const pending=lessons.filter(u=>!lessonComplete(record,u));
 const unread=books.filter(k=>record.read?.[k]!==3);
 const grade=record.exams?.[i];
 return {lessons:lessons.length-pending.length,stories:books.length-unread.length,
  grade:Number.isInteger(grade)?grade:null,lesson:pending[0],story:unread[0],
  passed:grade>=12&&!pending.length&&!unread.length};
}
function passed(i){return stageProgress(d,i).passed}
function nextStep(record,rows){
 const i=rows.findIndex(r=>!r.passed);
 if(i<0)return 'راجع كلماتك لتثبيت ما تعلّمت.';
 const {lesson,story,grade}=rows[i];
 if(lesson){
  const action=lesson.words.every(w=>wordMastered(record,w))?'ركّب جملة درس':'أكمل درس';
  return `${action} «${lesson.title}».`;
 }
 const name=stages[i][0];
 if(story!=null)return `أكمل القصة ${story%2?'الثانية':'الأولى'} في مرحلة «${name}».`;
 return `${grade==null?'ابدأ':'أعد'} اختبار مرحلة «${name}» (تحتاج إلى 12 إجابة صحيحة من 15).`;
}
function openProgress(){
 openBox('تقرير تقدّمي',`<div class="progressPanel">
  <textarea id="progressText" dir="rtl" readonly aria-label="نص تقرير تقدّمي باللغتين" aria-describedby="copyNotice"></textarea>
  <p class="dim" id="copyNotice" role="status">يمكنك تحديد النص ونسخه يدويًا. لا يُرسل التقرير تلقائيًا.</p>
  <div class="actions">${btn('نسخ التقرير','copyProgress()')}${btn('إغلاق','closeStudio()','btn pale')}</div>
 </div>`);
 $('#progressText').value=progressText();
}
async function copyProgress(){
 const field=$('#progressText'),notice=$('#copyNotice');
 try{
  await navigator.clipboard.writeText(field.value);
  notice.textContent='تم نسخ التقرير.';
 }catch{
  if(!field.isConnected)return;
  field.focus();field.select();
  notice.textContent='تعذّر النسخ التلقائي. اضغط مطوّلًا على النص واختر «تحديد الكل» ثم «نسخ»، أو اضغط Ctrl+C.';
 }
}
function progressText(){
 const sections=['تقرير تقدّمي في رحّال'+(isDemo?' · بيانات تجريبية':persistent?'':' · جلسة مؤقتة — تقدّم غير محفوظ، لا يمثل السجل الأصلي')];
 for(const [id,label] of [[1,'الإنجليزية'],[2,'الصينية']]){
  const record=user[id]??{};
  const rows=stages.map((_,i)=>stageProgress(record,i));
  const count=words.filter(w=>wordMastered(record,w)).length;
  const done=rows.reduce((n,r)=>n+r.lessons,0);
  const lines=[label,`نجوم التدريب: ${count} من ${words.length}`,
   'تشمل الاختيار والتدريب بمساعدة أو بعد التصحيح.',
   'التذكّر المستقل بعد فاصل: غير مقاس',
   `أخطاء تحتاج إلى مراجعة: ${words.filter(w=>record[w[1]]===1).length}`,
   `الدروس المكتملة: ${done} من ${units.length}`,
   `المراحل المجتازة: ${rows.filter(r=>r.passed).length} من ${rows.length}`,
   `الخطوة التالية: ${nextStep(record,rows)}`];
  rows.forEach((r,i)=>{
   const result=r.grade==null?'لم يُختبر':`${r.grade} من 15`;
   lines.push('',`• ${stages[i][0]}${r.passed?' — مجتازة':''}`,
    `الدروس: ${r.lessons} من 12 · القصص: ${r.stories} من 2 · أفضل اختبار: ${result}`);
  });
  sections.push(lines.join('\n'));
 }
 return sections.join('\n\n');
}
function selectLevel(i){d.stage=i;save();go(page===2?2:0)}
function home(top){
 const s=stage(),u=subjects(),n=u.filter(complete).length,books=[s*2,s*2+1],storyNext=books.find(k=>d.read?.[k]!==3);
 let i=d.bookmark?.[0];
 if(i==null||Math.floor(i/12)!==s||(complete(units[i])&&!pendingLesson(i))){
  i=u.find(x=>pendingLesson(x.i))?.i??u.find(x=>!complete(x))?.i;
 }
 const pending=pendingLesson(i);
 const [action,label]=pending?['resumeLesson('+i+')',(pending.selected===null?'تابع الاختبار':'تابع التصحيح')+' · '+(pending.position+1)+' / '+pending.deck.length]:
  i!=null&&units[i].words.every(mastered)?['build('+i+',true)','ركّب الجملة']:
  i!=null?['learn('+i+')',d.bookmark?.[0]===i?(d.bookmark[1]===units[i].words.length?'العودة إلى الحوار':'أكمل الدرس'):score()?'تابع رحلتي':'ابدأ المغامرة']:
  storyNext!=null?['readStory('+storyNext+')','افتح القصة']:
  !passed(s)?['exam()','ابدأ الاختبار']:
  s<4?['selectLevel('+(s+1)+')','المرحلة التالية']:['go(3)','شاهد إنجازاتك'];
 let banner='<section class="hero stage'+s+'"><div class="eyeline">المرحلة '+(s+1)+' من 5　·　'+n+' / 12 درسًا</div><h1>'+stages[s][0]+'</h1><p>'+stages[s][1]+'</p>'+btn(label+icon('left'),action,'btn sun')+'</section>';
 let cards=u.map((x,k)=>{
 let cnt=x.words.filter(mastered).length,done=complete(x),pause=pendingLesson(x.i),badge=pause?(pause.selected===null?'تابع الاختبار':'تابع التصحيح')+' · '+(pause.position+1)+' / '+pause.deck.length:done?'مكتمل ✓':cnt===x.words.length?'ركّب الجملة':x.i===i?'درس اليوم':cnt+' / '+x.words.length+' نجوم';
 return btn((x.emoji?'<span class="em art'+k%4+'">'+x.emoji+'</span>':pic(k))+'<span class="detail"><small>درس '+(x.i+1)+'</small><h3>'+x.title+'</h3><small>'+badge+'</small>'+bar(cnt+Number(!!d.built?.[x.i]),x.words.length+1)+'</span>'+icon('left','arrow'),pause?'resumeLesson('+x.i+')':!done&&cnt===x.words.length?'build('+x.i+',true)':'learn('+x.i+')','card'+(i===x.i?' current':''))}).join('');
 let tasks=[['🎙️','استوديو النطق','speechRound()'],['⏳',dueWords().length?'مستحق للمراجعة · '+dueWords().length:'مراجعة سريعة','dailyReview()'],['📚','نادي القصص','library()'],['🎓','اختبار المرحلة','exam()'],['✍️',L===1?'الحروف':'النغمات','basics(0)']];
 render(top+stageBar()+banner+'<section class="jump">'+tasks.map(([ic,t,a])=>btn('<span>'+ic+'</span>'+t,a,'')).join('')+'</section>'+heading('دروس المرحلة',n+' من 12 مكتملة')+'<div class="grid">'+cards+'</div>'+heading('اقرأ واكتشف','قصّتان لكل مرحلة','book')+'<div class="two">'+books.map(storyCard).join('')+'</div>'+btn('كيف أتقدّم في رحّال؟','how()','link'),
  !pending?'home':pending.selected===null?'pendingQuestion':'pendingFeedback')
}
function how(){
 render('<div class="lesson">'+back('دليل الرحلة')+'<section class="box guide"><h2>خطوات صغيرة كل يوم</h2><p>قبل أن تبدأ، جرّب «استوديو النطق» واضغط على زر إعدادات الصوت لاختيار القارئ والسرعة. تدرّب بإذن وليّ أمرك على الكلمات فقط. قد تحتاج خدمات الصوت إلى الإنترنت.</p><p>١. ابدأ بخمس دقائق للمراجعة. تعود الكلمات بعد يوم، ثم ٣ و٧ و١٤ و٣٠ يومًا بعد الإجابات الصحيحة. النجوم للتدريب وليست قياسًا للتذكّر المستقل.</p><p>٢. خذ درسًا واحدًا. استمع وكرّر، ثم غطّ الترجمة وأجب عن سؤال الحوار بصوتك.</p><p>٣. أجب عن الكلمات وركّب الجملة لإكمال الدرس. جرب الإملاء من الألعاب.</p><p>٤. بعد كل ستة دروس اقرأ قصة. حاول الإجابة قبل فتح الترجمة.</p><p>٥. أكمل ١٢ درسًا وأجب عن أسئلة القصتين وأحرز ١٢ من ١٥ في الاختبار لتحصل على علامة المرحلة. جميع المراحل متاحة للتجربة.</p><p>اختر الإنجليزية أو الصينية من أعلى الصفحة. لكل لغة تقدّمها الخاص على هذا الجهاز.</p>'+btn('فهمت','go(0)')+'</section></div>')
}
function learn(i,j=d.bookmark?.[0]===i?d.bookmark[1]:0){
 if(pendingLesson(i))return resumeLesson(i);
 let u=units[i],len=u.words.length;
 d.stage=Math.floor(i/12);d.bookmark=[i,j];save();unit=i;position=j;
 if(j===len)return conversation(i);
 const w=u.words[j];activeSound=w[L];
 board(u.title,j,len+1,'<div class="symbol">'+pictures[words.indexOf(w)]+'</div><small>استمع وردّد ثم حاول من الذاكرة</small>'+target(w)+'<h2>'+w[0]+'</h2>'+audio('practice(words['+words.indexOf(w)+'])')+'<hr class="rule"><div class="actions">'+(j?btn('السابق','learn(unit,position-1)','btn pale'):'')+btn((j===len-1?'وقت الحوار':'التالي')+icon('left'),'learn(unit,position+1)')+'</div>'+btn('أعرف الكلمات · انتقل للحوار','learn(unit,units[unit].words.length)','link'),L===2?'hanzi':'word')
}
function utterance(row,idx,actor){
 return '<article class="speech"><div class="line"><small>'+actor+'</small><div class="rowtools">'+speakButton('practiceLine('+idx+')','mini')+btn(icon('sound')+'استمع','speakRow('+idx+')','link')+'</div></div><div class="spoken" dir="ltr">'+getLine(row)+'</div><details><summary>'+(L===2?'النطق والمعنى':'المعنى بالعربية')+'</summary>'+(L===2?'<p dir="ltr" class="pin">'+row[3]+'</p>':'')+'<p>'+row[0]+'</p></details></article>'
}
let speechRows;
function speakRow(i){say(getLine(speechRows[i]))}
function conversation(i){
 speechRows=examples(i);let demo=replies[i];if(demo)speechRows.push(scenes[i]);
 render('<div class="lesson">'+back(units[i].title)+'<section class="box"><h2>دورك في الحوار</h2><p class="dim">اسمع السؤال، وحاول الإجابة بصوتك قبل كشف الردّ.</p>'+utterance(speechRows[0],0,'السؤال')+'<details class="reply"><summary>اكشف الردّ وقارن إجابتك</summary>'+utterance(speechRows[1],1,'جواب مقترح')+'</details>'+(demo?utterance(scenes[i],2,'جملة إضافية'):'')+'<div class="coach"><b>💡 سرّ الجملة</b><p>'+notes[i][L-1]+'</p></div><small class="roundNote">يمكن متابعة الاختبار في هذه الصفحة فقط. بعد تحديث الصفحة أو إغلاقها يبدأ من جديد.</small><div class="actions">'+btn('السابق','learn(unit,position-1)','btn pale')+btn('ابدأ الاختبار','startQuiz(1,unit)')+'</div></section></div>','dialogue')
}
const unstarred=i=>units[i].words.filter(w=>!mastered(w));
function unitDone(i){
 // A different round may have changed a star while this lesson was paused.
 if(unstarred(i).length)return finish('بقيت كلمات تحتاج إلى تدريب',btn('راجع كلمات الدرس',`startQuiz(1,${i},unstarred(${i}))`),false);
 if(d.bookmark?.[0]===i){delete d.bookmark;save()}
 if(!d.built?.[i])return build(i,true);
 let end=(i+1)%6===0,k=Math.floor(i/6);
 finish('أكملت درس «'+units[i].title+'»',end?btn('اقرأ قصّة','readStory('+k+')'):btn('الدرس التالي','learn('+(i+1)+')'))
}
function storyCard(k){return btn('<span class="cover bg'+Math.floor(k/2)+'"></span><span class="detail"><small>بعد الدرس '+(k+1)*6+'</small><h3>'+stories[k].title+'</h3><small>'+(d.read?.[k]||0)+' / 3 إجابات صحيحة</small></span>','readStory('+k+')','card tale')}
function library(){render(back('نادي القصص')+'<p class="libraryIntro">اختر قصة من أي مرحلة. استمع إليها ثم حاول فهمها دون ترجمة.</p><div class="two">'+stories.map((_,k)=>storyCard(k)).join('')+'</div>','library')}
let storyIndex,storyAnswers;
function readStory(k){
 storyIndex=k;storyAnswers=[];const s=stories[k];speechRows=s.lines;activeSound=s.lines.map(r=>getLine(r)).join(' ');
 render('<div class="lesson">'+back('نادي القصص','library()')+'<section class="box"><div class="storyCover bg'+Math.floor(k/2)+'"></div><h2>'+s.title+'</h2>'+audio()+s.lines.map((r,i)=>utterance(r,i,'المقطع '+(i+1))).join('')+'<hr class="rule"><h3>هل فهمت القصة؟</h3>'+s.qs.map(([t,...a],j)=>'<section class="test" id="sq'+j+'"><p>'+t+'</p><div class="actions">'+shuffle(a.map((v,n)=>btn(v,'storyAnswer('+j+','+n+',this)','audio'+(n?'':' right')))).join('')+'</div><div role="status"></div></section>').join('')+'<div id="result" role="status"></div><div class="coach"><h3>دورك أنت</h3>'+s.task+'<p class="dim">قلها بصوتك أو اكتبها هنا. راجعها بنفسك مع أحد أفراد أسرتك. لا تكتب معلومات شخصية.</p><textarea id="writing" dir="ltr" maxlength="900" placeholder="…" aria-label="مسودتي" oninput="journal()"></textarea>'+btn('اسمع ما كتبت','say(document.getElementById(\'writing\').value)','audio')+'<small> تُحفظ المسودة هنا فقط. عند تشغيل القراءة، قد يستخدم صوت الجهاز خدمة عبر الإنترنت.</small></div></section></div>','story');
 $('#writing').value=d.drafts?.[k]||''
}
function journal(){d.drafts??={};d.drafts[storyIndex]=$('#writing').value;save()}
function storyAnswer(j,n,b){
 if(storyAnswers[j]!==undefined||b.disabled)return;
 let el=$('#sq'+j);el.querySelectorAll('button').forEach(e=>e.disabled=true);el.querySelector('.right').classList.add('good');if(n)b.classList.add('bad');
 storyAnswers[j]=n===0;
 $('#sq'+j+' [role="status"]').textContent=n===0?'إجابة صحيحة':'الصواب: '+el.querySelector('.right').textContent;
 if(storyAnswers.filter(a=>a!==undefined).length<3){
  window.rahGuide?.show(n===0?'readWin':'readAgain');
  const next=[0,1,2].find(k=>storyAnswers[k]===undefined);
  return focusHere('#sq'+next+' p',true)
 }
 let ok=storyAnswers.filter(Boolean).length,k=storyIndex;d.read??={};d.read[k]=Math.max(ok,d.read[k]||0);save();
 $('#result').innerHTML='<h3>'+ok+' من 3</h3>'+btn(ok<3?'جرّب مرّة أخرى':k%2?'اختبار المرحلة':'الدرس التالي',ok<3?'readStory(storyIndex)':k%2?'exam('+Math.floor(k/2)+')':'learn('+((k+1)*6)+')');window.rahGuide?.show(ok===3?'complete':'practiceMore');focusHere('#result button');if(ok===3)cheer()
}
function report(){return '<div class="box guide"><h3>سجلّ المراحل</h3>'+stages.map(([name],i)=>'<section class="test"><div class="line"><b>'+name+(passed(i)?' 🏅':'')+'</b><small>أفضل اختبار '+(d.exams?.[i]??'—')+' / 15</small></div>'+bar(subjects(i).filter(complete).length,12)+'<div class="line"><small>'+subjects(i).filter(complete).length+' درسًا · '+[2*i,2*i+1].filter(k=>d.read?.[k]===3).length+' من قصّتين</small>'+btn('افتح المرحلة','d.stage='+i+';save();go(0)','link')+'</div></section>').join('')+btn('دليل الرحلة','how()','link')+'</div>'}
let testDeck,testN,testScore,testStage,missed,examItem;
function exam(s=stage()){
 testStage=s;d.stage=s;save();testN=0;testScore=0;missed=[];
 const group=shuffle(subjects(s));
 testDeck=group.map(({i,words:a},j)=>({i,kind:j%4,w:choice(a)})).concat(group.slice(0,3).map(({i})=>({kind:4,i})));
 askExam()
}
function askExam(){
 let {kind,i,w}=testDeck[testN],q,answers,correct,questionText,explain,list=subjects(testStage).map(u=>u.i);
 if(kind<3){
  q=['ما معنى هذه الكلمة؟','اختر الترجمة','استمع واختر المعنى'][kind];
  activeSound=w[L];correct=w[kind===1?L:0];answers=wordOptions(w,kind===1?L:0,kind===2).filter(r=>r!==w).map(r=>r[kind===1?L:0]);
  questionText=kind===2?'<div id="examReveal">'+btn('عرض الكلمة إن تعذّر الصوت','showExamText()','link')+'</div>':kind===1?'<h2>'+w[0]+'</h2>':target(w);
  explain=w[0]+' · '+w[L];
 }else{
  let r=kind===3?talks[i]:scenes[i];activeSound=getLine(r);
  q=kind===3?'اختر الردّ الأنسب':'ما معنى الجملة؟';
  let get=k=>kind===3?getLine(examples(k)[1]):scenes[k][0];
  correct=get(i);answers=shuffle(list.filter(n=>n!==i)).slice(0,3).map(get);
  questionText='<h2 dir="ltr">'+activeSound+'</h2>';explain=r[0]+(kind===3?' ← '+examples(i)[1][0]:'');
 }
 examItem={correct,explain,w:kind<3?w:null,graded:false,revealed:false};let all=shuffle([correct,...answers]);
 let body='<p class="dim">'+q+'</p>'+questionText+(kind===1?'':audio())+'<div class="choices">'+all.map(a=>btn('<bdi>'+a+'</bdi>','gradeExam(this,'+(a===correct)+')','choice'+(a===correct?' correct':''))).join('')+'</div><div id="examResult" role="status"></div><small class="roundNote">اختبار المرحلة يبدأ من جديد إذا غادرته. يبقى أفضل اختبار مكتمل في سجلّك.</small>';
 board('اختبار المرحلة '+(testStage+1),testN,15,body,kind===2?'listen':'exam');focusHere('.box .dim',true);if(kind===2)say()
}
function showExamText(){
 if(examItem.graded||examItem.revealed||testDeck[testN].kind!==2)return;
 examItem.revealed=true;window.rahGuide?.show('revealed');$('#examReveal').innerHTML=target(examItem.w);focusHere('#examReveal',true)
}
function gradeExam(b,ok){
 if(examItem.graded||b.disabled)return;examItem.graded=true;
 if(testDeck[testN].kind===2)$('#examReveal').innerHTML=target(examItem.w);
 document.querySelectorAll('.choice').forEach(e=>e.disabled=true);$('.correct').classList.add('good');
 if(ok)testScore++;else{b.classList.add('bad');missed.push(testDeck[testN].i)}
 if(examItem.w)mark(examItem.w,ok);
 window.rahGuide?.show(!ok?'retry':examItem.revealed?'reviewed':'correct');
 $('#examResult').innerHTML='<p>'+(ok?(examItem.revealed?'اختيار صحيح بعد عرض الكلمة':'اختيار صحيح'):'الصواب: <bdi>'+examItem.correct+'</bdi>')+'</p><p>'+examItem.explain+'</p>'+btn(testN===14?'شاهد النتيجة':'التالي','nextExam()');$('#examResult').scrollIntoView({block:'nearest'});focusHere('#examResult .btn')
}
function nextExam(){
 if(!examItem.graded)return;examItem.graded=false;
 if(++testN<15)return askExam();
 d.exams??={};d.exams[testStage]=Math.max(testScore,d.exams[testStage]||0);save();
 let good=testScore>=12;
 render('<div class="lesson">'+back('نتيجة الاختبار')+'<section class="box"><div class="symbol">'+(good?'🏅':'💪')+'</div><h2>'+testScore+' من 15</h2><p>'+(good?'اجتزت اختبار المرحلة!':'حاول الوصول إلى ١٢ إجابة صحيحة.')+'</p><div class="actions">'+btn('أعد الاختبار','exam()','btn pale')+btn('سجلّ الإنجازات','go(3)')+'</div>'+(missed.length?'<hr class="rule"><h3>دروس تستحقّ المراجعة</h3><div class="actions">'+[...new Set(missed)].map(i=>btn(units[i].title,'learn('+i+',0)','audio')).join('')+'</div>':'')+'</section></div>',good?'complete':'practiceMore');if(good)cheer()
}
let writingDeck,writingN,hit;
function dictation(){
 writingDeck=shuffle(stagePool().filter(w=>L===1||!['他','她'].includes(w[2]))).slice(0,5);writingN=0;hit=0;writeOne()
}
function writeOne(){
 let w=writingDeck[writingN];activeSound=w[L];board('تحدّي الإملاء',writingN,5,'<h2>اكتب ما تسمع</h2><p class="dim">'+(L===1?'جرّب الكتابة بالإنجليزية':'استخدم الرموز الصينية أو Pinyin دون نغمات')+'</p>'+audio()+'<div class="actions">'+btn('تلميح بالعربية','textHint()','link')+'</div><p id="clue"></p><form onsubmit="checkWriting();return false"><input dir="ltr" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" required maxlength="140" class="field" id="myWord" aria-label="اكتب الكلمة" aria-describedby="clue"><button class="btn">تحقّق</button></form><div id="checked" role="status"></div>',L===2?'pinyin':'dictate');focusHere('#myWord');say()
}
function textHint(){
 if($('form').hidden)return;
 window.rahGuide?.show('hint');$('#clue').textContent=writingDeck[writingN][0];focusHere('#myWord')
}
function checkWriting(){
 if($('form').hidden)return;
 // Dictation accepts Pinyin without tone marks, not a different vowel or spelling.
 let w=writingDeck[writingN],strip=a=>a.replaceAll('’',"'").normalize('NFKC').toLowerCase().normalize('NFD')
  .replace(/[\u0300\u0301\u0302\u0304\u030C]/g,'').replace(/\s+/g,'').normalize('NFC')
  .replace(/['.,!?。，！？-]/g,''),value=strip($('#myWord').value);if(!value)return;
 let ok=(L===1&&englishParts($('#myWord').value).join(' ')===englishParts(w[1]).join(' '))||(L===2&&value===strip(w[L]))||(L===2&&value===strip(w[3]));
 if(ok)hit++;mark(w,ok);
 const pinyinMatch=ok&&L===2&&value!==strip(w[L]);
 window.rahGuide?.show(!ok?'rewrite':$('#clue').textContent?'reviewed':pinyinMatch?'romanized':'written');
 $('form').hidden=true;
 const hintButton=$('#app button[onclick="textHint()"]');if(hintButton)hintButton.hidden=true;
 $('#checked').innerHTML='<div class="feedback '+(ok?'good':'bad')+'">'+(ok?(pinyinMatch?'تطابقت حروف Pinyin. لم نفحص النغمات أو كتابة الرمز.':'إجابة صحيحة')+($('#clue').textContent?' · بعد تلميح':''):'قارن مع الإجابة الصحيحة')+target(w)+w[0]+'</div><div class="actions">'+btn(writingN<4?'التالي':'النتيجة','writingNext()')+'</div>';focusHere('#checked .btn')
}
function writingNext(){if(++writingN<5)return writeOne();finish('طابقت '+hit+' من 5 في التدريب',btn('جولة جديدة','dictation()'),hit===5)}
initStudio();$('#offline').textContent='رحّال';
go(isDemo ? 3 : 0);
