// Trusted local scripts only. Every sandbox owns a synthetic V1 store.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sandbox}=require('../check.cjs');

test('a correction can yield a training star but no independent result',()=>{
 const {run,io}=sandbox(true);
 run(`const you=units[12].words[1];mark(you,false)`);
 assert.equal(run('score()'),76);
 assert.match(run('progressText()'),/أخطاء تحتاج إلى مراجعة: 1\n/);
 run('mark(you,true)');
 const report=run('progressText()');
 assert.match(report,/نجوم التدريب: 77 من 365/);
 assert.equal(report.match(/التذكّر المستقل بعد فاصل: غير مقاس/g)?.length,2);
 assert.doesNotMatch(report,/الكلمات المتقنة|أتقنت/);
 assert.equal(run('validProgressV1(user)'),true);
 assert.deepEqual(io(),{reads:0,writes:0,stored:null});
});

test('You: a mixed-stage error review still uses pronouns only',()=>{
 const {run}=sandbox(true);
 assert.equal(run(`d.stage=0;wordOptions(units[12].words[1],0,false).map(w=>w[1]).sort().join('/')`),'He/I/She/You');
});

test('all items: both languages, both directions and listening, clean topic and unique labels',()=>{
 const {run}=sandbox(false);
 const result=run(`(()=>{
  let checked=0;
  for(L of [1,2])for(const u of units)for(const w of u.words)for(const [side,listen] of [[0,false],[L,false],[0,true]]){
   const a=wordOptions(w,side,listen);
   if(a.length!==4||!a.includes(w)||new Set(a.map(v=>normalize(v[side]))).size!==4||a.some(v=>!u.words.includes(v)))return [w,side,a];
   if(L===2&&listen&&new Set(a.map(v=>normalize(v[3]))).size!==4)return ['sound',w,a];
   checked++;
  }
  return checked;
 })()`);
 assert.equal(result,365*2*3);
});

test('pause on an unanswered lesson; switching languages and games cannot replace it',()=>{
 const {run,elem,io}=sandbox(true);
 run('learn(12,6);startQuiz(1,12)');
 const before=elem('#app').innerHTML;
 run('go(0)');assert.match(elem('#app').innerHTML,/تابع الاختبار/);
 run('switchLang(2);selectLevel(1)');assert.doesNotMatch(elem('#app').innerHTML,/تابع الاختبار/);
 run('startQuiz(2);go(0);switchLang(1);resumeLesson(12)');
 assert.equal(elem('#app').innerHTML,before);
 assert.equal(run('JSON.stringify(d.bookmark)'),'[12,6]');
 assert.equal(io().writes,0);
});

test('V1 keeps only the conversation bookmark; refresh text does not promise quiz restoration',()=>{
 const {run,elem,io}=sandbox(false);
 run('learn(12,6)');assert.match(elem('#app').innerHTML,/تحديث الصفحة/);
 const prev=io();run('startQuiz(1,12);go(0);resumeLesson(12)');
 assert.deepEqual(io(),prev);
 assert.equal(run('validProgressV1(user)'),true);
 run('exam()');assert.match(elem('#app').innerHTML,/يبدأ من جديد/);
});

test('focus helper, keyboard routes and next action exist after re-render',()=>{
 const {run,elem}=sandbox(false);
 let moves=0;
 elem('#app h1, #app h2, #app h3').focus=()=>moves++;
 run('go(0)');assert.ok(moves>0);
 run('build(1)');elem('#tokens button').focus=()=>moves++;
 const old=moves;run('pickToken(0)');assert.ok(moves>old);
});

// Test grading and saved state, not browser layout. Only stub the output sinks.
function grading(demo=false){
 const env=sandbox(demo);
 env.run(`document.querySelectorAll=()=>[];
  for(const selector of ['#feedback','#examResult','#feedback .btn','.correct']){
   Object.assign($(selector),{classList:{add(){}},setAttribute(){},scrollIntoView(){}})
  }
  window.matchMedia=()=>({matches:true});
  const submitChoice=correct=>answer(words.indexOf(quiz.options.find(v=>(v===quiz.deck[quiz.position])===correct)),{});`);
 return env;
}

test('You through answer -> review -> paused correction: no duplicate grade or scheduling',()=>{
 const {run,io,elem}=grading(true);
 run(`Math.random=()=>.999;learn(12,6);startQuiz(1,12);submitChoice(true);advance()`);
 assert.equal(run('activeSound'),'You');
 run('submitChoice(false);submitChoice(true)');
 assert.equal(run('score()'),77); // the one extra star is I, not You
 assert.equal(run('d.You'),1);
 assert.equal(run('quiz.miss.length'),1);
 run('go(3);startQuiz(3);submitChoice(true)');
 assert.equal(run('score()'),78);
 assert.match(elem('#feedback').innerHTML,/بعد المراجعة/);
 const snapshot=run('JSON.stringify(user)');
 run('go(0);resumeLesson(12);submitChoice(true)');
 assert.match(elem('#feedback').innerHTML,/قارن إجابتك/);
 assert.equal(run('JSON.stringify(user)'),snapshot);
 assert.equal(run('quiz.miss.length'),1);
 run('advance();advance()');assert.equal(run('quiz.position'),2);
 assert.equal(io().reads+io().writes,0);
});

test('complete an actual six-word lesson, make one mistake, retry it, preserve other bookmark',()=>{
 const {run,io}=grading();
 run(`Math.random=()=>.999;learn(12,6);startQuiz(1,12);
  for(let j=0;j<6;j++){submitChoice(j!==1);advance()}`);
 assert.equal(run('pendingLesson(12)'),undefined);
 assert.equal(run('quiz.miss.map(w=>w[1]).join()'),'You');
 run(`startQuiz(quiz.mode,quiz.unit,quiz.miss);learn(13,2);go(0);resumeLesson(12);submitChoice(true)`);
 const old=io();run('go(0);resumeLesson(12);advance()');
 assert.deepEqual(io(),old);
 assert.equal(run('sentence'),12);
 assert.deepEqual(JSON.parse(io().stored)[1].bookmark,[13,2]);
 assert.equal(run('validProgressV1(user)'),true);
});

function hero(elem){
 const section=elem('#app').innerHTML.match(/<section class="hero [^"]*">(.*?)<\/section>/s);
 assert.ok(section,'expected the home hero');
 const [,action,label]=section[1].match(/<button [^>]*onclick="([^"]+)">([^<]+)/);
 return {action,label};
}

function finishSentence(run,elem){
 run('for(const t of solution)pickToken(tokens.findIndex((v,i)=>v===t&&!picked.includes(i)))');
 run(elem('#check').innerHTML.match(/onclick="([^"]+)">تابع رحلتك/)[1]);
}

for(const built of [true,false])test(`resumed lesson checks current stars before ${built?'completion':'guided building'}`,()=>{
 const {run,elem,io}=grading();
 run(`Math.random=()=>.999;d.built={12:${built}};learn(12,6);startQuiz(1,12);
  submitChoice(true);const firstWord=quiz.deck[0];go(2);startQuiz(2)`);
 assert.equal(run('quiz.deck[0]===firstWord && mastered(firstWord)'),true);
 run('submitChoice(false);const latest=d.reviews[words.indexOf(firstWord)];go(0)');
 const resume=hero(elem),paused=io();
 assert.deepEqual(resume,{action:'resumeLesson(12)',label:'تابع التصحيح · 1 / 6'});
 run(resume.action);
 assert.deepEqual(io(),paused);
 run('for(let j=1;j<6;j++){advance();submitChoice(true)}');
 assert.equal(run('quiz.miss.length'),0);
 const before=io();run('advance()');
 const result=elem('#app').innerHTML;
 assert.doesNotMatch(result,/أكملت|الدرس التالي|ركّب الجملة/);
 assert.equal(run('complete(units[12])'),false);
 const review=result.match(/onclick="([^"]+)">راجع كلمات الدرس/);
 assert.ok(review,'offer practice for the missing star');
 run(review[1]);
 assert.equal(run('quiz.unit===12 && quiz.deck.length===1 && quiz.deck[0]===firstWord'),true);
 assert.equal(run('d[firstWord[1]]===1 && d.reviews[words.indexOf(firstWord)]===latest'),true);
 assert.deepEqual(io(),before);
 run('learn(24,2);selectLevel(1)');
 run(hero(elem).action);run('submitChoice(true);advance()');
 if(!built){
  assert.equal(run('guided && sentence===12'),true);
  finishSentence(run,elem);
 }
 assert.match(elem('#app').innerHTML,/أكملت درس/);
 assert.equal(run('complete(units[12])'),true);
 assert.deepEqual(JSON.parse(io().stored)[1].bookmark,[24,2]);
});

test('guided sentence continuation rechecks the current stars too',()=>{
 const {run,elem}=grading();
 run(`learn(12,6);startQuiz(1,12);for(let j=0;j<6;j++){submitChoice(true);advance()}`);
 assert.equal(run('guided && sentence===12'),true);
 run('mark(units[12].words[1],false)'); // simulate a changed result while building
 finishSentence(run,elem);
 assert.doesNotMatch(elem('#app').innerHTML,/أكملت|الدرس التالي/);
 assert.match(elem('#app').innerHTML,/راجع كلمات الدرس/);
 assert.equal(run('d.You===1 && d.built[12]'),true);
});

test('home hero switches from pending correction to guided building after refresh',()=>{
 const {run,elem,io}=grading();
 run('learn(12,6);go(0)');
 assert.deepEqual(hero(elem),{action:'learn(12)',label:'العودة إلى الحوار'});
 run('startQuiz(1,12);for(let j=0;j<5;j++){submitChoice(true);advance()}submitChoice(true);go(0)');
 const before=io();
 assert.deepEqual(JSON.parse(before.stored)[1].bookmark,[12,6]);
 assert.deepEqual(hero(elem),{action:'resumeLesson(12)',label:'تابع التصحيح · 6 / 6'});
 run('lessonQuizzes[L].clear();quiz=undefined;go(0)'); // refresh loses only the in-page quiz
 const next=hero(elem);
 assert.deepEqual(next,{action:'build(12,true)',label:'ركّب الجملة'});
 run(next.action);
 assert.equal(run('guided && sentence===12'),true);
 assert.deepEqual(io(),before);
});

test('dialogue grades only the dialogue and duplicate answer is inert',()=>{
 const {run,io}=grading();run('exam();testN=3;askExam()');
 const old=io();run('gradeExam({},true);gradeExam({},true)');
 assert.equal(run('testScore'),1);assert.equal(run('score()'),0);assert.deepEqual(io(),old);
});

test('Pinyin with a hint is labelled as such, and the input references its cue',()=>{
 const {run,elem}=grading();
 run('switchLang(2);writingDeck=[units[3].words[0]];writingN=hit=0;activeSound="";say=()=>{};writeOne();textHint()');
 elem('#myWord').value='mao';run('checkWriting();checkWriting()');
 assert.equal(run('hit'),1);assert.match(elem('#checked').innerHTML,/لم نفحص النغمات/);
 assert.match(elem('#checked').innerHTML,/بعد تلميح/);
 assert.match(elem('#app').innerHTML,/aria-describedby="clue"/);
});

test('dictation rejects an omitted umlaut or extra script and never awards a star',()=>{
 for(const [word,lang,accepted,rejected] of [
  ['Green',2,['lüse','lǖse','lǜsè'],['luse','lūse']],
  ['Travel',2,['lǚxíng','lüxing'],['luxing','lúxing']],
  ['Cat',1,['Cat','cat'],['Cat猫','Cat 猫','Cāt']],
 ])for(const [text,ok] of [...accepted.map(t=>[t,true]),...rejected.map(t=>[t,false])]){
  const {run,elem,io}=sandbox(false);
  run(`switchLang(${lang});writingDeck=[words.find(w=>w[1]===${JSON.stringify(word)})];writingN=hit=0;activeSound='';say=()=>{};writeOne()`);
  const before=io();elem('#myWord').value=text;run('checkWriting()');
  assert.equal(Boolean(run('hit')),ok,`${word}: ${text}`);
  assert.equal(run('d[writingDeck[0][1]]'),ok?2:1,`${word}: ${text}`);
  assert.equal(io().writes,before.writes+1,`${word}: ${text}`);
  assert.equal(JSON.parse(io().stored)[lang][word],ok?2:1,`${word}: ${text}`);
 }
});

test('lesson card resume label matches the main action after answering',()=>{
 const {run,elem}=grading();
 run('learn(12,6);startQuiz(1,12);go(0)');
 run('submitChoice(true);go(0)');
 assert.match(elem('#app').innerHTML,/تابع التصحيح · 1 \/ 6/);
 assert.match(elem('#app').innerHTML,/class="card current"[^>]*>.*?<small>تابع التصحيح · 1 \/ 6<\/small>/);
});

test('a question and a recall card expose their actual cue to assistive technology',()=>{
 const {run,elem}=sandbox(true);run('startQuiz(1,12)');
 assert.match(elem('#app').innerHTML,/aria-describedby="quizPrompt"/);
 assert.match(elem('#app').innerHTML,/id="quizPrompt"/);
 run('startRecall(1,true)');assert.match(elem('#app').innerHTML,/aria-describedby="recallPrompt"/);
 assert.match(elem('#app').innerHTML,/id="recallPrompt"/);
});

// Independently specified word, reading and sentence triples for this small selection.
const examples=[
 ['كتاب','Book','书','shū','هذا كتابي.','This is my book.','这是我的书'],
 ['أزرق','Blue','蓝色','lánsè','أنا أحب اللون الأزرق.','I like blue.','我喜欢蓝色'],
 ['ثلاثة','Three','三','sān','عندي ثلاثة كتب.','I have three books.','我有三本书'],
 ['ممحاة','Eraser','橡皮','xiàngpí','أحتاج إلى ممحاة.','I need an eraser.','我需要一块橡皮'],
 ['قط','Cat','猫','māo','لديّ قطّ.','I have a cat.','我有一只猫'],
 ['تفاحة','Apple','苹果','píngguǒ','أريد أن آكل تفاحة.','I want to eat an apple.','我想吃一个苹果'],
 ['حارّ','Hot','热','rè','الجوّ حارّ اليوم.','It is hot today.','今天天气很热'],
 ['مطبخ','Kitchen','厨房','chúfáng','إنها في المطبخ.','She is in the kitchen.','她在厨房']
];
test('two sets match the reviewed bilingual examples; gaps reconstruct each original once',()=>{
 const {run}=sandbox(true);
 assert.deepEqual(JSON.parse(run(`JSON.stringify(recallSets.flatMap(set=>set.cards.map(({w,row})=>[...w,row[0],row[1],getLine(row,2)])))`)),examples);
 for(const lang of [1,2]){
  const gaps=JSON.parse(run(`L=${lang};JSON.stringify(recallSets.flatMap(set=>set.cards.map(card=>gapText(card))))`));
  gaps.forEach((s,i)=>{
   const word=examples[i][lang].toLowerCase();
   assert.equal(s.split('____').length,2);
   assert.ok(!s.toLowerCase().includes(word));
   assert.equal(s.replace('____',word),examples[i][lang+4]);
  });
 }
});

test('both activities hide answers until requested and bound retries; no V1 effects',()=>{
 for(const lang of [1,2])for(const group of [0,1])for(const cloze of [true,false]){
  const {run,elem,io}=sandbox(false);run(`switchLang(${lang});go(2)`);
  assert.match(elem('#app').innerHTML,/تذكّر ثم قارن/);
  const saved=io(),before=run('JSON.stringify(user)');
  run(`startRecall(${group},${cloze});rateRecall(true)`);
  for(let j=0;j<8;j++){
   assert.equal(run('recall.index'),j);
   const cue=elem('#app').innerHTML;
   assert.ok(!cue.includes('class="foreign"'));
   assert.equal(cue.includes('____'),cloze);
   assert.ok(!cue.includes('class="pin"'));
   run('showRecall()');assert.match(elem('#app').innerHTML,/class="foreign"/);
   run('rateRecall(true);rateRecall(true)');
  }
  assert.match(elem('#app').innerHTML,/انتهت الجولة/);
  assert.equal(run('JSON.stringify(user)'),before);assert.deepEqual(io(),saved);
 }
});
