// Dependency-free smoke tests. Run only on your own trusted code.
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const root=join(__dirname,'web');
const read=file=>readFileSync(join(root,file),'utf8');
const html=read('index.html');
for(const file of (html+read('ui3.css')+read('sound.css')+read('companion.css')).matchAll(/(?:src="|href="|url\(["']?)([^"')]+)/g)){
  if(file[1].startsWith('#'))assert.ok(html.includes(`id="${file[1].slice(1)}"`),file[1]);
  else assert.ok(existsSync(join(root,file[1])),file[1]);
}
const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(x=>x[1]);
function sandbox(demo){
 const byId=new Map();
 const elem=id=>{if(!byId.has(id))byId.set(id,{dataset:{},addEventListener(){},showModal(){this.open=true},close(){this.open=false},textContent:'',innerHTML:''});return byId.get(id)};
 let writes=0,reads=0,stored=null;
 const ctx=vm.createContext({
  document:{getElementById:elem,querySelector:id=>id==='#voicePick'?null:elem(id),addEventListener(){}},
  window:{addEventListener(){},scrollTo(){}},navigator:{},clearTimeout(){},
  localStorage:{getItem(k){assert.equal(k,'rahalV1');reads++;return stored},setItem(k,v){assert.equal(k,'rahalV1');writes++;stored=v}},
  location:{search:demo?'?demo=1':''}, URLSearchParams
 });
 for(const name of scripts)vm.runInContext(read(name),ctx,{filename:name,timeout:2000});
 const run=expr=>vm.runInContext(expr,ctx,{timeout:2000});
 return {run,elem,io:()=>({reads,writes,stored})};
}
module.exports={sandbox};
function load(demo){
 const {run,elem,io:stats}=sandbox(demo);
 assert.equal(run('stages.length'),5);
 assert.equal(run('stories.length'),10);
 assert.equal(run('units.length'),60);
 assert.equal(run('words.length'),365);
 assert.equal(run('units.filter(complete).length'),demo?12:0);
 assert.equal(run('passed(0)'),demo);
 function snapshot(){return run('JSON.stringify([user,L,d===user[L],page])')}
 function readReport(){
  const before=snapshot(),io=stats();
  assert.equal(run('typeof progressText'),'function');
  const text=run('progressText()');
  assert.equal(snapshot(),before);
  assert.deepEqual(stats(),io);
  return text;
 }
 const original=readReport();
 assert.equal(original.includes('بيانات تجريبية'),demo);
 const [en,zh]=original.split('الصينية');
 assert.ok(en.includes('الإنجليزية'));
 for(const [section,n,l,p] of [[en,76,12,1],[zh,18,3,0]]){
  assert.ok(section.includes(`نجوم التدريب: ${demo?n:0} من 365`));
  assert.ok(section.includes(`الدروس المكتملة: ${demo?l:0} من 60`));
  assert.ok(section.includes(`المراحل المجتازة: ${demo?p:0} من 5`));
  for(const name of run('stages.map(s=>s[0])'))assert.ok(section.includes(name));
  assert.equal(section.match(/الخطوة التالية:/g)?.length,1);
 }
 assert.equal(original.match(/لم يُختبر/g)?.length,demo?9:10);
 assert.ok(zh.includes(`الدروس: ${demo?3:0} من 12 · القصص: 0 من 2`));
 if(demo){
  assert.match(en,/الدروس: 12 من 12 · القصص: 2 من 2 · أفضل اختبار: 13 من 15/);
  assert.match(en,/الخطوة التالية: .*من أنا؟/);
  assert.match(zh,/الخطوة التالية: .*الحيوانات/);
 }else assert.match(en,/الخطوة التالية: .*التحيات/);
 run('switchLang(2)');assert.equal(readReport(),original);
 run('switchLang(1)');assert.equal(readReport(),original);
 if(demo){
  assert.match(elem('#app').innerHTML,/13 \/ 15/);
  assert.equal(run('d.exams[0]=11;passed(0)'),false);
  assert.equal(run('d.exams[0]=12;passed(0)'),true);
  assert.equal(run('d.read[1]=2;passed(0)'),false);
  assert.equal(run('d.read[1]=3;d.built[0]=false;passed(0)'),false);
 }
 run('go(3);switchLang(2)');
 assert.match(elem('#app').innerHTML,/سجلّ المراحل/);
 assert.equal(run('units.filter(complete).length'),demo?3:0);
 assert.equal(run('passed(0)'),false);
 // Separate synthetic cases after the original navigation checks.
 run('d.stage=4;d.exams={0:0};d.notes="PRIVATE_TEST"');
 const zero=readReport().split('الصينية')[1];
 assert.match(zero,/أفضل اختبار: 0 من 15/);
 assert.match(zero,/المراحل المجتازة: 0 من 5/);
 assert.doesNotMatch(zero,/PRIVATE_TEST/);
 run('d.built={};for(const w of words)d[w[1]]=2');
 const next=()=>readReport().split('الصينية')[1].split('الخطوة التالية: ')[1].split('\n')[0];
 assert.match(next(),/ركّب جملة درس/);
 run('for(const u of units)d.built[u.i]=true;d.read={0:2}');
 assert.match(next(),/القصة الأولى/);
 run('d.read[0]=3');assert.match(next(),/القصة الثانية/);
 run('d.read[1]=3');assert.match(next(),/أعد اختبار/);
 run('d.exams={}');assert.match(next(),/ابدأ اختبار/);
 run('stories.forEach((_,i)=>d.read[i]=3);stages.forEach((_,i)=>d.exams[i]=12)');
 assert.match(next(),/راجع/);
 assert.match(readReport(),/المراحل المجتازة: 5 من 5/);
 assert.match(elem('#app').innerHTML,/تقرير تقدّمي/);
 const before=snapshot(),io=stats();
 run('openProgress()');
 assert.equal(elem('#progressText').value,readReport());
 assert.match(elem('#studio').innerHTML,/نسخ التقرير/);
 run('closeStudio()');
 assert.equal(snapshot(),before);assert.deepEqual(stats(),io);
 const {reads,writes,stored}=stats();
 if(demo)assert.equal(reads+writes,0);
 else {assert.ok(reads && writes);assert.equal(JSON.parse(stored).lang,2);assert.equal(run('persistent'),true)}
}
if(require.main===module){
load(false);load(true);
console.log("PASS - assets, curriculum, progress thresholds, languages, demo storage isolation");
console.log("PASS - bilingual report, empty/demo/full records, zero vs missing, next steps, read-only dialog");
}
