const studio=$('#studio');
function deviceHelp(nav){
 const ua=nav.userAgent||'';
 if(/Android|Xiaomi|Redmi|HyperOS/i.test(ua)||nav.userAgentData?.platform==='Android')
 return {browser:'Chrome',permission:'افتح الرابط في Chrome. من إعدادات Chrome اختر «إعدادات المواقع» ثم «الميكروفون» وراجع إذن رحّال. تحقّق أيضًا من إذن الميكروفون لتطبيق Chrome في إعدادات الجهاز.',advice:'افتح رحّال في Chrome مباشرة. إذا تعذّر التصحيح، جرّب إملاء لوحة المفاتيح أو «سجّل واسمع».'};
 if(/iPhone|iPad|iPod/i.test(ua)||(nav.platform==='MacIntel'&&nav.maxTouchPoints>1))
 return {browser:'Safari',permission:'راجع إذن الميكروفون للموقع في Safari وتحقّق من تفعيل Siri مع وليّ أمرك.',advice:'جرّب Safari مع تفعيل Siri أو استخدم «سجّل واسمع».'};
 return {browser:'Chrome',permission:'من إعدادات المتصفّح راجع إذن الميكروفون للموقع، ومن إعدادات الجهاز راجع إذن الميكروفون للمتصفّح.',advice:'جرّب Chrome مباشرة أو إملاء لوحة المفاتيح أو «سجّل واسمع».'}
}
const micHelp=deviceHelp(navigator);
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const synth=window.speechSynthesis;
const langCode=()=>L===1?'en-US':'zh-CN';
const clean=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let rec=null,recording=null,recordStream=null,playback=null,localUrl='',audioTimer,voiceJob=null,sessionN=0,sessionTimer,autoReady=false,cur=null,round=null,chunks=[],testVoiceList=[],wordPieces=[],pieceFocus='',toneTask=null;
function speakButton(a,size=''){return btn(icon('mic')+'تدرّب على النطق',a,'train '+size)}
function voicePool(){
 let code=v=>v.lang.toLowerCase().replaceAll('_','-');
 let valid=v=>L===1?/^en(-|$)/.test(code(v)):/^(zh(-hans)?(-cn|-sg)?|cmn(-hans)?(-cn|-sg)?)$/.test(code(v));
 function priority(v){
  let n=v.name,alt=code(v),rank=0;
  if(/premium|enhanced|neural|natural|高质量|增强|مُحسّن|محسّن/i.test(n))rank+=60;
  if(/compact|espeak|eloquence|robot|whisper|novelty|bells|bad news|good news|trinoids|albert|hysterical|boing|zarvox|bubbles|jester|organ|cello|bahh|junior|wobble|deranged/i.test(n))rank-=160;
  if(/samantha|ava|allison|ting.?ting|mei.?jia|li.?mu|yu.?shu|xiaoxiao|siri|google|aaron|aria|jenny/i.test(n))rank+=10;
  if(alt===langCode().toLowerCase()||alt==='zh-hans-cn')rank+=32;
  if(v.localService)rank+=9;
  if(v.default)rank+=2;
  return rank
 }
 return voiceList.filter(valid).filter(v=>navigator.onLine!==false||v.localService).sort((a,b)=>priority(b)-priority(a))
}
function voiceID(v){return v.lang+'|'+(v.voiceURI||v.name)+'|'+v.name}
function selectedVoice(){let a=voicePool();return a.find(v=>voiceID(v)===d.voice)||a[0]}
function initStudio(){
 function update(){voiceList=synth?.getVoices?.()||[];if($('#voicePick'))fillVoices()}
 update();synth?.addEventListener?.('voiceschanged',update);
 studio.addEventListener('cancel',e=>{e.preventDefault();closeStudio()});
 studio.addEventListener('click',e=>{if(e.target===studio){let b=studio.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeStudio()}});
 window.addEventListener('pagehide',closeStudio);document.addEventListener('visibilitychange',()=>{if(document.hidden){stopAudio();cancelMic();clearPlayback();if($('#speechFeedback')){message('توقّف الميكروفون عند مغادرة الصفحة.');controls()}}})
}
function stopAudio(){
 stamp++;clearTimeout(audioTimer);voiceJob=null;
 if(playback){playback.pause();playback=null}
 try{synth?.cancel()}catch{}
}
function warnAudio(msg){if($('#soundInfo'))$('#soundInfo').textContent=msg;else notify(msg)}
function say(t=activeSound,slow=false){
 if(!t?.trim())return warnAudio('اكتب شيئًا أولًا.');
 if(rec||recording||recordStream||toneTask||studio.dataset.busy==='1'){cancelMic();controls();message('توقفت المحاولة. استمع ثم حاول من جديد.')}
 stopAudio();const current=stamp,language=langCode();
 let hint='تعذّر النطق. جرّب صوتًا آخر من إعدادات الصوت وتأكد من توفر صوت '+(L===1?'إنجليزي':'صيني مندريني')+' على جهازك.';
 if(!synth||!window.SpeechSynthesisUtterance)return warnAudio(hint);
 if($('#soundInfo'))$('#soundInfo').textContent='';
 voiceList=synth.getVoices?.()||voiceList;
 let voice=selectedVoice(),rate=slow?.65:([.82,.95,1.05][d.speed??1]||.95);
 let s=t.trim().replace(/\s+/g,' ');
 if(L===1&&/^read$/i.test(s))s='reed';
 if(L===2)s=s.replaceAll('我先洗水果然后切水果','我先洗水果，然后切水果').replace('为了建造桥梁我','为了建造桥梁，我').replace('如果下雨我','如果下雨，我').replace('好我们','好，我们').replace('当然我','当然，我').replace('我要一杯茶不加糖','我要一杯茶，不加糖');
 let phrases=s.length>(L===1?95:28)?s.match(/[^。！？!?.]+[。！？!?.]?/g)||[s]:[s];
 let n=0;
 function read(fallback=false){
  if(current!==stamp||n>=phrases.length)return;
  let settled=false;
  function failed(){if(settled||stamp!==current)return;settled=true;clearTimeout(audioTimer);if(!fallback&&voice){try{synth.cancel()}catch{}read(true)}else{voiceJob=null;warnAudio(hint)}}
  try{
   let u=new SpeechSynthesisUtterance(phrases[n].trim());voiceJob=u;u.lang=language;
   if(voice&&!fallback){u.voice=voice;u.lang=voice.lang}
   u.rate=rate;u.pitch=1;u.volume=1;
   u.onstart=()=>{if(current===stamp&&!settled)clearTimeout(audioTimer)};
   u.onerror=failed;
   u.onend=()=>{if(current!==stamp||settled)return;settled=true;clearTimeout(audioTimer);voiceJob=null;n++;read(fallback)};
   if(synth.paused)synth.resume();audioTimer=setTimeout(failed,5200);synth.speak(u)
  }catch{failed()}
 }
 read()
}
function openBox(title,html){
 studio.innerHTML='<div class="studioHead"><h2 id="studioTitle">'+title+'</h2><button aria-label="إغلاق" class="closeVoice" onclick="closeStudio()">×</button></div><div class="studioBody">'+html+'</div>';
 if(!studio.open){if(studio.showModal)studio.showModal();else studio.setAttribute('open','')}
 studio.scrollTop=0
}
function closeStudio(){
 stopAudio();cancelMic();clearPlayback();cur=null;round=null;
 if(studio.open){if(studio.close)studio.close();else studio.removeAttribute('open')}
 studio.innerHTML=''
}
function configureVoice(){
 stopAudio();cancelMic();clearPlayback();
 openBox('إعدادات الصوت', '<p class="dim">اختر الصوت الأنسب للغة '+(L===1?'الإنجليزية':'الصينية')+'. تُحفظ إعدادات كل لغة على حدة.</p><label for="voicePick">صوت القراءة</label><select class="field" id="voicePick" dir="auto" onchange="chooseVoice(this.value)"></select><div id="voiceName" class="dim"></div><label>سرعة القراءة</label><div class="rates">'+['هادئة','عادية','سريعة'].map((t,i)=>btn(t,'chooseSpeed('+i+')',i===(d.speed??1)?'on':'')).join('')+'</div><div class="sample"><b dir="ltr">'+(L===1?'Hello! Let’s learn together.':'你好！我们一起学习吧。')+'</b>'+btn(icon('sound')+'جرّب الصوت','sampleVoice()','audio')+'</div><div id="soundInfo" role="status"></div><p class="dim">الأصوات المتاحة تأتي من الجهاز والمتصفّح. بعض الأصوات تحتاج إلى الإنترنت. جرّب صوتًا محسّنًا إن ظهر في القائمة.</p><div class="actions">'+btn('تم',cur?'displayPractice()':'closeStudio()')+'</div>');fillVoices()
}
function fillVoices(){
 testVoiceList=voicePool();
 $('#voicePick').innerHTML='<option value="-1">اختيار تلقائي</option>'+testVoiceList.map((v,i)=>'<option value="'+i+'">'+clean(v.name)+' · '+clean(v.lang)+(v.localService?' · على الجهاز':'')+'</option>').join('');
 $('#voicePick').value=String(testVoiceList.findIndex(v=>voiceID(v)===d.voice));
 $('#voiceName').textContent=selectedVoice()?'الصوت الحالي · '+selectedVoice().name:'سنجرب صوت اللغة الافتراضي على جهازك.'
}
function chooseVoice(n){d.voice=testVoiceList[n]?voiceID(testVoiceList[n]):'';save();fillVoices();sampleVoice()}
function chooseSpeed(n){d.speed=n;save();document.querySelectorAll('.rates button').forEach((b,i)=>b.classList.toggle('on',i===n));sampleVoice()}
function sampleVoice(){say(L===1?'Hello! Let’s learn together.':'你好！我们一起学习吧。')}
const numberEN='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const numberZH='零 一 二 三 四 五 六 七 八 九 十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十'.split(' ');
function englishParts(s){
 s=s.replaceAll('’',"'");
 if(/[^\x00-\x7F]/.test(s))return [];
 return s.toLowerCase().replace(/(\d+):30\b/g,'half past $1').replace(/\d+/g,n=>numberEN[+n]||n)
 .replace(/\b(i'm|what's|how's|let's|i'll|we'll|can't|won't|doesn't|it's|don't|you're|isn't|i've|we're|i'd|didn't|cannot)\b/g,k=>({"i'm":'i am',"what's":'what is',"how's":'how is',"let's":'let us',"i'll":'i will',"we'll":'we will',"can't":'can not',"won't":'will not',"doesn't":'does not',"it's":'it is',"don't":'do not',"you're":'you are',"isn't":'is not',"i've":'i have',"we're":'we are',"i'd":'i would',"didn't":'did not',cannot:'can not'})[k])
 .replace(/\bcolour\b/g,'color').replace(/\bcolours\b/g,'colors').replace(/\bokay\b/g,'ok').replace(/\bschool bag\b/g,'schoolbag').replace(/\s+/g,' ').replace(/'/g,'').match(/[a-z0-9]+/g)||[]
}
function zhParts(s){
 const variants='書书 謝谢 對对 嗎吗 麼么 個个 愛爱 們们 氣气 來来 們们 會会 這这 裡里 馬马 國国 體体 學学 師师 車车 藍蓝 紅红 綠绿 黃黄 兩两 說说 話话 歲岁 門门 貓猫 鳥鸟 魚鱼 開开 點点 時时 兒儿 飯饭 夢梦 鉛铅 筆笔 錢钱 雲云 媽妈 買买 頭头 醫医 讀读 從从 寫写 見见'.split(' ');
 let txt=s.normalize('NFKC').replace(/(\d+):30/g,'$1点半').replace(/\d+/g,n=>numberZH[+n]||n);
 for(let v of variants)txt=txt.replaceAll(v[0],v[1]);
 return txt.match(/[\u3400-\u9fff\da-zA-Z]/g)||[]
}
function speechParts(s,l){return l===1?englishParts(s):zhParts(s)}
function compareSpeech(goal,heard,l){
 let a=speechParts(goal,l),b=speechParts(heard,l).slice(0,150);
 const equal=(x,y)=>x===y||(l===2&&((['他','她','它'].includes(x)&&['他','她','它'].includes(y))||(['两','二'].includes(x)&&y==='二'&&/\d/.test(heard))));
 let dp=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i===0?j:i));
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)dp[i][j]=Math.min(dp[i-1][j-1]+Number(!equal(a[i-1],b[j-1])),dp[i-1][j]+1,dp[i][j-1]+1);
 let i=a.length,j=b.length,bad=[],extra=[];
 while(i||j){
  if(i&&j&&equal(a[i-1],b[j-1])&&dp[i][j]===dp[i-1][j-1]){i--;j--}
  else if(i&&j&&dp[i][j]===dp[i-1][j-1]+1){bad.unshift(--i);j--}
  else if(i&&dp[i][j]===dp[i-1][j]+1)bad.unshift(--i);
  else extra.unshift(b[--j])
 }
 return {a,b,bad,extra,matched:a.length>0&&dp[a.length][b.length]===0}
}
function practice(row,opts={}){
 round=null;cur={row,...opts};displayPractice()
}
function practiceLine(i){
 const row=speechRows[i],parts=getLine(row).match(/[^.!?。！？]+[.!?。！？]?/g)||[getLine(row)];
 if(parts.length===1)return practice(row);
 const zh=row[3].split(/[.?!。！？]+/).map(s=>s.trim()).filter(Boolean);
 const ar=row[0].split(/[.؟!]+/).map(s=>s.trim()).filter(Boolean);
 let list=parts.map((s,n)=>{let a=row.slice();a[L]=s.trim();a[3]=zh[n]||'';a[0]=ar[n]||'ردّد هذا الجزء';return a});
 beginRound(list,'مقطع القصة')
}
function practiceBasics(){
 let i=basicIndex;
 if(L===1)return practice([abc[i].replace('_',' '),letters[i],'','']);
 let t=tones[i];practice([t[2],'',t[0],t[1]],{tone:i})
}
function keyboardCheck(){
 const box=$('#keyboardVoice');
 const text=box.value.trim();
 if(!speechParts(text,L).length){box.focus();return}
 if(speechParts(text,L).length>130)return message('جرّب مقطعًا أقصر.');
 feedback(text,false);box.value='';$('#byKeyboard').open=false;
 $('#speechFeedback').scrollIntoView({block:'nearest'})
}
function voiceReport(){
 const c=Object.keys(d.said||{}).length,r=Object.keys(d.repeatSpeech||{}).length;
 return '<section class="box voiceReport"><h3>'+icon('mic')+' تدريبي على النطق</h3><p>تعرّف الجهاز على '+c+' كلمة أو عبارة من القاموس.</p>'+bar(c,words.length)+'<div class="actions">'+btn('جولة جديدة','speechRound()')+(r?btn('أعد المحاولة · '+r,'speechRound(true)','btn pale'):'')+'</div></section>'
}
function speechRound(retry=false){
 let ids=Object.keys(d.repeatSpeech||{}).map(i=>words[i]).filter(Boolean);
 let pool=stagePool(),known=pool.filter(mastered);
 let list=retry?ids:shuffle([...new Set([...ids.filter(w=>pool.includes(w)),...shuffle(known),...shuffle(pool)])]);
 if(!retry){let preferred=Array.from(new Set([...ids.filter(w=>pool.includes(w)),...shuffle(known)]));list=Array.from(new Set([...preferred,...list]))}
 beginRound(list.slice(0,5),retry?'كلمات المراجعة':'استوديو النطق')
}
function beginRound(list,title){
 if(!list.length)return notify('لا توجد كلمات للمراجعة الآن.');
 round={list,title,idx:0,wins:new Set()};cur={row:list[0]};displayPractice()
}
function moveVoice(){
 if(++round.idx<round.list.length){cur={row:round.list[round.idx]};displayPractice();return}
 const n=round.wins.size;
 stopAudio();cancelMic();clearPlayback();cur=null;
 openBox('انتهت الجولة','<div class="symbol">🌟</div><h3>تعرّف الجهاز على '+n+' من '+round.list.length+'</h3><p class="dim">تُحتسب محاولات التصحيح التلقائي فقط. التسجيل للاستماع الذاتي.</p><div class="actions">'+btn('جولة أخرى','speechRound()')+btn('تم','closeStudio()','btn pale')+'</div>')
}
function splitTargets(txt,l){
 if(l===1)return txt.match(/[a-zA-Z0-9’']+/g)||[];
 if(typeof Intl!=='undefined'&&Intl.Segmenter)return Array.from(new Intl.Segmenter('zh',{granularity:'word'}).segment(txt)).filter(x=>x.isWordLike).map(x=>x.segment);
 return zhParts(txt)
}
function displayPractice(){
 stopAudio();cancelMic();clearPlayback();pieceFocus='';
 let {row}=cur,txt=getLine(row);wordPieces=splitTargets(txt,L);
 let pieces=wordPieces.length>1?'<div class="focusLabel">اضغط على جزء لسماعه وحده</div><div class="pieces" dir="ltr">'+wordPieces.map((w,i)=>btn(clean(w),'say(wordPieces['+i+'],true)','part')).join('')+'</div>':'';
 openBox(round?round.title:'تدرّب على النطق',
 '<div class="voiceTarget">'+(round?'<small>المحاولة '+(round.idx+1)+' من '+round.list.length+'</small>':'')+
 '<strong class="modelText" dir="ltr" lang="'+langCode()+'">'+clean(txt)+'</strong>'+(L===2?'<div dir="ltr" class="pin">'+clean(row[3])+'</div>':'')+
 '<div>'+clean(row[0])+'</div><div class="actions">'+btn(icon('sound')+'استمع','sayModel()','audio')+btn('ببطء','sayModel(true)','audio')+'<button class="audio tune" aria-label="إعدادات الصوت" onclick="configureVoice()">'+icon('sliders')+'</button></div><div id="soundInfo" role="status"></div></div>'+pieces+
 '<div id="speechFeedback" role="status" aria-live="polite"></div><div id="micControls"></div>'+
 '<p class="microNote">يقارن التمرين الكلمات التي فهمها الجهاز بالهدف. لا يقيس دقّة مخارج الحروف أو النغمات.</p>'+
 (round?'<div class="roundNext">'+btn(round.idx===round.list.length-1?'النتيجة':'الكلمة التالية '+icon('left'),'moveVoice()','link')+'</div>':'')+
 '<details class="privacy"><summary>كيف أفعّل الميكروفون؟</summary><p>استأذن وليّ أمرك، ثم اضغط «انطق الآن» واسمح باستخدام الميكروفون عندما يُطلب منك ذلك. إذا لم يعمل، '+micHelp.permission+'</p><p>قد يتطلب التصحيح اتصالًا بالإنترنت. إذا تعذّر، استخدم التسجيل للمقارنة بنفسك.</p></details>'+
 '<details id="byKeyboard"  class="privacy"><summary>تعذّر الميكروفون؟ جرّب إملاء لوحة المفاتيح</summary><p>بإذن وليّ أمرك، اختر لوحة مفاتيح '+(L===1?'إنجليزية':'صينية')+' واضغط ميكروفونها إن وُجد، ثم انطق العبارة. قد يعالج الجهاز الصوت عبر الإنترنت. تتم مقارنة النص فقط ولا تُحتسب نجمة.</p><form onsubmit="keyboardCheck();return false"><input dir="ltr" autocomplete="off" autocapitalize="off" autocorrect="off" maxlength="240" aria-label="إملاء لوحة المفاتيح" id="keyboardVoice" class="field" placeholder="…" required><button class="audio" type="submit">قارن النص</button></form></details>'+
 '<details class="privacy"><summary>الصوت والخصوصية</summary><p>استأذن وليّ أمرك قبل استخدام الميكروفون. قد ترسل خدمة المتصفّح صوتك إلى خوادمها للتعرّف عليه. رحّال لا يرفع التسجيلات ولا يحفظ نصّ ما قلته. يحتفظ على الجهاز برقم الكلمة ونتيجة المحاولة فقط. «سجّل واسمع» يعمل في هذه الصفحة ويحذف المقطع عند الإغلاق.</p></details>');
 controls()
}
function sayModel(slow=false){say(getLine(cur.row),slow)}
function message(t){if($('#speechFeedback'))$('#speechFeedback').textContent=t}
function controls(){
 if(!$('#micControls'))return;
 let local=!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder);
 let m=SR?btn(icon('mic')+'انطق الآن','askRecognition()','btn micStart'):'<p class="dim">التصحيح الصوتي غير متاح هنا. '+micHelp.advice+'</p>';
 if(local)m+=btn('⏺ سجّل واسمع','localRecord()','btn pale');
 if(localUrl)m+=btn(icon('sound')+'تسجيلي','hearRecording()','audio')+btn('احذف تسجيلي','clearPlayback();controls()','link');
 if(cur?.tone!==undefined&&cur.tone<4&&navigator.mediaDevices?.getUserMedia&&(window.AudioContext||window.webkitAudioContext))m+=btn('〽 قارن مسار النغمة','measurePitch()','audio');
 $('#micControls').innerHTML='<div class="actions">'+m+'</div>'+(!local&&!SR?'<p>ردّد بعد النموذج، ثم استمع إليه ببطء.</p>':'')
}
function askRecognition(){
 if(autoReady)return listen();
 $('#micControls').innerHTML='<div class="consent"><strong>قبل تشغيل الميكروفون</strong><p>اطلب إذن وليّ أمرك. قد يرسل المتصفّح صوتك لخدمة التعرّف على الكلام عبر الإنترنت. يمكنك اختيار التسجيل المحلي دون إرسال الصوت للتصحيح.</p><div class="actions">'+btn('أوافق، ابدأ الاستماع','autoReady=true;listen()')+btn('رجوع','controls()','btn pale')+'</div></div>';
 $('#micControls').scrollIntoView({block:'nearest'})
}
function micUI(t,action){
 studio.dataset.busy='1';$('#micControls').innerHTML='<div class="listening"><span class="pulses">●</span> '+t+' '+btn('إيقاف',action,'stopMic')+'</div>';$('#micControls').scrollIntoView({block:'nearest'})
}
function releaseStream(){if(recordStream)recordStream.getTracks().forEach(t=>t.stop());recordStream=null}
function cancelMic(){
 sessionN++;clearTimeout(sessionTimer);studio.dataset.busy='0';
 let old=rec;rec=null;if(old)try{old.abort()}catch{}
 let track=recording;recording=null;if(track&&track.state!=='inactive')try{track.stop()}catch{}
 if(toneTask){cancelAnimationFrame(toneTask.frame);toneTask.ctx.close().catch(()=>{});toneTask=null}
 releaseStream()
}
function clearPlayback(){
 if(playback)playback.pause();playback=null;
 if(localUrl)URL.revokeObjectURL(localUrl);localUrl='';chunks=[]
}
function micFail(code){
 cancelMic();
 let errs={'not-allowed':'الميكروفون أو التعرّف على الكلام غير مسموح. اطلب المساعدة من وليّ أمرك. '+micHelp.permission,'service-not-allowed':'خدمة التعرّف غير متاحة. '+micHelp.advice,'audio-capture':'لم نصل للميكروفون. تأكّد أن تطبيقًا آخر لا يستخدمه.','no-speech':'لم أسمع كلامًا واضحًا. اقترب من الميكروفون وحاول مرة أخرى.','network':'تعذّر الاتصال بخدمة الصوت. تأكّد من الإنترنت أو جرّب سجّل واسمع.','language-not-supported':'الجهاز لا يدعم التعرّف على هذه اللغة. جرّب سجّل واسمع.'};
 message(errs[code]||'تعذّر استخدام الميكروفون الآن. '+micHelp.advice);controls()
}
function listen(){
 stopAudio();cancelMic();clearPlayback();let id=sessionN;
 if(!SR)return micFail('service-not-allowed');
 message('قل العبارة الظاهرة فقط، ثم انتظر قليلًا.');
 micUI('تجهيز الميكروفون…','finishListening()');
 try{
  let r=rec=new SR();r.lang=L===1?(selectedVoice()?.lang||'en-US').replaceAll('_','-').match(/^en-[a-z]{2}\b/i)?.[0]||'en-US':'zh-CN';
  r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
  r.onstart=()=>{if(id!==sessionN)return;clearTimeout(sessionTimer);micUI('أسمعك الآن…','finishListening()');sessionTimer=setTimeout(finishListening,Math.min(20000,6000+speechParts(getLine(cur.row),L).length*650))};
  r.onresult=e=>{
   if(id!==sessionN)return;
   let text=Array.from(e.results).map(x=>x[0]?.transcript||'').join(L===1?' ':'').trim();
   if(!text||!speechParts(text,L).length)return micFail('no-speech');
   cancelMic();feedback(text);controls()
  };
  r.onerror=e=>{if(id===sessionN)micFail(e.error)};
  r.onnomatch=r.onend=()=>{if(id===sessionN)micFail('no-speech')};
  sessionTimer=setTimeout(()=>micFail('network'),25000);r.start()
 }catch{micFail('service-not-allowed')}
}
function finishListening(){
 if(!rec)return;let id=sessionN;clearTimeout(sessionTimer);
 micUI('أراجع المحاولة…','cancelLocal()');
 sessionTimer=setTimeout(()=>{if(id===sessionN)micFail('network')},5500);
 try{rec.stop()}catch{if(id===sessionN)micFail('no-speech')}
}
function tipFor(t){
 let a=t.toLowerCase();
 if(L===2){
  let m=cur.row[3].normalize('NFD').match(/[\u0304\u0301\u030c\u0300]/);
  let hints={'\u0304':'ثابتة ومرتفعة →','\u0301':'تصعد ↗','\u030c':'تنخفض ثم ترتفع في النطق المنفرد ↘↗','\u0300':'تهبط بسرعة ↘'};
  if(zhParts(getLine(cur.row)).length===1&&m)return 'انتبه للنغمة. '+hints[m[0]];
  return 'ردّد المقطع ببطء، وانتبه لعلامات النغمات فوق حروف Pinyin.'
 }
 if(/^(thank|think|thir|three|thin)/.test(a))return 'جرّب صوت th مثل الثاء في «ثلاثة»، ثم أكمل الكلمة.';
 if(/^(the|this|that|there)/.test(a))return 'ابدأ بصوت th القريب من الذال في «ذهب».';
 if(a.startsWith('p'))return 'أغلق شفتيك ثم افتحهما مع دفعة هواء خفيفة لصوت P.';
 if(a.startsWith('v'))return 'المس شفتك السفلى بأسنانك العليا واجعل صوت V يهتزّ قليلًا.';
 if(a.startsWith('w'))return 'ضمّ شفتيك قليلاً في بداية صوت W ثم افتحهما.';
 if(a.endsWith('ing'))return 'في نهاية ing اجعل الصوت يمرّ من الأنف، وتجنّب إضافة جيم بعدها.';
 if(a.endsWith('s'))return 'استمع إلى آخر الكلمة جيدًا. جرّب إعادة الصوت الأخير معها.';
 if(a.startsWith('h'))return 'ابدأ بنفَس خفيف لصوت H.';
 return 'اسمع البداية والنهاية ببطء، وردّد الكلمة ثم أعد الجملة كاملة.'
}
function feedback(text,viaMic=true){
 let t=getLine(cur.row),a=compareSpeech(t,text,L),idx=words.indexOf(cur.row);
 if(viaMic&&idx>=0){
  d.said??={};d.repeatSpeech??={};
  if(a.matched){d.said[idx]=1;delete d.repeatSpeech[idx]}else d.repeatSpeech[idx]=1;
  save()
 }
 if(viaMic&&a.matched&&round)round.wins.add(round.idx);
 let html='<b>'+(a.matched?(viaMic?'أحسنت! تعرّف الجهاز على العبارة ⭐':'النصّ مطابق ✓'):'جرّب مرّة أخرى')+'</b><div>'+(viaMic?'سمع الجهاز':'النصّ الذي أدخلته')+'</div><div dir="ltr" class="heard">'+clean(text.slice(0,230))+'</div>';
 if(!a.matched){
  const k=a.bad[0];
  let focus=a.a[k]||'';
  if(L===2&&focus)focus=wordPieces.find(x=>x.includes(focus))||focus;
  if(L===1&&a.a.length===1)focus=t.replace(/[.!?]$/,'');
  pieceFocus=focus;
  if(a.bad.length)html+='<div class="alignText" dir="ltr">'+a.a.map((x,i)=>a.bad.includes(i)?'<mark>'+clean(x)+'</mark>':clean(x)).join(L===1?' ':'')+'</div><p>'+tipFor(focus)+'</p>'+btn(icon('sound')+'اسمع هذا الجزء · <bdi>'+clean(pieceFocus)+'</bdi>','say(pieceFocus,true)','audio');
  else html+='<p>سمع الجهاز كلمات إضافية. كرّر العبارة وحدها.</p>';
  html+='<p class="dim">قد يخطئ التعرّف، خصوصًا عند وجود ضوضاء.</p>'
 }
 $('#speechFeedback').innerHTML='<div class="voiceResult '+(a.matched?'yes':'retry')+'">'+html+'</div>'
}
async function streamFor(id){
 const s=await navigator.mediaDevices.getUserMedia({audio:true});
 if(id!==sessionN){s.getTracks().forEach(t=>t.stop());return null}
 recordStream=s;return s
}
async function localRecord(){
 stopAudio();cancelMic();clearPlayback();let id=sessionN;
 message('هذا التسجيل مؤقت، للمقارنة بأذنك فقط.');
 micUI('بانتظار الميكروفون…','cancelLocal()');
 try{
  let stream=await streamFor(id);if(!stream)return;
  let mr=recording=new MediaRecorder(stream);
  mr.ondataavailable=e=>{if(id===sessionN&&e.data.size)chunks.push(e.data)};
  mr.onerror=()=>{if(id===sessionN)micFail('audio-capture')};
  mr.onstop=()=>{
   if(id!==sessionN)return;let mime=chunks[0]?.type||mr.mimeType;
   recording=null;cancelMic();
   if(!chunks.length)return micFail('no-speech');
   localUrl=URL.createObjectURL(new Blob(chunks,{type:mime}));chunks=[];
   message('اضغط «تسجيلي» ثم «استمع» وقارن الصوتين.');controls()
  };
  mr.start();micUI('جارٍ التسجيل · ١٥ ثانية كحد أقصى','stopLocal()');sessionTimer=setTimeout(stopLocal,15000)
 }catch(e){if(id===sessionN)micFail(e.name==='NotAllowedError'?'not-allowed':'audio-capture')}
}
function cancelLocal(){cancelMic();message('');controls()}
function stopLocal(){if(recording?.state==='recording'){recording.stop();releaseStream()}}
function hearRecording(){stopAudio();if(!localUrl)return;playback=new Audio(localUrl);playback.play().catch(()=>message('تعذّر تشغيل التسجيل. أعد التسجيل وحاول مرة أخرى.'))}
function pitchHz(buf,sr){
 let energy=0;for(let a of buf)energy+=a*a;
 if(energy/buf.length<.00009)return null;
 const min=Math.floor(sr/545),max=Math.min(Math.floor(sr/85),buf.length>>1);
 let best=0,idx=0;
 for(let j=min;j<=max;j++){
  let cross=0,aa=0,bb=0;
  for(let i=0;i<buf.length-max;i+=2){let a=buf[i],b=buf[i+j];aa+=a*a;bb+=b*b;cross+=a*b}
  let s=2*cross/(aa+bb||1);
  if(s>best){best=s;idx=j}
  if(best>.82&&s<best-.075)break
 }
 return best>.7&&idx>min?sr/idx:null
}
const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
function toneCurve(raw,t){
 if(raw.length<10)return null;
 let center=median(raw),pts=raw.filter(a=>a>center*.62&&a<center*1.62).map(a=>12*Math.log2(a/center));
 if(pts.length<10)return null;
 let sm=pts.map((_,i)=>median(pts.slice(Math.max(0,i-2),i+3))),n=sm.length;
 let a=median(sm.slice(0,Math.ceil(n*.23))),b=median(sm.slice(Math.floor(n*.77))),low=Math.min(...sm.slice(Math.floor(n*.22),Math.ceil(n*.79)));
 let span=Math.max(5,...sm.map(v=>Math.abs(v)));
 let line=sm.map((v,i)=>[Math.round(10+i*280/(n-1)),Math.round(54-v*43/span)].join(',')).join(' ');
 let near=[Math.max(...sm)-Math.min(...sm)<3,b-a>1.9,a-low>1.5&&b-low>1.5,a-b>2.3][t];
 return {line,near}
}
async function measurePitch(){
 stopAudio();cancelMic();clearPlayback();let id=sessionN,ctx;
 message('مدّ صوت ma قليلًا بعد ظهور النقطة، وجرّب في مكان هادئ.');
 micUI('بانتظار الميكروفون…','cancelLocal()');
 try{
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  toneTask={ctx,frame:0};await ctx.resume();if(id!==sessionN)return;
  const stream=await streamFor(id);if(!stream)return;
  const source=ctx.createMediaStreamSource(stream),an=ctx.createAnalyser();an.fftSize=2048;source.connect(an);
  let data=new Float32Array(an.fftSize),trace=[],start=performance.now(),last=0,voiced=0;
  micUI('قل ma الآن…','cancelLocal()');
  function step(now){
   if(id!==sessionN)return;
   if(now-last>=19){last=now;an.getFloatTimeDomainData(data);let f=pitchHz(data,ctx.sampleRate);if(f){trace.push(f);voiced=now}}
   if(now-start>=4600||(trace.length>=10&&now-voiced>420)||trace.length>=95){
    const i=cur.tone,r=toneCurve(trace,i);cancelMic();controls();
    if(!r)return message('لم ألتقط نغمة واضحة. حاول مدّ صوت ma قليلًا وقلّل الضوضاء.');
    let expected=['10,20 290,20','10,84 125,69 290,14','10,45 136,93 290,19','10,12 140,48 290,96'][i];
    $('#speechFeedback').innerHTML='<div class="voiceResult '+(r.near?'yes':'retry')+'"><b>'+(r.near?'اتجاه صوتك قريب من المثال':'جرّب متابعة الخطّ المتقطّع')+'</b><svg class="pitchPlot" viewBox="0 0 300 110" role="img" aria-label="مسار طبقة الصوت مقارنة بشكل النغمة"><polyline points="'+expected+'" stroke="#954408" stroke-dasharray="6 6"/><polyline points="'+r.line+'" stroke="#1466d1"/></svg><small>الأزرق صوتك · المتقطّع مثال النغمة من اليسار</small><p>المقارنة تقريبية للشكل فقط. لا تتحقق من الحرف أو ارتفاع الصوت المطلق.</p></div>';return
   }
   toneTask.frame=requestAnimationFrame(step)
  }
  toneTask.frame=requestAnimationFrame(step)
 }catch(e){if(id===sessionN)micFail(e.name==='NotAllowedError'?'not-allowed':'audio-capture')}
}
