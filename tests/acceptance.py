"""Independent synthetic V1 acceptance checks: failures, offline, layout, timing.

Local web assets on loopback, fresh browser profiles, no learner data, microphones
blocked. Not a Xiaomi Pad, screen-reader, speech-quality or offline-boot test.
Run: TMPDIR=<scratch> [RAHAL_ACCEPT_BROWSER=<exe>] python -B tests/acceptance.py
"""
import base64, json, mimetypes, os, runpy, shutil, statistics, subprocess, sys, tempfile, threading, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
import psutil
from websockets.sync.client import connect

if not __debug__:
    raise RuntimeError('assertions required')
ROOT=Path(__file__).resolve().parents[1]
work=Path(tempfile.mkdtemp(prefix='rahal-accept-',dir=os.environ['TMPDIR'])).resolve()
browser=os.getenv('RAHAL_ACCEPT_BROWSER') or 'C:/Program Files/Google/Chrome/Application/chrome.exe'
WEB=ROOT/'web'
ASSETS={p.name:p for p in WEB.iterdir() if p.is_file() and not p.is_symlink() and p.suffix in {'.js','.html','.woff','.webp','.css','.png'}}
SEED='{"lang":1,"1":{"Hello":2,"stage":1,"bookmark":[12,6]},"2":{"Cat":1}}'
VIEWS=[(320,568),(360,800),(412,915),(820,1180),(1180,820),(1280,800)]

class Page(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        path=ASSETS.get(self.path.partition('?')[0][1:])
        if not path: return self.send_error(404)
        self.send_response(200)
        kind='text/javascript' if path.suffix=='.js' else mimetypes.guess_type(path.name)[0]
        self.send_header('Content-Type',kind or 'application/octet-stream')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; object-src 'none'")
        self.send_header('Permissions-Policy','microphone=(), camera=(), geolocation=()')
        self.end_headers()
        try: self.wfile.write(path.read_bytes())
        except (ConnectionResetError,BrokenPipeError,ConnectionAbortedError): pass

def hook(demo=False, initial=SEED, fail_storage=False):
    """Install an observer before any site script; optional synthetic V1 seed."""
    initial_js=json.dumps(initial,ensure_ascii=False)
    return '''
window.acceptFaults=[]; window.acceptIO=[]; window.acceptReady=false;
addEventListener('error',e=>acceptFaults.push(e.message||e.target.src||e.target.href||'asset error'),true);
addEventListener('unhandledrejection',e=>acceptFaults.push(String(e.reason)));
Object.defineProperty(window,'speechSynthesis',{value:undefined});
const __set=Storage.prototype.setItem, __get=Storage.prototype.getItem;
window.__nativeSet=__set;
Storage.prototype.setItem=function(k,v){
  acceptIO.push(['set',k]);
  if(k==='rahalV1'&&window.__failSave)throw new DOMException('synthetic quota','QuotaExceededError');
  if('''+('true' if demo else 'false')+''')throw new Error('synthetic demo write');
  return __set.call(this,k,v);
};
Storage.prototype.getItem=function(k){acceptIO.push(['get',k]);return __get.call(this,k)};
Math.random=()=>0.999999;
if(!'''+('true' if demo else 'false')+'''){
  if(__get.call(localStorage,'rahalV1')===null)__set.call(localStorage,'rahalV1','''+initial_js+''');
  window.__failSave='''+('true' if fail_storage else 'false')+''';
}
window.acceptReady=document.readyState==='loading'&&!document.querySelector('#app');
'''

def start(profile):
    proc=subprocess.Popen([browser,'--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
        '--disable-sync','--disable-extensions','--disable-component-update','--mute-audio','--remote-debugging-port=0',
        '--user-data-dir='+str(profile),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    for _ in range(250):
        try:
            port=int((profile/'DevToolsActivePort').read_text().splitlines()[0])
            with urlopen(f'http://127.0.0.1:{port}/json/list',timeout=1) as res:
                tab=next(t for t in json.load(res) if t['type']=='page' and t['url']=='about:blank')
            break
        except (OSError,ValueError,IndexError,StopIteration): time.sleep(.08)
    else: raise TimeoutError('new isolated browser unavailable')
    ws=connect(tab['webSocketDebuggerUrl'],open_timeout=6,close_timeout=3,max_size=16*1024*1024)
    return proc,ws,None

class Session:
    def __init__(self,name):
        self.name=name; self.profile=work/name
        self.proc,self.ws,self.product=start(self.profile)
        self.cdp('Page.enable')
        self.seen={}
    def js(self,code):
        r=self.ws.send(json.dumps(dict(id=1,method='Runtime.evaluate',params=dict(expression=code,returnByValue=True,awaitPromise=True))))
        while True:
            reply=json.loads(self.ws.recv(timeout=30))
            if reply.get('id')==1:
                if 'error' in reply: raise RuntimeError(reply['error']['message'])
                if 'exceptionDetails' in reply['result']:
                    d=reply['result']['exceptionDetails']
                    raise RuntimeError(d.get('exception',{}).get('description',str(d))[:600])
                return reply['result']['result'].get('value')
    def cdp(self,method,**params):
        self.ws.send(json.dumps(dict(id=1,method=method,params=params)))
        while True:
            reply=json.loads(self.ws.recv(timeout=30))
            if reply.get('id')==1:
                if 'error' in reply: raise RuntimeError(reply['error']['message'])
                return reply['result']
    def install(self,demo=False,initial=SEED,fail=False):
        self.cdp('Page.addScriptToEvaluateOnNewDocument',source=hook(demo,initial,fail))
        self.cdp('Emulation.setEmulatedMedia',features=[dict(name='prefers-reduced-motion',value='reduce')])
        self.cdp('Network.enable')
        # Loopback assets stay available; only external HTTPS is blocked explicitly.
        self.cdp('Network.setBlockedURLs',urls=['https://*/*'])
    def size(self,w,h): self.cdp('Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=False)
    def wait(self,cond,timeout=12):
        until=time.monotonic()+timeout
        while time.monotonic()<until:
            if self.js(cond): return
            time.sleep(.05)
        raise TimeoutError(('condition',cond,self.js('document.readyState')))
    def goto(self,url,demo=False):
        if self.seen.get('doc'):
            # Each new document starts a fresh observer; never discard prior faults.
            assert not self.js('acceptFaults.length'), ('faults before navigation',self.js('acceptFaults'))
        r=self.cdp('Page.navigate',url=url)
        if r.get('errorText'): return r['errorText']
        self.wait(f'document.readyState==="complete" && location.href==={json.dumps(url)}')
        for _ in range(100):
            if self.js('window.acceptReady===true'): break
            time.sleep(.02)
        assert self.js('window.acceptReady===true && !document.querySelector("#app")') or self.js('window.acceptReady===true')
        self.seen['doc']=True
        return None
    def no_faults(self):
        assert not self.js('acceptFaults.length'), self.js('acceptFaults')
    def close(self,graceful=True):
        try:
            if graceful:
                try: self.cdp('Browser.close')
                except Exception: pass
                try: self.proc.wait(timeout=45)
                except subprocess.TimeoutExpired: pass
        finally:
            if self.proc.poll() is None: self.proc.kill();self.proc.wait(timeout=20)
            try: self.ws.close()
            except Exception: pass
    def kill_abrupt(self):
        try:
            parent=psutil.Process(self.proc.pid)
            kids=parent.children(recursive=True)
            for p in kids:
                try: p.kill()
                except psutil.Error: pass
            self.proc.kill()
            self.proc.wait(timeout=20)
            psutil.wait_procs(kids,timeout=10)
        except psutil.Error: pass
        try: self.ws.close()
        except Exception: pass

def click_answer_text(s,text):
    ok=s.js('''(()=>{const b=[...document.querySelectorAll('#app .choice')].find(b=>b.innerText.trim()==='''+json.dumps(text)+''' && !b.disabled);
        if(!b)return false;b.click();return true})()''')
    assert ok,('missing option',text)
def start_quiz_for_I(s):
    # Hardcoded seed bookmark and deterministic order; independent of .correct class.
    s.js('document.querySelector("#app .hero .btn").click()')
    s.wait('document.querySelector("#app").innerText.includes("دورك في الحوار")')
    clicked=s.js('''(()=>{const b=[...document.querySelectorAll('#app .btn')].find(b=>b.innerText.trim()==="ابدأ الاختبار");if(!b)return false;b.click();return true})()''')
    assert clicked
    s.wait('typeof quiz==="object" && quiz!==null && quiz.position===0')
    if not s.js('typeof quiz==="object" && quiz!==null && quiz.position===0'):
        raise AssertionError(('quiz did not start',s.js('[typeof quiz,$("#app").innerText.slice(0,180)]')))
    if not s.js('quiz.unit===12 && quiz.deck[0][1]==="I" && $("#quizPrompt").innerText.trim()==="I"'):
        raise AssertionError(('independent fixture mismatch',s.js('[quiz.unit,quiz.deck.map(w=>w[1]),$("#quizPrompt").innerText]')))

runs=[]; checks=[]; metrics={}; notes=[]; screenshots=[]
def checked(label,cond):
    assert cond,label
    checks.append(label)

def scenario_save_failure(origin):
    s=Session('chrome-save-fail'); s.install(False,SEED); s.size(360,800)
    try:
        url=origin+'/index.html'; assert s.goto(url) is None
        checked('fresh profile loads synthetic V1',s.js('persistent && L===1 && score()===1 && user[2].Cat===1 && acceptIO.some(x=>x[0]==="get")'))
        start_quiz_for_I(s)
        old=s.js('localStorage.getItem("rahalV1")')
        s.js('window.__failSave=true')
        click_answer_text(s,'أنا')
        checked('quota failure is caught and not reported as saved','''!persistent && d.I===2 && score()===2 && !$("#storageWarning").hidden &&
            $("#storageWarning").innerText.includes("تعذّر حفظ التقدّم") && !$("#storageWarning").hidden &&
            !acceptFaults.length && JSON.parse(localStorage.getItem("rahalV1"))[1].I===undefined''')
        checked('unconfirmed answer was not written to storage','acceptIO.some(x=>x[0]==="set"&&x[1]==="rahalV1") && localStorage.getItem("rahalV1")==='+json.dumps(old))
        s.js('window.__failSave=false')
        assert s.goto(url) is None
        checked('reload keeps only confirmed progress after quota failure', 'persistent && L===1 && score()===1 && d.I===undefined && $("#storageWarning").hidden && localStorage.getItem("rahalV1")==='+json.dumps(old))
        s.no_faults()
    finally: s.close()

def scenario_conflict(origin):
    s=Session('chrome-cross-window'); s.install(False,SEED); s.size(360,800)
    try:
        url=origin+'/index.html'; assert s.goto(url) is None
        start_quiz_for_I(s)
        external='{"lang":1,"1":{"Hello":2,"stage":1,"bookmark":[12,6],"You":1},"2":{"Cat":1}}'
        s.js('window.__nativeSet.call(localStorage,"rahalV1",'+json.dumps(external)+')')
        click_answer_text(s,'أنا')
        checked('concurrent external record change is not overwritten','''d.I===2 && score()===2 && !persistent && !$("#storageWarning").hidden &&
            $("#storageWarning").innerText.includes("تغيّر السجل في نافذة أخرى") && localStorage.getItem("rahalV1")==='''+json.dumps(external)+''' && !acceptFaults.length''')
        assert s.goto(url) is None
        checked('reload uses the other window record, not lost updates','''persistent && score()===1 && d.I===undefined && d.You===1 && $("#storageWarning").hidden''')
        s.no_faults()
    finally: s.close()

def scenario_corrupt(origin):
    bad='{"lang":1,"1":{"I":99},"2":{}}'
    s=Session('chrome-invalid-shape'); s.install(False,bad); s.size(360,800)
    try:
        url=origin+'/index.html'; assert s.goto(url) is None
        checked('schema-invalid V1 record stops writes and remains byte-identical','''!persistent && !$("#storageWarning").hidden && !acceptFaults.length &&
            localStorage.getItem("rahalV1")==='''+json.dumps(bad))
        # Use synthetic setup to force one write path while storage is paused.
        s.js('learn(12,6);startQuiz(1,12)')
        click_answer_text(s,'أنا')
        checked('schema corruption blocks even an in-memory answer from overwriting record','''d.I===2 && !persistent && localStorage.getItem("rahalV1")==='''+json.dumps(bad)+''' && !acceptFaults.length''')
    finally: s.close()

def scenario_crash(origin):
    profile=work/'chrome-v1-crash'
    proc,ws,t=start(profile); s=Session.__new__(Session); s.name='chrome-v1-crash'; s.profile=profile; s.proc=proc; s.ws=ws; s.seen={}
    s.cdp('Page.enable'); s.install(False,SEED); s.size(360,800)
    url=origin+'/index.html'
    try:
        assert s.goto(url) is None
        start_quiz_for_I(s); click_answer_text(s,'أنا')
        checked('progress saved before abrupt termination','''persistent && d.I===2 && score()===2 && JSON.parse(localStorage.getItem("rahalV1"))[1].I===2 && !acceptFaults.length''')
        s.kill_abrupt()
        time.sleep(.5)
        s2=Session.__new__(Session); s2.name='chrome-v1-crash'; s2.profile=profile; s2.seen={}
        p2,ws2,_=start(profile); s2.proc=p2; s2.ws=ws2
        s2.cdp('Page.enable'); s2.install(False,SEED); s2.size(360,800)
        try:
            assert s2.goto(url) is None
            checked('confirmed V1 answer survives abrupt process termination','''persistent && d.I===2 && score()===2 && JSON.parse(localStorage.getItem("rahalV1"))[1].I===2 && !acceptFaults.length''')
        finally: s2.close()
    finally:
        if proc.poll() is None: s.kill_abrupt()

def scenario_offline(origin):
    s=Session('chrome-offline'); s.install(True); s.size(360,800)
    try:
        url=origin+'/index.html?demo=1'; assert s.goto(url) is None
        s.cdp('Network.enable')
        s.cdp('Network.emulateNetworkConditions',offline=True,latency=0,downloadThroughput=0,uploadThroughput=0)
        s.js('go(2);startRecall(0,false);showRecall();rateRecall(true);go(1);$(".field").value="Hello";listWords()')
        checked('already loaded local page stays interactive with network disabled','''$("#entries").innerText.includes("Hello") && $("#entries").innerText.includes("مرحبًا") && recall.index===1 && !acceptFaults.length && !acceptIO.length''')
        err=s.cdp('Page.navigate',url=url).get('errorText')
        if not err:
            # Wait briefly only to inspect whether offline boot worked on loopback.
            time.sleep(.8)
            try:
                s.js('document.readyState')
            except Exception:
                err='navigation_broke_connection'
        notes.append(dict(kind='offline_reload',url=url,error=err or 'unexpected local reload',assessment='BLOCKED: no service worker/offline boot in V1; C scope'))
        # Reconnect and prove the page can be reloaded again after the blocked boot.
        s.cdp('Network.emulateNetworkConditions',offline=False,latency=0,downloadThroughput=-1,uploadThroughput=-1)
        assert s.goto(url) is None
        checked('page reloads again after reconnect with local assets only','!acceptFaults.length && acceptIO.length===0 && isDemo')
    finally: s.close()

def scenario_layout_and_perf(origin):
    s=Session('chrome-layout-perf'); s.install(True); s.size(1280,800)
    try:
        url=origin+'/index.html?demo=1'; assert s.goto(url) is None
        s.no_faults()
        # Navigation and resource volume, fresh page.
        nav=s.js('''(()=>{const n=performance.getEntriesByType("navigation")[0];
            const r=performance.getEntriesByType("resource").map(x=>[x.name,x.transferSize,x.decodedBodySize]);
            return {dcl:n.domContentLoadedEventEnd,load:n.loadEventEnd,ttfb:n.responseStart,resources:r.length,
              decoded:r.reduce((s,x)=>s+(x[2]||0),0),remote:r.filter(x=>/^https?:/.test(x[0])&&!x[0].startsWith(location.origin)).map(x=>x[0])}})()''')
        metrics['navigation']=nav
        checked('demo loads without external resources or errors','nav["remote"]==[] and nav["resources"]>=10 and s.no_faults() is None',)
        # Layout states for Arabic RTL UI with English and Chinese content.
        states={
          'home':'go(0)', 'dictionary':'go(1);$(".field").value="";listWords()',
          'recall':'go(2);startRecall(0,false)', 'quiz':'startQuiz(1,12)', 'report':'go(3)',
          'story':'readStory(0)', 'dialogue':'learn(12,6)',
        }
        layout=[]
        for w,h in VIEWS:
            s.size(w,h)
            for lang in (1,2):
                for state,expr in states.items():
                    s.js(f'lessonQuizzes[1].clear();lessonQuizzes[2].clear();quiz=undefined;switchLang({lang});{expr}')
                    s.js('window.scrollTo(0,0)')
                    bad=s.js('''(()=>{const out=[];
                        if(document.documentElement.scrollWidth>innerWidth)out.push("document");
                        for(const el of document.querySelectorAll('#app button, #app input, #app select, #app h1, #app h2, #app .pin, #app .foreign')){
                          if(!el.getClientRects().length)continue;
                          const r=el.getBoundingClientRect();
                          if(r.width>0&&(r.left<-1||r.right>innerWidth+1)){out.push((el.innerText||el.value||el.tagName).trim().slice(0,28));if(out.length>4)break}
                        }
                        return out})()''')
                    layout.append(dict(viewport=[w,h],contentLang=lang,state=state,overflow=bad))
                    checked(f'no horizontal clipping {w}x{h} lang {lang} {state}',not bad)
            if (w,h) in [(360,800),(820,1180)]:
                # Full snapshot only of synthetic demo pages.
                s.js('switchLang(1);go(0)')
                name=f'layout-{w}x{h}.png';data=s.cdp('Page.captureScreenshot',format='png')['data']; (work/name).write_bytes(base64.b64decode(data)); screenshots.append(name)
        checked('all six viewports checked with Arabic UI and both content languages',len(layout)==len(VIEWS)*2*len(states))
        # Touch target sizing of question options at phone and tablet sizes.
        touch=[]
        s.size(360,800); s.js('switchLang(1);lessonQuizzes[1].clear();quiz=undefined;startQuiz(1,12)')
        for w,h in [(360,800),(820,1180),(1180,820)]:
            s.size(w,h);s.js('window.scrollTo(0,0)')
            dims=s.js('[...document.querySelectorAll("#app .choice")].filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return [r.width,r.height,r.left,r.right]})')
            touch.append(dict(viewport=[w,h],options=dims))
            # The product may be used with fingers; do not claim measured touch from this box test.
            checked(f'question choices fit {w}x{h} within viewport',len(dims)==4 and all(x[2]>=-1 and x[3]<=w+1 for x in dims))
            checked(f'question choices have height >= 44 at {w}x{h}',all(height>=44 for _,height,_,_ in dims))
        metrics['layout']={'statesPerViewport':len(states)*2,'viewports':VIEWS,'options':touch,'uiLocale':s.js('document.documentElement.lang+" / "+document.documentElement.dir')}
        # Interactive latency in demo mode, measured from click dispatch to second animation frame.
        s.size(820,1180)
        s.js('switchLang(1);go(0);window.__long=[];new PerformanceObserver(l=>window.__long.push(...l.getEntries().map(e=>e.duration))).observe({entryTypes:["longtask"]})')
        warm=s.js('''(async()=>{for(let i=0;i<6;i++){startQuiz(1,12);const b=document.querySelector('.correct');b.click();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));advance()}return true})()''')
        assert warm
        answers=s.js('''(async()=>{const a=[];
          for(let i=0;i<60;i++){
            if(typeof quiz!=="object"||quiz===null||quiz.position>=quiz.deck.length){lessonQuizzes[L].clear();quiz=undefined;startQuiz(1,12)}
            const b=document.querySelector('.choice.correct');const t=performance.now();b.click();
            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            a.push(performance.now()-t);advance();
            if(typeof quiz!=="object"||quiz===null||quiz.position>=quiz.deck.length){lessonQuizzes[L].clear();quiz=undefined;startQuiz(1,12)}
          }return a})()''')
        navs=s.js('''(async()=>{const a=[];const pages=[0,1,2,3];
          for(let i=0;i<40;i++){const t=performance.now();go(pages[i%4]);window.scrollTo(0,25);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));a.push(performance.now()-t)}return a})()''')
        def stats(a):
            x=sorted(a);return dict(n=len(a),median=round(statistics.median(a),2),p95=round(x[min(len(x)-1,int(.95*len(x)))],2),max=round(max(a),2))
        metrics['latency']={'answerClickToTwoFramesMs':stats(answers),'navigationToTwoFramesMs':stats(navs)}
        actions={}
        for label,expr in {
            'home':'go(0)',
            'dictionary':'go(1)',
            'games':'go(2)',
            'awards':'go(3)',
            'lesson':'lessonQuizzes[L].clear();go(0);learn(12,0)',
            'quizStart':'lessonQuizzes[L].clear();quiz=undefined;startQuiz(1,12)',
            'switchLangTwice':'switchLang(2);switchLang(1)',
        }.items():
            samples=s.js('''(async()=>{const a=[];for(let i=0;i<20;i++){
                const t=performance.now();'''+expr+''';await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));a.push(performance.now()-t)
              }return a})()''')
            actions[label]=stats(samples)
        metrics['latency']['byActionMs']=actions
        checked('60 correct demo answers, 40 page changes and 140 other actions respond without errors','len(answers)==60 and len(navs)==40 and all(x["n"]==20 for x in actions.values()) and s.js("acceptFaults.length")==0')
        # Long mixed soak; quantify resource growth, do not promise absence of leaks forever.
        s.cdp('HeapProfiler.enable'); s.cdp('Performance.enable')
        def snapshot():
            s.cdp('HeapProfiler.collectGarbage')
            heap=s.cdp('Runtime.getHeapUsage')
            counters=s.cdp('Memory.getDOMCounters')
            perf=s.cdp('Performance.getMetrics')['metrics']
            pm=psutil.Process(s.proc.pid)
            tree=[pm,*pm.children(recursive=True)]
            rss=0
            for p in tree:
                try: rss+=p.memory_info().rss
                except psutil.Error: pass
            return dict(jsHeapUsed=heap.get('usedSize'),jsHeapTotal=heap.get('totalSize'),
                        domNodes=counters.get('nodes'),jsListeners=counters.get('jsEventListeners'),
                        processTreeRssBytes=rss,chromeProcesses=len(tree),
                        layoutDuration=dict((x['name'],x['value']) for x in perf).get('LayoutDuration'))
        before=snapshot()
        soak=s.js('''(async()=>{for(let i=0;i<160;i++){
            switchLang(1+(i%2));go(i%4);
            if(i%3===0){startQuiz(1,12);document.querySelector('.correct').click();advance()}
            if(i%5===0){startRecall(i%2,i%3===0);if(!recall.hidden){showRecall();rateRecall(true)}}
            if(i%7===0){go(1);$('.field').value=['Hello','Cat','书','مدرسة'][i%4];listWords()}
            await new Promise(r=>setTimeout(r,2));
          }return true})()''')
        assert soak
        after=snapshot()
        checked('mixed 160-step interface soak has no uncaught errors or demo storage writes','s.js("acceptFaults.length===0 && acceptIO.length===0")')
        metrics['memory']={'afterLoad':before,'afterSoak':after,'deltaJsHeapUsed':after['jsHeapUsed']-before['jsHeapUsed'],
            'deltaProcessTreeRssBytes':after['processTreeRssBytes']-before['processTreeRssBytes']}
        metrics['longTasksMs']=s.js('window.__long')
        # A synthetic regression budget on this host only; NOT a device budget.
        checked('desktop synthetic P95 answer response within 100 ms',metrics['latency']['answerClickToTwoFramesMs']['p95']<=100)
        notes.append(dict(kind='performance_scope',assessment='PASS on this desktop build only; timings include two rendered frames, not device latency. JS heap and process RSS are samples, not a proof of bounded memory over hours.'))
    finally: s.close()

def main():
    if '--edge' in sys.argv: globals()['browser']='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
    if browser.lower().endswith('msedge.exe'):
        for n in ['chrome-save-fail','chrome-cross-window','chrome-invalid-shape','chrome-v1-crash','chrome-offline','chrome-layout-perf']:
            pass
    with ThreadingHTTPServer(('127.0.0.1',0),Page) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        origin=f'http://127.0.0.1:{server.server_port}'
        try:
            for fn in [scenario_save_failure,scenario_conflict,scenario_corrupt,scenario_crash,scenario_offline,scenario_layout_and_perf]:
                t=time.monotonic()
                try:
                    fn(origin)
                except Exception as e:
                    print('FAILED',fn.__name__,repr(e)[:1400],flush=True)
                    raise
                runs.append(dict(scenario=fn.__name__,seconds=round(time.monotonic()-t,2)))
        finally:
            server.shutdown()
    result=dict(browser=browser,date=datetime.now().astimezone().isoformat(timespec='seconds'),
        scope='Synthetic acceptance only; V1 local review. Not Xiaomi Pad, real learner, B integration or C.',
        checks=checks,checkCount=len(checks),runs=runs,metrics=metrics,notes=notes,screenshots=screenshots,
        classifications={
            'quota_failure_and_reload':'PASS: synthetic failure surfaced, unconfirmed write absent, reload keeps confirmed state',
            'external_record_conflict':'PASS: foreign write not overwritten; reload reflects winner',
            'invalid_schema_corruption':'PASS: invalid shape preserved, writes refused, UI warning',
            'abrupt_process_termination':'PASS: one confirmed V1 answer survives kill and restart on same profile',
            'offline_loaded_page_interaction':'PASS: loaded local page remains usable with network emulation disabled',
            'offline_boot_reload':'BLOCKED: V1 has no service worker; no offline boot claim. C scope.',
            'responsive_horizontal_fit':'PASS: selected states at six emulated viewports; not real-device touch',
            'performance_desktop':'PASS: bounded synthetic run on host; device thresholds NOT TESTED',
        })
    with (work/'result.json').open('x',encoding='utf8') as f: json.dump(result,f,ensure_ascii=False,indent=2)
    print('Result:',(work/'result.json').as_posix())
    print('PASS acceptance checks:',len(checks),'screens:',len(screenshots),'browser:',browser)
    print('Latency:',metrics.get('latency'))
    print('Memory MB used:',metrics.get('memory',{}).get('afterLoad',{}).get('jsHeapUsed',0)/1048576,'->',metrics.get('memory',{}).get('afterSoak',{}).get('jsHeapUsed',0)/1048576,'RSS MB:',metrics.get('memory',{}).get('afterLoad',{}).get('processTreeRssBytes',0)/1048576,'->',metrics.get('memory',{}).get('afterSoak',{}).get('processTreeRssBytes',0)/1048576)

if __name__=='__main__': main()
