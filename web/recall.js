// Optional, unscored practice. Reuse the paired vocabulary and scenes;
// no user text, audio, timer, persistent state or grading side effects.
function recallSet(title,entries){
 const cards=entries.map(([i,key])=>({w:units[i].words.find(w=>w[1]===key),row:scenes[i]}));
 return {title,cards}
}
const recallSets=[
 recallSet('في المدرسة',[[1,'Book'],[2,'Blue'],[6,'Three'],[18,'Eraser']]),
 recallSet('من حولي',[[3,'Cat'],[5,'Apple'],[8,'Hot'],[15,'Kitchen']])
];
let recall;
function gapText({w,row}){return getLine(row).replace(w[L].toLowerCase(),'____')}
function recallMenu(){
 const sets=recallSets.map(({title,cards},i)=>
  '<section class="box recallSet"><h2>'+title+'</h2><p>'+cards.map(c=>c.w[0]).join(' · ')+'</p><div class="actions">'+
  btn('تذكّر الكلمة','startRecall('+i+',false)')+btn('أكمل الجملة','startRecall('+i+',true)','btn pale')+'</div></section>').join('');
 render('<div class="lesson">'+back('تذكّر ثم قارن')+'<p class="recallIntro">أربع بطاقات بلا خيارات. حاول في ذهنك ثم قارن بالمثال. لا نُسجّل صوتك أو إجابتك، ولا تتغيّر النجوم.</p>'+sets+'</div>','recall')
}
function startRecall(group,cloze){
 const set=recallSets[group];
 recall={cloze,title:set.title,cards:shuffle(set.cards),again:[],index:0,shown:false};
 drawRecall()
}
function drawRecall(){
 const {cards,again,index,title,cloze,shown}=recall;
 const retry=index>=cards.length,n=retry?index-cards.length:index,round=retry?again:cards;
 const card=round[n],{w,row}=card,lang=L===1?'en':'zh-CN';
 const prompt=cloze?'ما الكلمة الناقصة؟':L===1?'كيف تقولها بالإنجليزية؟':'كيف تقولها بالصينية؟';
 const example=shown?getLine(row)+(L===2?'。':''):gapText(card);
 const line='<p class="exampleLine" lang="'+lang+'" dir="ltr">'+example+'</p>';
 const answer=target(w)+'<p>'+w[0]+'</p><div class="recallExample">'+line+
  (L===2?'<p class="pin" dir="ltr" lang="zh-Latn">'+row[3]+'</p>':'')+'<p>'+row[0]+'</p></div>';
 const cue='<p class="dim">'+prompt+'</p>'+(cloze?line:'')+'<h2>'+ (cloze?row[0]:w[0])+'</h2>';
 const actions=shown?btn(retry?'تابع':'تذكّرتها','rateRecall(false)')+(retry?'':btn('أعدها في النهاية','rateRecall(true)','btn pale')):btn('اكشف وقارن','showRecall()');
 const marker=(retry?'محاولة أخرى':'بطاقات '+title)+' · '+(n+1)+' من '+round.length;
 render('<div class="lesson">'+back(cloze?'أكمل الجملة':'تذكّر الكلمة','recallMenu()')+
  bar(n+1,round.length)+'<section class="box recallBox"><div id="recallCue" role="group" aria-describedby="recallPrompt" aria-label="'+marker+'"><small>'+marker+'</small>'+
  '<div id="recallPrompt">'+(shown?answer:cue)+'</div></div><div class="actions">'+actions+'</div><small class="roundNote">تقييم ذاتي بلا نقاط. لا تُحفظ الجولة عند مغادرتها.</small></section></div>',shown?'compare':cloze?'gap':'retrieve');
 focusHere('#recallCue',true)
}
function showRecall(){
 if(!recall||recall.shown)return;
 recall.shown=true;drawRecall()
}
function rateRecall(repeat){
 if(!recall?.shown)return;
 const {index,cards,again}=recall;
 if(repeat&&index<cards.length)again.push(cards[index]);
 recall.shown=false;recall.index++;
 if(recall.index<cards.length+again.length)return drawRecall();
 recall=null;
 const follow=again.length?'عد غدًا إلى: '+again.map(c=>c.w[0]).join('، ')+'.':'جرّب غدًا وضع كلمة في جملة من عندك.';
 render('<section class="box"><h2>انتهت الجولة</h2><p>'+follow+'</p><p class="dim">هذا تدريب ذاتي، لم نغيّر نجومك.</p><div class="actions">'+btn('اختر جولة','recallMenu()')+btn('الألعاب','go(2)','btn pale')+'</div></section>','reflection')
}
