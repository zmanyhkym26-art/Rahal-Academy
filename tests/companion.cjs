// Local, synthetic VM tests. No real data, network, speech or microphone.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {sandbox}=require('../check.cjs');
const asset=name=>readFileSync(join(__dirname,'../web',name),'utf8');

test('Rahal is the local red panda with an initial tip, not part of progress',()=>{
 const {run,elem,io}=sandbox(true);
 assert.equal(run('typeof window.rahGuide'),'object');
 assert.equal(elem('#companion').dataset.scene,'awards');
 assert.match(elem('#buddyText').textContent,/النجوم/);
 run('go(0)');assert.equal(elem('#companion').dataset.scene,'home');
 assert.ok(elem('#buddyText').textContent.length>10);
 assert.deepEqual(io(),{reads:0,writes:0,stored:null});
 const html=asset('index.html');
 assert.match(html,/id="companion"/);
 assert.match(html,/aria-hidden="true"[\s\S]*href="icon.png"/);
 assert.match(html,/aria-controls="buddyBody"/);
});
function lesson(demo=true){
 const e=sandbox(demo);
 e.run(`Math.random=()=>.999;document.querySelectorAll=()=>[];say=()=>{};
  for(const el of ['#feedback','#feedback .btn','#examResult','.correct'])Object.assign($(el),{classList:{add(){}},setAttribute(){},scrollIntoView(){}});
  const choose=ok=>answer(words.indexOf(quiz.options.find(v=>(v===quiz.deck[quiz.position])===ok)),{});
  learn(12,6);startQuiz(1,12)`);
 return e;
}

test('only fresh correct answers clap; review never replays a reward or stores advice',()=>{
 const {run,elem,io}=lesson(false),state=elem('#companion').dataset;
 assert.equal(state.scene,'question');
 run('choose(true)');assert.equal(state.motion,'clap');assert.equal(state.tone,'win');
 const old=io();run('choose(false);go(0);resumeLesson(12)');
 assert.equal(state.motion,'still');assert.equal(state.scene,'resume');assert.deepEqual(io(),old);
 run('advance();choose(false)');assert.equal(state.scene,'retry');assert.notEqual(state.motion,'clap');
 run('go(3);startQuiz(3);choose(true)');assert.equal(state.scene,'reviewed');
 assert.doesNotMatch(elem('#buddyText').textContent,/إتقان|أتقنت|متقن|مستقل/);
 assert.ok(run('validProgressV1(user)'));
});

test('learner can request a different tip, pause and hide without touching answer or storage',()=>{
 const {run,elem,io}=lesson(),root=elem('#companion'),text=elem('#buddyText');
 const old=run('JSON.stringify([user,quiz])'),tip=text.textContent;
 elem('#buddyNext').onclick();assert.notEqual(text.textContent,tip);
 assert.equal(elem('#buddyAnnounce').textContent,text.textContent);
 elem('#buddyMotion').onclick();assert.equal(root.dataset.quiet,'true');
 assert.equal(run('JSON.stringify([user,quiz])'),old);
 run('choose(true)');assert.equal(root.dataset.motion,'still');assert.equal(root.dataset.tone,'win');
 elem('#buddyFold').onclick();assert.equal(elem('#buddyBody').hidden,true);
 elem('.field').value='';run('go(1);go(0);switchLang(2)');assert.equal(root.dataset.folded,'true');
 elem('#buddyFold').onclick();assert.equal(elem('#buddyBody').hidden,false);
 assert.equal(root.dataset.quiet,'true');assert.equal(root.dataset.motion,'still');
 assert.deepEqual(io(),{reads:0,writes:0,stored:null});
});

test('reduced motion beats manual enable; CSS animated only by opt-in, never on a loop',()=>{
 const {run,elem}=lesson();
 run(`window.matchMedia=()=>({matches:true});choose(true)`);
 assert.equal(elem('#companion').dataset.motion,'still');
 assert.match(elem('#buddyText').textContent,/./);
 const css=asset('companion.css');
 assert.match(css,/@media\s*\(prefers-reduced-motion:\s*no-preference\)/);
 assert.match(css,/@keyframes rahalClapLeft/);assert.match(css,/@keyframes rahalClapRight/);
 assert.doesNotMatch(css,/infinite|position:\s*fixed/);
});
test('language and activity tips avoid revealing an answer, even on request',()=>{
 const {run,elem,io}=lesson();const state=elem('#companion').dataset;
 for(const lang of [1,2]){
  run(`go(0);switchLang(${lang});learn(3,0)`);
  assert.equal(state.scene,lang===1?'word':'hanzi');
  run('learn(3,units[3].words.length)');assert.equal(state.scene,'dialogue');
  run('startRecall(1,true)');assert.equal(state.scene,'gap');
  for(let i=0;i<2;i++){
   assert.doesNotMatch(elem('#buddyText').textContent,/猫|māo|cat|قطّ/iu);elem('#buddyNext').onclick();
  }
  run('showRecall()');assert.equal(state.scene,'compare');assert.notEqual(state.motion,'clap');
  run('rateRecall(true)');assert.equal(state.scene,'gap');
  run('startQuiz(0,-1,[units[3].words[0]])');assert.equal(state.scene,'listen');
  run('reveal();choose(true)');assert.equal(state.scene,'reviewed');
  run('dictation()');assert.equal(state.scene,lang===1?'dictate':'pinyin');
  run('textHint()');assert.equal(state.scene,'hint');
 }
 assert.equal(io().reads+io().writes,0);
});

test('dictation distinguishes writing, Pinyin, hints and errors; a late hint cannot change feedback',()=>{
 for(const [lang,value,hint,scene] of [[1,'Cat',false,'written'],[2,'猫',false,'written'],[2,'mao',false,'romanized'],[2,'mao',true,'reviewed'],[1,'cot',false,'rewrite']]){
  const {run,elem}=lesson();
  run(`go(0);switchLang(${lang});writingDeck=[units[3].words.find(w=>w[1]==='Cat')];writingN=hit=0;writeOne()`);
  if(hint)run('textHint()');
  elem('#myWord').value=value;run('checkWriting()');
  const s=elem('#companion').dataset;
  assert.equal(s.scene,scene);assert.equal(s.motion,scene==='rewrite'?'nod':'clap');
  assert.doesNotMatch(elem('#buddyText').textContent,/اختيار|خيارات/);
  if(scene==='romanized')assert.match(elem('#buddyText').textContent,/النغمات/);
  const prev=elem('#clue').textContent;run('textHint()');
  assert.equal(s.scene,scene);assert.equal(elem('#clue').textContent,prev);
 }
});

test('matching, sentence correction, hints and staff-free assessment use different guidance',()=>{
 const {run,elem}=lesson(),s=elem('#companion').dataset;
 run('matchGame()');assert.equal(s.scene,'pairs');
 run('build(1)');assert.equal(s.scene,'build');
 run('hint()');assert.equal(s.scene,'hint');
 run('for(let i=0;i<tokens.length;i++)pickToken(i)');assert.equal(s.scene,'reorder');
 elem('#buddyMotion').onclick(); // pause particles from the legacy celebration as well
 run('build(1);for(const t of solution)pickToken(tokens.findIndex((x,j)=>x===t&&!picked.includes(j)))');
 assert.equal(s.scene,'sentence');assert.equal(s.tone,'win');
 run('readStory(0)');assert.equal(s.scene,'story');
 run('exam(0)');assert.equal(s.scene,'exam');
 run('gradeExam({},true)');assert.equal(s.scene,'correct');
 run('nextExam();gradeExam({classList:{add(){}}},false)');assert.equal(s.scene,'retry');
 run('finish("جولة","",false)');assert.equal(s.scene,'practiceMore');assert.notEqual(s.motion,'clap');
});

test('a listening exam cannot change the guide or mark a hint after grading',()=>{
 const {run,elem,io}=lesson();
 run('exam(0);testN=2;askExam();gradeExam({},true)');
 const before=io();run('showExamText()');
 assert.equal(elem('#companion').dataset.scene,'correct');
 assert.equal(run('examItem.revealed'),false);assert.deepEqual(io(),before);
 run('exam(0);testN=2;askExam();showExamText();gradeExam({},true)');
 assert.equal(elem('#companion').dataset.scene,'reviewed');
});

test('retrying a standalone translation mistake praises practice, not a first choice',()=>{
 const {run,elem}=lesson();
 run('go(2);startQuiz(2,-1,[units[3].words[0]]);choose(false);advance()');
 const retry=elem('#app').innerHTML.match(/onclick="(startQuiz\([^"]+\))"/);
 assert.ok(retry);run(retry[1]+';choose(true)');
 assert.equal(elem('#companion').dataset.scene,'reviewed');
 assert.match(elem('#feedback').innerHTML,/بعد المراجعة/);
});

test('unknown future activities fall back to neutral advice and no content sent to the guide',()=>{
 const {run,elem,io}=sandbox(false),initial=io();
 run('window.rahGuide.show("future/subject");window.rahGuide.show("__proto__")');
 assert.equal(elem('#companion').dataset.scene,'practice');
 assert.ok(!elem('#buddyText').textContent.includes('future'));
 assert.deepEqual(io(),initial);
 assert.doesNotMatch(asset('companion.js'),/localStorage|sessionStorage|indexedDB|fetch\(|\buser\b|\bmark\(|\bsave\(|\.innerHTML|\.focus\(|Math\.random|setInterval|setTimeout|speechSynthesis|sendBeacon|new Audio|WebSocket/);
});
test('reduced motion keeps the fixed SVG pose and explains the system preference',()=>{
 const {run,elem}=sandbox(true);
 run('window.matchMedia=()=>({matches:true})');elem('#buddyMotion').onclick();
 assert.match(elem('#buddyAnnounce').textContent,/الجهاز/);
 assert.equal(elem('#buddyMotion').textContent,'ثابت');
 const css=asset('companion.css');
 assert.doesNotMatch(css,/#companion\s+\*[^{}]*\{[^}]*transform\s*:\s*none/);
});

test('a live change in device motion preference updates the status without restarting a gesture',()=>{
 const {elem}=sandbox(true);
 let change;
 const media={matches:false,addEventListener(event,handler){if(event==='change')change=handler}};
 const win={matchMedia:()=>media};
 require('node:vm').runInNewContext(asset('companion.js'),{window:win,document:{hidden:false,addEventListener(){}},$:elem});
 const root=elem('#companion'),status=elem('#buddyAnnounce'),toggle=elem('#buddyMotion');
 win.rahGuide.show('correct');toggle.onclick();toggle.onclick();
 assert.match(status.textContent,/عادت/);
 media.matches=true;change();
 assert.equal(root.dataset.motion,'still');assert.equal(toggle.textContent,'ثابت');
 assert.match(status.textContent,/الجهاز/);
 media.matches=false;change();assert.equal(root.dataset.motion,'still');
 toggle.onclick();media.matches=true;change();media.matches=false;change();
 assert.equal(win.rahGuide.quiet(),true);assert.match(status.textContent,/توقّفت/);
 elem('#buddyFold').onclick();media.matches=true;change();assert.equal(status.textContent,'');
});

test('home gives the actual next step for a paused lesson without exposing answers or awarding twice',()=>{
 const {run,elem}=lesson(),state=elem('#companion').dataset;
 run('go(0)');assert.equal(state.scene,'pendingQuestion');
 assert.match(elem('#buddyText').textContent,/تابع الاختبار/);
 run('resumeLesson(12);choose(true);go(0)');assert.equal(state.scene,'pendingFeedback');
 assert.match(elem('#buddyText').textContent,/تابع التصحيح/);assert.equal(state.motion,'still');
 run('switchLang(2)');assert.equal(state.scene,'home');
 run('switchLang(1)');assert.equal(state.scene,'pendingFeedback');
});

test('the guide distinguishes English letter practice, Chinese tones and reading for evidence',()=>{
 const {run,elem}=lesson(false),s=elem('#companion').dataset;
 elem('canvas').getContext=()=>({beginPath(){},moveTo(){},lineTo(){},stroke(){},fillText(){}});
 run('basics(0)');assert.equal(s.scene,'letters');
 run('switchLang(2);basics(0)');assert.equal(s.scene,'tones');
 assert.match(elem('#buddyText').textContent,/نغمة|النغم/);
 run('library()');assert.equal(s.scene,'library');
 run('readStory(0)');assert.equal(s.scene,'story');
 for(const i of [0,1,2]) Object.assign(elem('#sq'+i),{querySelectorAll:()=>[],querySelector:()=>({classList:{add(){}}})});
 run('storyAnswer(0,1,{classList:{add(){}}})');assert.equal(s.scene,'readAgain');assert.notEqual(s.motion,'clap');
 run('storyAnswer(0,0,{})');assert.equal(s.scene,'readAgain');
 run('storyAnswer(1,0,{})');assert.equal(s.scene,'readWin');assert.equal(s.motion,'clap');
 run('storyAnswer(2,0,{})');assert.equal(s.scene,'practiceMore');assert.equal(run('d.read[0]'),2);
});

test('all declared advice pairs can be requested without changing the language or the learner record',()=>{
 const {run,elem,io}=sandbox(false),record=run('JSON.stringify(user)'),old=io();
 const keys=[...asset('companion.js').matchAll(/^  (\w+):\[/gm)].map(m=>m[1]);
 assert.equal(new Set(keys).size,keys.length);assert.ok(keys.length>=30);
 for(const k of keys){
  run(`window.rahGuide.show(${JSON.stringify(k)})`);
  assert.equal(elem('#companion').dataset.scene,k);
  const before=elem('#buddyText').textContent;
  elem('#buddyNext').onclick();const after=elem('#buddyText').textContent;
  assert.notEqual(before,after);
  for(const s of [before,after]){assert.ok(s.length>8&&s.length<94,k);assert.doesNotMatch(s,/أتقنت|فشلت|عقاب|متقن|غبي|كسول/)}
 }
 assert.deepEqual(io(),old);assert.equal(run('JSON.stringify(user)'),record);
});
