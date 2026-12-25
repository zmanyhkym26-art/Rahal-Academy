'use strict';
const $=s=>document.querySelector(s);
const shapes={
 mic:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8"/>',
 sliders:'<path d="M3 6h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="6" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
 map:'<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16"/>',
 book:'<path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/>',
 game:'<path d="M8 5h8q4 0 5 6l1 6q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-6q1-6 5-6ZM6 11h4M8 9v4m7-1h.1M18 10h.1"/>',
 cup:'<path d="M6 3h12v5q0 7-6 7T6 8zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10"/>',
 star:'<path d="M12 2l3 6.5 7 1-5 5 1 7-6-3.4-6 3.4 1-7-5-5 7-1z"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 left:'<path d="M20 12H4m7-7-7 7 7 7"/>',
 right:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
 sound:'<path d="M11 4 5 9H2v6h3l6 5zM15 8q4 4 0 8M18 4q8 8 0 16"/>',
 logo:'<circle cx="12" cy="12" r="11" fill="#1666d8" stroke="none"/><circle cx="12" cy="12" r="8.6" stroke="#6ccfff" stroke-width="1.4"/><path d="M5 19l4.9-9.1L19 5l-4.9 9.1z" fill="white" stroke="none"/><path d="M9.9 9.9 19 5l-4.9 9.1z" fill="#ffbe23" stroke="none"/><circle cx="12" cy="12" r="1.8" fill="#173869" stroke="none"/>'
};
const icon=(k,c='')=>'<svg class="'+c+'" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+shapes[k]+'</svg>';
const btn=(t,a,c='btn')=>'<button type="button" class="'+c+'" onclick="'+a+'">'+t+'</button>';
const bar=(a,b)=>'<span class="bar"><i style="width:'+Math.min(100,100*a/b)+'%"></i></span>';
const pic=i=>'<span class="pic" style="--x:'+(i%4*100/3)+'%;--y:'+Math.floor(i/4)*50+'%"></span>';
const tabs=['رحلتي','قاموسي','الألعاب','إنجازاتي'],icons=['map','book','game','cup'];
// Validation is specific to this development curriculum, not portable exports.
function validProgressV1(value){
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const inRange=(x,n)=>Number.isInteger(x)&&x>=0&&x<n;
 const keys=new Set(words.map(w=>w[1]));
 const indexed=(map,n,check)=>object(map)&&Object.entries(map).every(([i,v])=>
  String(+i)===i&&inRange(+i,n)&&check(v));
 const flag=x=>typeof x==='boolean';
 const fields={
  stage:x=>inRange(x,stages.length),
  bookmark:x=>Array.isArray(x)&&x.length===2&&inRange(x[0],units.length)&&inRange(x[1],units[x[0]].words.length+1),
  day:x=>typeof x==='string',daily:x=>Array.isArray(x)&&x.every(w=>keys.has(w)),
  built:x=>indexed(x,units.length,flag),build:flag,match:flag,
  exams:x=>indexed(x,stages.length,g=>inRange(g,16)),
  read:x=>indexed(x,stories.length,g=>inRange(g,4)),
  reviews:x=>indexed(x,words.length,r=>object(r)&&Object.keys(r).length===2&&inRange(r.n,6)&&Number.isSafeInteger(r.due)&&r.due>=0),
  drafts:x=>indexed(x,stories.length,t=>typeof t==='string'),
  said:x=>indexed(x,words.length,v=>v===1),repeatSpeech:x=>indexed(x,words.length,v=>v===1),
  speed:x=>inRange(x,3),voice:x=>typeof x==='string'
 };
 function validRecord(record){
  if(!object(record)||('day' in record&&!Array.isArray(record.daily)))return false;
  return Object.entries(record).every(([key,v])=>keys.has(key)?v===1||v===2:
   Object.hasOwn(fields,key)&&fields[key](v));
 }
 return object(value)&&Object.keys(value).length===3&&[1,2].includes(value.lang)&&
  validRecord(value[1])&&validRecord(value[2]);
}
const progressKey='rahalV1';
let user={lang:1,1:{},2:{}},persistent=true,lastSnapshot;
function pauseSaving(reason){
 persistent=false;
 const box=$('#storageWarning');
 box.hidden=false;
 box.textContent=reason+' هذه جلسة مؤقتة؛ التقدّم الجديد لن يُحفظ. لا تمسح بيانات المتصفّح. اطلب مساعدة أحد أفراد الأسرة.';
}
try{
 lastSnapshot=previewStore.getItem(progressKey);
 if(lastSnapshot!==null){
  const saved=JSON.parse(lastSnapshot);
  if(validProgressV1(saved))user=saved;
  else pauseSaving('لم نحمّل السجل لأن صيغته غير معروفة.');
 }
}catch{pauseSaving('تعذّرت قراءة سجلّ التقدّم.')}
let L=user.lang,d=user[L],page=0,noticeTimer,activeSound='',voiceList=[],stamp=0;
const today=()=>new Date().toDateString();
// Legacy V1: 2 is a practice star, never evidence of independent recall.
const wordMastered=(record,w)=>record[w[1]]===2;
const lessonComplete=(record,u)=>u.words.every(w=>wordMastered(record,w))&&!!record.built?.[u.i];
const mastered=w=>wordMastered(d,w),score=()=>words.filter(mastered).length,complete=u=>lessonComplete(d,u);
const errors=()=>words.filter(w=>d[w[1]]===1);
function save(){
 if(!persistent||isDemo)return;
 try{
  // Check before each write; this is not an atomic lock across tabs.
  if(previewStore.getItem(progressKey)!==lastSnapshot){
   pauseSaving('تغيّر السجل في نافذة أخرى.');return;
  }
  if(!validProgressV1(user)){pauseSaving('توقّف الحفظ لحماية السجل من تغيير غير صالح.');return;}
  const next=JSON.stringify(user);
  previewStore.setItem(progressKey,next);
  if(previewStore.getItem(progressKey)!==next){pauseSaving('لم نتمكّن من تأكيد الحفظ.');return;}
  lastSnapshot=next;
 }catch{pauseSaving('تعذّر حفظ التقدّم على الجهاز.')}
}
function mark(w,ok){
 scheduleWord(w,ok);d[w[1]]=ok?2:1;
 if(ok){if(d.day!==today()){d.day=today();d.daily=[]}if(!d.daily.includes(w[1]))d.daily.push(w[1])}
 save();nav()
}
function notify(t){clearTimeout(noticeTimer);$('#toast').textContent=t;noticeTimer=setTimeout(()=>$('#toast').textContent='',4700)}
function cheer(){if(window.rahGuide?.quiet()||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;for(let i=0;i<18;i++){let star=document.createElement('span');star.className='burst';star.setAttribute('aria-hidden','true');star.textContent=['⭐','✨','🎉'][i%3];star.style.left=Math.random()*94+'vw';star.style.animationDelay=Math.random()*.4+'s';document.body.append(star);setTimeout(()=>star.remove(),2300)}}
function nav(){
 $('#nav').innerHTML=btn(icon('logo')+'رحّال','go(0)','brand')+'<div class="tabs">'+tabs.map((t,i)=>btn(icon(icons[i])+t,'go('+i+')',page===i?'on':'')).join('')+'</div>'+btn(icon('star')+score(),'go(3)','star')
}
// Re-rendering replaces the active DOM node. Use native buttons for
// actions, or a focusable landmark that does not add another Tab stop.
function focusHere(selector,landmark=false,preventScroll=false){
 const el=$(selector);if(!el)return;
 if(landmark)el.tabIndex=-1;
 el.focus?.({preventScroll})
}
function render(html,scene='practice'){
 const moving=!!$('#app').innerHTML;
 closeStudio();stopAudio();stamp++;clearTimeout(noticeTimer);$('#toast').textContent='';
 nav();$('#app').innerHTML=html;window.rahGuide?.enter(scene);window.scrollTo(0,0);
 if(moving)focusHere('#app h1, #app h2, #app h3',true,true)
}
function switchLang(n){user.lang=L=n;d=user[n];save();go(page)}
function lead(){
 let n=Math.min(5,d.day===today()?d.daily?.length||0:0);
 return '<div class="line lead"><div class="langs">'+['الإنجليزية','الصينية'].map((a,i)=>btn('<span class="flag">'+['🇬🇧','🇨🇳'][i]+'</span>'+a,'switchLang('+(i+1)+')',i+1===L?'on':'')).join('')+'</div>'+btn(icon('target')+'<b>هدف اليوم</b>'+bar(n,5)+'<span>'+(n===5?'اكتمل ✓':n+' من 5')+'</span>','go(3)','goal')+'</div>'
}
const heading=(title,desc,sym='map')=>'<div class="line heading"><h2>'+icon(sym)+title+'</h2><small>'+desc+'</small></div>';
function go(n){
 page=n;const top=lead();
 if(!n)return home(top);
 if(n===1)dictionary(top);if(n===2)games(top);if(n===3)awards(top);
 window.rahGuide?.show(['','dictionary','games','awards'][n])
}
function back(title,act='go(page)'){return '<div class="line">'+btn(icon('right')+'رجوع',act,'link')+'<h3>'+title+'</h3><span>'+(L===1?'🇬🇧':'🇨🇳')+'</span></div>'}
const audio=(train='')=>'<div class="actions">'+btn(icon('sound')+'استمع','say()','audio')+btn('🐢 ببطء','say(undefined,true)','audio')+(train?speakButton(train):'')+'<button class="audio tune" onclick="configureVoice()" aria-label="إعدادات الصوت">'+icon('sliders')+'</button></div>';
const target=w=>'<b class="foreign" dir="ltr" lang="'+(L===1?'en':'zh-CN')+'">'+w[L]+'</b>'+(L===2?'<div class="pin" dir="ltr">'+w[3]+'</div>':'');
function board(title,index,total,body,scene){
 render('<div class="lesson">'+back(title)+bar(index+1,total)+'<section class="box"><small>'+(index+1)+' من '+total+'</small>'+body+'</section></div>',scene)
}
let unit,position;
let filterIndex=-1;
function dictionary(top){
 filterIndex=-1;
 render(top+heading('قاموسي','365 كلمة وعبارة','book')+'<input class="field" type="search" aria-label="ابحث في القاموس" placeholder="ابحث بالعربية أو بلغة الدرس…" oninput="listWords()"><select id="topics" aria-label="موضوع القاموس" class="field" onchange="setFilter(Number(this.value))">'+['كل الدروس',...units.map(x=>(x.i+1)+' · '+x.title)].map((x,i)=>'<option value="'+(i-1)+'">'+x+'</option>').join('')+'</select><div class="entries" id="entries"></div>');listWords()
}
function setFilter(i){filterIndex=i;listWords()}
function normalize(s){return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\s]/g,'')}
function listWords(){let q=normalize($('.field').value);$('#entries').innerHTML=(filterIndex<0?words:units[filterIndex].words).filter(w=>normalize(w[0]+w[L]+(L===2?w[3]:'')).includes(q)).map(w=>{let i=words.indexOf(w);return '<div class="wordwrap">'+btn('<span>'+pictures[i]+'</span><b dir="ltr">'+w[L]+'</b>'+(L===2?'<small dir="ltr">'+w[3]+'</small>':'')+'<div>'+w[0]+'</div>'+icon('sound'),'say(words['+i+'][L])','entry')+speakButton('practice(words['+i+'])','mini')+'</div>'}).join('')||'<p>جرّب كلمة أخرى أو اختر «الكل».</p>'}
function games(top){
 let items=[['🪄','تذكّر ثم قارن','كلمة أو جملة بلا خيارات','recallMenu()'],['🎙️','استوديو النطق','استمع وانطق وقارن','speechRound()'],['📖','نادي القصص','اقرأ واستمع ثم أجب','library()'],['📝','إملاء','اكتب ما تسمع','dictation()'],['🧩','طابق البطاقات','صِل كل كلمة بمعناها','matchGame()'],['🎧','اسمع واختر','ميّز الكلمة من صوتها','startQuiz(0)'],['🧱','ركّب الجملة','رتّب الكلمات من اليسار','build(stage()*12)'],['🔍','صيد المعاني','اعثر على المعنى بالعربية','startQuiz(1)'],['🎯','تحدّي الترجمة','اختر الكلمة بلغة الدرس','startQuiz(2)'],['🔁','مراجعة الأخطاء',errors().length+' للمراجعة','startQuiz(3)'],['✍️',L===1?'حروف وكتابة':'النغمات والكتابة','تدرّب بإصبعك','basics(0)']];
 render(top+stageBar()+heading('ساحة الألعاب','اختر تحدّيك','game')+'<div class="grid">'+items.map(([e,t,s,a])=>btn('<span class="badge">'+e+'</span><h3>'+t+'</h3><small>'+s+'</small>',a,'card game')).join('')+'</div>')
}
function awards(top){
 let n=score(),u=units.filter(complete).length,badges=[['🌱','أول نجمة',n>0],['🧭','أكمل محطّة',u>0],['🧩','بطل المطابقة',d.match],['💬','ركّب جملة',d.build],['🚀','اجمع ٣٠ نجمة',n>=30],['🏆','أكمل الرحلة',u===60]];
 render(top+heading('إنجازاتي','لكل لغة سجلّها','cup')+'<div class="reportEntry">'+btn('تقرير تقدّمي','openProgress()')+'<span>الإنجليزية والصينية في تقرير واحد</span></div>'+'<div class="box"><h2>هدف اليوم</h2><p class="dim">أجب بشكل صحيح عن خمس كلمات مختلفة اليوم.</p><div class="two"><div class="stat"><strong>'+n+'/365</strong>نجوم التدريب</div><div class="stat"><strong>'+u+'/60</strong>محطّات مكتملة</div></div><p class="dim">النجمة للتدريب، حتى مع تلميح أو بعد تصحيح. جرّب تذكّر الكلمة غدًا دون خيارات. يمكنك استعادة النجمة من مراجعة الأخطاء.</p><div class="actions">'+btn('مراجعة الأخطاء ('+errors().length+')','startQuiz(3)','btn pale')+btn('تحدّي اليوم','startQuiz(1)')+'</div></div>'+voiceReport()+report()+'<div class="grid">'+badges.map(([e,t,b])=>'<div class="card flex"><div class="earned">'+(b?e:'🔒')+'</div><div><h3>'+t+'</h3><small>'+(b?'حصلت على الوسام':'لم تحصل عليه بعد')+'</small></div></div>').join('')+'</div>')
}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// Keep each question in its own lesson, even in a mixed review. Prefer
// near neighbours over names or objects that happen to share the lesson.
const topicOf=new Map(units.flatMap(u=>u.words.map(w=>[w,u.words])));
const peers=new Map();
for(const family of [
 ['I','You','He','She'],['Eleven','Twelve','Thirteen','Twenty'],
 ['Older brother','Older sister','Younger brother','Younger sister'],
 ['Book','Pencil','Schoolbag'],['Teacher','Student'],['Hot','Cold'],
 ['Kitchen','Bedroom','Bathroom','Living room'],['Notebook','Ruler','Eraser','Ballpoint pen'],
 ['Big','Small'],['Tall','Short in height'],['Fast','Slow'],['Left','Right','Straight ahead'],
 ['Tomato','Potato','Carrot','Onion'],['Soup','Noodles','Chicken meat','Beef'],
 ['Yesterday','Today','Tomorrow','Now'],['Always','Often','Sometimes','Never'],
 ['Bigger','Smaller','Taller','Shorter in height'],['Faster','Slower'],
 ['First','Then','Finally'],['Wash','Cut','Mix'],['Interesting','Boring','Easy','Difficult'],
 ['Engineer','Pilot','Scientist']
])for(const key of family)peers.set(key,family);
function wordOptions(w,side,listen){
 const family=peers.get(w[1])||[],near=v=>Number(family.includes(v[1]));
 const candidates=shuffle(topicOf.get(w)).sort((a,b)=>near(b)-near(a));
 const options=[w];
 for(const v of candidates){
  if(options.some(o=>normalize(o[side])===normalize(v[side])||
    (listen&&L===2&&normalize(o[3])===normalize(v[3]))))continue;
  options.push(v);
  if(options.length===4)break;
 }
 return shuffle(options)
}
// A paused lesson lives only in this page. Do not serialize a shuffled
// question or turn V1's [lesson,card] bookmark into a different format.
const lessonQuizzes=[null,new Map(),new Map()];
let quiz;
const pendingLesson=i=>lessonQuizzes[L].get(i);
function resumeLesson(i){
 const saved=pendingLesson(i);
 if(!saved)return learn(i);
 quiz=saved;question()
}
function startQuiz(mode,unit=-1,items=null,retry=!!items&&unit>=0){
 if(unit>=0&&pendingLesson(unit))return resumeLesson(unit);
 const list=items||(unit>=0?units[unit].words:mode===3?errors():shuffle(stagePool()).slice(0,8));
 if(!list.length)return notify('ما عندك أخطاء الآن! جرّب تحدّيًا آخر.');
 quiz={mode,unit,deck:shuffle(list),position:0,miss:[],options:null,selected:null,revealed:false,retry};
 if(unit>=0)lessonQuizzes[L].set(unit,quiz);
 question()
}
function question(){
 const {unit,mode,deck,position,selected}=quiz,w=deck[position];activeSound=w[L];
 quiz.options??=wordOptions(w,mode===2?L:0,mode===0);
 const cue=mode===2?'<h2>'+w[0]+'</h2>':mode===0?'<div id="hint">'+(quiz.revealed?target(w):btn('عرض الكلمة','reveal()','link'))+'</div>':target(w);
 const options=quiz.options.map(a=>btn('<span dir="auto">'+a[mode===2?L:0]+'</span>','answer('+words.indexOf(a)+',this)','choice'+(a===w?' correct':''))).join('');
 const note=unit>=0?'يمكنك المتابعة من رحلتي. بعد تحديث الصفحة أو إغلاقها تبدأ جولة جديدة.':'هذه جولة تدريب. تبدأ من جديد عند مغادرتها.';
 const title=['اسمع واختر','ما معنى الكلمة؟','اختر الترجمة','مراجعة الأخطاء'][mode];
 const body='<div id="quizCue" role="group" aria-describedby="quizPrompt" aria-label="'+title+' · '+(position+1)+' من '+deck.length+'"><div id="quizPrompt">'+cue+'</div></div>'+(mode===2?'':audio())+
  '<div class="choices">'+options+'</div><div role="status" id="feedback" class="feedback"></div><small class="roundNote">'+note+'</small>';
 board(title,position,deck.length,body);
 if(selected!==null)return paintAnswer(true);
 window.rahGuide?.show(mode===0?'listen':'question');
 focusHere('#quizCue',true);
 if(!mode)say()
}
function reveal(){
 quiz.revealed=true;window.rahGuide?.show('revealed');$('#hint').innerHTML=target(quiz.deck[quiz.position]);focusHere('#hint',true)
}
function answer(i,b){
 if(quiz.selected!==null||b.disabled||!quiz.options.includes(words[i]))return;
 const w=quiz.deck[quiz.position],ok=w===words[i];
 quiz.selected=i;
 if(!ok)quiz.miss.push(w);
 mark(w,ok);paintAnswer()
}
function paintAnswer(restored=false){
 const {mode,position,deck,selected,options,retry,revealed}=quiz,w=deck[position],ok=w===words[selected];
 if(!mode)$('#hint').innerHTML=target(w);
 document.querySelectorAll('.choice').forEach((b,k)=>{
  b.disabled=true;
  if(options[k]===w)b.classList.add('good');
  else if(options[k]===words[selected])b.classList.add('bad');
 });
 window.rahGuide?.show(restored?'resume':!ok?'retry':revealed||mode===3||retry?'reviewed':'correct');
 const message=!ok?'قارن إجابتك بالصواب':revealed?'اختيار صحيح بعد عرض الكلمة':mode===3||retry?'تدريب صحيح بعد المراجعة':'اختيار صحيح';
 const f=$('#feedback');f.classList.add(ok?'good':'bad');
 f.innerHTML='<div id="correction"><strong>'+message+(ok?' · نجمة تدريب ⭐':'')+'</strong><div><bdi>'+w[L]+'</bdi> · '+w[0]+'</div></div><div class="actions">'+btn(icon('sound')+' اسمعها','say()','audio')+btn(position===deck.length-1?'النتيجة':'التالي '+icon('left'),'advance()')+'</div>';
 $('#feedback .btn').setAttribute('aria-describedby','correction');
 f.scrollIntoView({block:'nearest'});focusHere('#feedback .btn')
}
function advance(){
 if(quiz.selected===null||quiz.position>=quiz.deck.length)return;
 const {unit,deck,miss}=quiz;
 quiz.selected=null;quiz.options=null;quiz.revealed=false;
 if(++quiz.position<deck.length)return question();
 if(unit>=0){
  lessonQuizzes[L].delete(unit);
  if(!miss.length)return unitDone(unit)
 }
 finish('أجبت بشكل صحيح عن '+(deck.length-miss.length)+' من '+deck.length,miss.length?btn('راجع أخطاء الجولة','startQuiz(quiz.mode,quiz.unit,quiz.miss,true)'):btn('ركّب جملة','build('+(unit<0?0:unit)+')'),!miss.length)
}
function finish(title,extra,perfect=true){
 render('<section class="box"><div class="symbol">'+(perfect?'🏆':'💪')+'</div><h2>'+title+'</h2><div class="actions">'+extra+btn('محطّات الرحلة','go(0)','btn pale')+btn('الألعاب','go(2)','btn pale')+'</div></section>',perfect?'complete':'practiceMore');if(perfect)cheer()
}
let matched,first,tries,locked;
function matchGame(){
 matched=0;first=null;tries=0;locked=false;
 let sample=shuffle(stagePool()).slice(0,4),a=shuffle(sample),b=shuffle(sample);
 const card=(w,side)=>btn('<span dir="auto">'+w[side?L:0]+'</span>'+(side&&L===2?'<small dir="ltr">'+w[3]+'</small>':''),'matchPick(this,'+words.indexOf(w)+','+side+')','pair');
 render('<div class="lesson">'+back('طابق البطاقات')+'<section class="box"><h3>اختر الكلمة ومعناها من العمود الآخر</h3><div class="pairs">'+a.map((w,i)=>card(w,0)+card(b[i],1)).join('')+'</div><p id="pairMsg" role="status">٠ من ٤ أزواج</p></section></div>','pairs')
}
function matchPick(el,i,side){
 if(locked||el.disabled)return;if(side)say(words[i][L]);
 if(!first||first.side===side){first?.el.classList.remove('selected');el.classList.add('selected');first={el,i,side};return}
 let one=first;first=null;tries++;one.el.classList.remove('selected');let ok=one.i===i;
 [one.el,el].forEach(e=>{e.classList.add(ok?'good':'bad');if(ok)e.disabled=true});
 window.rahGuide?.show(ok?'pairWin':'pairRetry');
 if(ok){matched++;mark(words[i],true);$('#pairMsg').textContent='أحسنت! '+matched+' من 4 أزواج';
 if(matched<4)focusHere('.pair:not(:disabled)');
 if(matched===4){d.match=true;save();finish('طابقت أربعة أزواج في '+tries+' محاولات',btn('جولة جديدة','matchGame()'))}}
 else{locked=true;$('#pairMsg').textContent='جرّب زوجًا آخر';setTimeout(()=>{[one.el,el].forEach(e=>e.classList.remove('bad'));locked=false},650)}
}
let tokens,picked,solution,sentence;
let guided=false;function build(i,fromLesson=false){guided=fromLesson;
 sentence=i;let row=scenes[i];solution=row[L].replace(/[.!?]/g,'').split(' ');activeSound=L===1?row[1]:row[2].replaceAll(' ','');tokens=shuffle(solution);if(tokens.join()===solution.join())tokens.reverse();picked=[];
 render('<div class="lesson">'+back('ركّب الجملة')+'<section class="box"><small>الجملة '+(i+1)+' من 60</small><h2>'+row[0]+'</h2><p class="dim">اضغط الكلمات بالترتيب من اليسار. اضغط الكلمة مرة أخرى لإرجاعها.</p><div class="tray answer" dir="ltr" id="sentence"></div><div class="tray" dir="ltr" id="tokens"></div><div id="check" role="status"></div></section></div>','build');showTokens()
}
function showTokens(){
 $('#sentence').innerHTML=picked.map(i=>btn(tokens[i],'removeToken('+i+')','token')).join('')||'<small>ابدأ هنا</small>';
 $('#tokens').innerHTML=tokens.map((t,i)=>picked.includes(i)?'':btn(t,'pickToken('+i+')','token')).join('');
 let full=picked.length===tokens.length,ok=full&&picked.map(i=>tokens[i]).join(' ')===solution.join(' ');
 $('#check').innerHTML=ok?'<h3>جملة صحيحة! ⭐</h3>'+(L===2?'<p dir="ltr" class="pin">'+scenes[sentence][3]+'</p>':'')+audio('practice(scenes[sentence])')+'<div class="actions">'+btn(guided?'تابع رحلتك':sentence===59?'أنهيت الجمل':'الجملة التالية',guided?'unitDone(sentence)':sentence===59?'go(2)':'build(sentence+1)')+'</div>':(full?'<p>الترتيب يحتاج تعديلًا. استمع ثم جرّب مرة أخرى.</p>':'')+audio()+btn('تلميح','hint()','link')+'<div id="tip"></div>';
 window.rahGuide?.show(ok?'sentence':full?'reorder':'build');
 if(ok){d.built??={};d.built[sentence]=true;d.build=true;save();cheer();document.querySelectorAll('.answer button').forEach(b=>b.disabled=true)}
}
function hint(){window.rahGuide?.show('hint');let j=solution.findIndex((s,i)=>s!==tokens[picked[i]]);$('#tip').textContent='الكلمة رقم '+(j+1)+' هي '+solution[j]}
function pickToken(i){
 picked.push(i);showTokens();
 if(picked.length<tokens.length)focusHere('#tokens button');
 else focusHere('#check .btn, #sentence button:not(:disabled):last-child')
}
function removeToken(i){
 picked=picked.filter(x=>x!==i);showTokens();
 focusHere('#tokens button[onclick="pickToken('+i+')"]')
}
let basicIndex=0;
function basics(i){
 basicIndex=i;let zh=L===2,letter=String.fromCharCode(65+i),t=tones[i],char=zh?t[0]:letter+' '+letter.toLowerCase();activeSound=zh?t[0]:letter+'. '+letters[i];
 let intro=zh?'<h2 dir="ltr">'+t[0]+' · '+t[1]+' '+t[4]+'</h2><p>'+t[2]+' · نغمة '+t[3]+'</p><small>الصوت ma يتغيّر مع النغمة. جرّب الأزرار الخمسة.</small>':'<h2 dir="ltr">'+char+' · '+letters[i]+'</h2><p>'+abc[i].replace('_',' ')+'</p>'+(i===23?'<small>الحرف X في آخر الكلمة Box</small>':'');
 render('<div class="lesson">'+back(zh?'نغمات الصينية':'الحروف الإنجليزية')+'<section class="box">'+intro+audio('practiceBasics()')+'<div class="letters" dir="ltr">'+(zh?tones.map(t=>t[1]):Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')).map((a,n)=>btn(a,'basicSelect('+n+')',i===n?'on':'')).join('')+'</div><h3>تتبّع الشكل بإصبعك</h3><canvas width="720" height="720" dir="ltr" aria-label="لوحة للتدرّب على الكتابة"></canvas><div class="actions">'+btn('امسح اللوحة','basics(basicIndex)','btn pale')+btn('التالي','basics((basicIndex+1)%'+(zh?5:26)+')')+'</div></section></div>',zh?'tones':'letters');
 let c=$('canvas'),ctx=c.getContext('2d'),pointer=null;
 ctx.strokeStyle='#dfebfb';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,360);ctx.lineTo(720,360);ctx.moveTo(360,0);ctx.lineTo(360,720);ctx.stroke();
 ctx.fillStyle='#c3d6ed';ctx.font=zh?'500px sans-serif':'bold 295px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(char,360,375,660);
 ctx.lineWidth=22;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#1475e0';
 function point(e){let r=c.getBoundingClientRect();return [(e.clientX-r.left)*720/r.width,(e.clientY-r.top)*720/r.height]}
 c.onpointerdown=e=>{if(pointer!==null)return;pointer=e.pointerId;c.setPointerCapture(pointer);ctx.beginPath();ctx.moveTo(...point(e));ctx.lineTo(...point(e));ctx.stroke()};
 c.onpointermove=e=>{if(pointer===e.pointerId){ctx.lineTo(...point(e));ctx.stroke()}};
 c.onlostpointercapture=c.onpointerup=c.onpointercancel=e=>{if(pointer===e.pointerId)pointer=null}
}
function basicSelect(i){basics(i);say()}
