"""Synthetic legacy web review. Loopback and fresh profiles only; no microphone/TTS."""
import base64, json, mimetypes, os, runpy, subprocess, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
from websockets.sync.client import connect

if not __debug__:
    raise RuntimeError('assertions required')
lab = runpy.run_path(str(Path(__file__).with_name('browser.py')))
call, browser, web = lab['call'], lab['BROWSER'], lab['ROOT'] / 'web'
assets = {p.name:p for p in web.iterdir() if p.is_file() and not p.is_symlink() and
          p.suffix in {'.js','.html','.woff','.webp','.css','.png'}}

class Page(BaseHTTPRequestHandler):
    def log_message(self, *args): pass
    def do_GET(self):
        path = assets.get(self.path.partition('?')[0][1:])
        if not path: return self.send_error(404)
        self.send_response(200)
        kind = 'text/javascript' if path.suffix=='.js' else mimetypes.guess_type(path.name)[0]
        self.send_header('Content-Type',kind or 'application/octet-stream')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; object-src 'none'")
        self.send_header('Permissions-Policy','microphone=(), camera=(), geolocation=()')
        self.end_headers()
        try: self.wfile.write(path.read_bytes())
        except (ConnectionResetError,BrokenPipeError,ConnectionAbortedError): pass

INIT = """
window.faults=[]; window.io=[];
addEventListener('error',e=>faults.push(e.message||e.target.src||e.target.href||'asset error'),true);
addEventListener('unhandledrejection',e=>faults.push(String(e.reason)));
Object.defineProperty(window,'speechSynthesis',{value:undefined});
for(const k of ['getItem','setItem','clear','removeItem']){
 const fn=Storage.prototype[k];
 Storage.prototype[k]=function(...a){io.push([k,a[0]]);return fn.apply(this,a)};
}
Math.random=()=>0.999999;
// Mark readiness only after every hook succeeds, before the site runs.
window.uiObserverReady=document.readyState==='loading' && !document.querySelector('#app');
"""

def review(ws, origin, work):
    passed=[]
    screens=[]
    def js(code):
        reply=call(ws,'Runtime.evaluate',expression=code,returnByValue=True,awaitPromise=True)
        if 'exceptionDetails' in reply: raise RuntimeError(str(reply['exceptionDetails'])[:800])
        return reply['result'].get('value')
    def check(label,condition,wait=0):
        deadline=time.monotonic()+wait
        while not js('Boolean('+condition+')'):
            if time.monotonic()>=deadline:
                raise AssertionError((label,js('''[window.faults,document.readyState,typeof window.io,
                    document.activeElement?.outerHTML.slice(0,155),document.body?.innerText.slice(0,370)]''')))
            time.sleep(.05)
        passed.append(label)
    def visit(demo=True):
        url=origin+'/index.html'+('?demo=1' if demo else '')
        # INIT resets faults for the next document. Check the outgoing one first.
        if passed:
            check('no faults before navigation', 'window.uiObserverReady===true && Array.isArray(window.faults) && !window.faults.length')
        prev=js('performance.timeOrigin')
        nav=call(ws,'Page.navigate',url=url)
        if nav.get('errorText'): raise RuntimeError(nav['errorText'])
        deadline=time.monotonic()+25
        while time.monotonic()<deadline:
            if js(f'performance.timeOrigin!=={prev} && location.href==={json.dumps(url)} && document.readyState==="complete"'): break
            time.sleep(.05)
        else: raise TimeoutError(('page not ready',js('[location.href,document.readyState,window.uiObserverReady,window.faults]')))
        check('early error/storage observation and synthetic settings', '''window.uiObserverReady===true &&
            Array.isArray(window.faults) && Array.isArray(window.io) && !window.speechSynthesis &&
            Math.random()===0.999999 && matchMedia('(prefers-reduced-motion: reduce)').matches''')
        check('app opened',"!faults.length && !!document.querySelector('#app button')")
        if demo:
            check('demo opened in isolated storage','isDemo && !io.length && !localStorage.length && !sessionStorage.length')
        else:
            check('V1 read observed before first interaction',"!isDemo && JSON.stringify(io)===JSON.stringify([['getItem','rahalV1']])")
    def resize(w,h):
        call(ws,'Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=False)
    def shot(name):
        js('document.fonts.ready.then(()=>true)')
        check(name+' width', 'document.documentElement.scrollWidth<=innerWidth && !faults.length')
        data=call(ws,'Page.captureScreenshot',format='png')['data']
        (work/(name+'.png')).write_bytes(base64.b64decode(data))
        screens.append({'name':name+'.png','viewport':js('[innerWidth,innerHeight]')})
    def key(name,shift=False):
        code,n={'Enter':('Enter',13),'Tab':('Tab',9),'Escape':('Escape',27),' ':('Space',32)}[name]
        for kind in ['keyDown','keyUp']:
            text={'Enter':'\r',' ':' '}.get(name,'') if kind=='keyDown' else ''
            call(ws,'Input.dispatchKeyEvent',type=kind,key=name,code=code,text=text,windowsVirtualKeyCode=n,modifiers=8 if shift else 0)
    def click(selector):
        if not js(f'''(()=>{{const b=document.querySelector({json.dumps(selector)});
            if(!b || b.disabled || !b.getClientRects().length)return false;b.click();return true}})()'''):
            raise AssertionError(('missing or inactive control',selector))
    def press_label(label):
        # Use the visible action rather than the signature of its event handler.
        js('''(()=>{const buttons=[...document.querySelectorAll('#app button')].filter(b=>
            !b.disabled && b.getClientRects().length && b.innerText.trim()==='''+json.dumps(label)+''');
            if(buttons.length!==1)throw new Error('Expected one action: '+buttons.length);
            buttons[0].click()})()''')
    def act(handler): click('[onclick="'+handler+'"]')
    def tab_to(selector):
        for step in range(26):
            if js(f'document.activeElement.matches({json.dumps(selector)})'): return
            if step==25: break
            key('Tab')
        raise AssertionError(('Tab did not reach',selector,js('document.activeElement.outerHTML.slice(0,180)')))
    def focused(selector):
        check('focus '+selector, f'document.activeElement.matches({json.dumps(selector)}) && !document.activeElement.disabled')
    def clean(): check('no errors or demo storage', 'isDemo && !faults.length && !io.length && !localStorage.length && !sessionStorage.length')

    # Register before navigation: a script ID alone does not prove execution.
    call(ws,'Page.enable')
    call(ws,'Page.addScriptToEvaluateOnNewDocument',source=INIT)
    call(ws,'Emulation.setEmulatedMedia',features=[{'name':'prefers-reduced-motion','value':'reduce'}])
    resize(360,800);visit()
    check('training only',"score()===76 && !progressText().includes('الكلمات المتقنة')")
    act('go(0)');click('.hero .btn');act('learn(unit,units[unit].words.length)');act('startQuiz(1,unit)')
    focused('#quizCue');check('I first',"quiz.deck[0][1]==='I'")
    click('.line .link');check('resume CTA',"$('.hero .btn').innerText.includes('تابع الاختبار')")
    click('.hero .btn');focused('#quizCue');tab_to('.choice:not(.correct)');key('Enter')
    focused('#feedback .btn');key('Enter');focused('#quizCue')
    check('You next',"quiz.position===1 && activeSound==='You'")
    # Start another clean synthetic example so the only error is You.
    clean();visit();act('go(0)');js('learn(12,6);startQuiz(1,12,[units[12].words[1],units[12].words[2]])')
    before=js("$('.choices').innerHTML")
    click('.line .link');act('switchLang(2)');act('selectLevel(1)')
    check('other language isolated',"!$('#app').innerText.includes('تابع الاختبار')")
    act('switchLang(1)');click('.card.current');focused('#quizCue')
    check('same options',"$('.choices').innerHTML==="+json.dumps(before))
    tab_to('.choice:not(.correct)');key(' ');focused('#feedback .btn')
    check('wrong You',"score()===76 && d.You===1 && quiz.miss.length===1 && $('#feedback').innerText.includes('أنت')")
    shot('correction');act('go(3)');act('startQuiz(3)')
    check('no kitchen',"[...document.querySelectorAll('.choice')].map(b=>b.textContent).sort().join('/')===['أنت','أنا','هو','هي'].sort().join('/')")
    tab_to('.correct');key('Enter');focused('#feedback .btn')
    check('immediate training not mastery',"score()===77 && $('#feedback').innerText.includes('تدريب') && progressText().includes('نجوم التدريب: 77') && progressText().includes('المستقل بعد فاصل: غير مقاس')")
    shot('review');act('go(0)');check('resume correction',"$('.hero .btn').innerText.includes('تابع التصحيح')")
    saved=js('JSON.stringify(user)');click('.hero .btn');focused('#feedback .btn')
    check('no regrade',"quiz.position===0 && quiz.miss.length===1 && document.querySelectorAll('.choice:disabled').length===4 && JSON.stringify(user)==="+json.dumps(saved))
    key('Enter');focused('#quizCue');tab_to('.correct');key('Enter');key('Enter')
    check('finish clears pause',"!pendingLesson(12) && $('#app').innerText.includes('راجع أخطاء الجولة')")
    press_label('راجع أخطاء الجولة');check('retry is only You',"quiz.retry && quiz.deck.length===1 && quiz.deck[0][1]==='You'")
    click('.correct');key('Enter')
    # The two-item fixture is not a six-word lesson. Finish the remaining
    # practice through the UI instead of pre-awarding stars or bypassing V1.
    check('not complete with two stars', '''!pendingLesson(12) && !$('#tokens') && !complete(units[12]) &&
        $('#app').innerText.includes('بقيت كلمات تحتاج إلى تدريب') && score()===78''')
    press_label('راجع كلمات الدرس')
    check('only outstanding words', "quiz.unit===12 && quiz.deck.map(w=>w[1]).join('/')==='I/She/Name/Friend'")
    for _ in range(4):
        focused('#quizCue');tab_to('.correct');key('Enter');focused('#feedback .btn');key('Enter')
    check('guided build',"!!$('#tokens') && guided && sentence===12 && !pendingLesson(12) && unstarred(12).length===0")
    click('#tokens button');focused('#tokens button');click('#sentence button');focused('#tokens button')
    check('token returned',"picked.length===0")
    js('for(const t of solution)pickToken(tokens.findIndex((v,i)=>v===t&&!picked.includes(i)))');focused('#check .btn')
    act('go(3)');tab_to('.reportEntry button');key('Enter');check('read-only dialog',"$('#studio').open && $('#progressText').readOnly")
    key('Escape');focused('.reportEntry button');act('go(1)');tab_to('input[type=search]')
    key('Tab');focused('#topics');key('Tab',shift=True);focused('input[type=search]')
    call(ws,'Input.insertText',text='Hello')
    # The results grid uses content-visibility:auto. Wait for a visible result,
    # not merely a matching string in a detached or unpainted subtree.
    check('dictionary filter',"$('.field').value==='Hello' && document.querySelectorAll('#entries .entry').length===1")
    js("$('#entries').scrollIntoView({block:'nearest'})")
    check('dictionary visible English and Arabic', '''(()=>{const el=$('#entries .entry');
        const box=el.getBoundingClientRect();return box.height>0 && box.bottom>0 && box.top<innerHeight &&
        el.innerText.includes('Hello') && el.innerText.includes('مرحبًا')})()''',wait=4)
    shot('dictionary')
    resize(820,1180);act('go(2)');act('switchLang(2)');act('recallMenu()');shot('menu')
    saved=js('JSON.stringify(user)');act('startRecall(1,true)');focused('#recallCue')
    check('cloze hides reading',"$('#recallCue').innerText.includes('____') && !$('#recallCue').innerText.includes('猫') && !$('.pin')")
    key('Tab');key('Enter');focused('#recallCue');shot('cat')
    check('Chinese example',"['猫','māo','قط','我有一只猫'].every(t=>$('#recallCue').innerText.includes(t))")
    key('Tab');key('Tab');key('Enter');check('one retry queued','recall.again.length===1 && recall.index===1')
    for _ in range(4):
        key('Tab');key('Enter');key('Tab');key('Enter')
    check('activity finished without changes',"!recall && $('#app').innerText.includes('انتهت الجولة') && JSON.stringify(user)==="+json.dumps(saved))
    act('go(2)');js('startQuiz(0,-1,[units[3].words[0]])');act('reveal()');focused('#hint');click('.correct')
    check('visible help',"$('#feedback').innerText.includes('بعد عرض الكلمة')")
    js('dictation()');focused('#myWord');act('textHint()');focused('#myWord');js("$('#myWord').value=writingDeck[0][3];checkWriting()")
    focused('#checked .btn');check('Pinyin is not character or tone assessment',"$('#checked').innerText.includes('النغمات') && $('#checked').innerText.includes('تلميح')")
    js('readStory(0)');click('#sq0 .right');focused('#sq1 p');click('#sq1 .right');click('#sq2 .right');focused('#result button')
    js('matchGame()');click('.pair');click('.pair:nth-child(2)');focused('.pair:not(:disabled)')
    resize(1280,800);js('exam()');check('restart notice',"$('#app').innerText.includes('يبدأ من جديد')")
    for i in range(15):
        if i==2: act('showExamText()');focused('#examReveal')
        if i==3: saved=js('JSON.stringify(user)')
        click('.correct');focused('#examResult .btn')
        if i==3: check('dialogue does not award unrelated word', 'JSON.stringify(user)==='+json.dumps(saved))
        key('Enter')
    check('completed exam', 'd.exams[testStage]===15');shot('exam');clean()
    # New non-demo origin state in an isolated profile: only this fabricated V1.
    js("localStorage.setItem('rahalV1',JSON.stringify({lang:1,1:{Hello:2,stage:1,bookmark:[12,6]},2:{Cat:1}}))")
    visit(False);check('old V1',"persistent && score()===1 && user[2].Cat===1 && $('.hero .btn').innerText.includes('الحوار')")
    click('.hero .btn');act('startQuiz(1,unit)')
    # Use the known first answer as the oracle, not a possibly stale saved value.
    before=js("localStorage.getItem('rahalV1')")
    check('V1 first question has no previous star', '''persistent && L===1 && quiz.unit===12 && quiz.position===0 &&
        quiz.deck[0][1]==='I' && !Object.hasOwn(d,'I') && d.Hello===2 && user[2].Cat===1 &&
        score()===1 && JSON.stringify(user)==='''+json.dumps(before))
    offset=js('io.length');click('.correct')
    check('V1 answer saved before reload', f'''persistent && !faults.length && $('#storageWarning').hidden &&
        L===1 && d.I===2 && score()===2 && d.Hello===2 && user[2].Cat===1 &&
        d.daily?.includes('I') && d.reviews?.[words.indexOf(quiz.deck[0])]?.n===1 && validProgressV1(user) &&
        io.slice({offset}).some(([method,key])=>method==='setItem' && key==='rahalV1') &&
        JSON.stringify(user)!=={json.dumps(before)} && localStorage.getItem('rahalV1')===JSON.stringify(user)''')
    saved=js('JSON.stringify(user)')
    operations=js('io.length');act('go(0)');click('.hero .btn');focused('#feedback .btn')
    check('resume read only',f'''io.length==={operations} && !faults.length && validProgressV1(user) &&
        Object.keys(localStorage).join()==='rahalV1' && JSON.stringify(user)==={json.dumps(saved)} &&
        localStorage.getItem('rahalV1')==={json.dumps(saved)}''')
    visit(False)
    check('V1 saved answer survived reload',f'''persistent && L===1 && score()===2 && d.I===2 && d.Hello===2 &&
        user[2].Cat===1 && JSON.stringify(user)==={json.dumps(saved)} && localStorage.getItem('rahalV1')==={json.dumps(saved)}''')
    check('reload back to conversation, not a fake resume',"!pendingLesson(12) && $('.hero .btn').innerText.includes('الحوار')")
    click('.hero .btn');check('restart explained',"$('#app').innerText.includes('تحديث الصفحة')")
    js("localStorage.setItem('rahalV1','{broken')");visit(False);js('learn(12,6);startQuiz(1,12)');click('.correct')
    check('corrupt record untouched',"!persistent && !$('#storageWarning').hidden && localStorage.getItem('rahalV1')==='{broken' && !io.some(r=>r[0]==='setItem') && !faults.length")
    if len(screens)!=len(set(s['name'] for s in screens)) or len(screens)!=len(list(work.glob('*.png'))):
        raise AssertionError('unexpected screens')
    return {'assertions':len(passed),'checks':passed,'screens':screens}


def main():
    work=Path(tempfile.mkdtemp(prefix='rahal-web-',dir=os.environ['TMPDIR'])).resolve()
    print('Screens:',work.as_posix(),flush=True)
    with ThreadingHTTPServer(('127.0.0.1',0),Page) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        proc=subprocess.Popen([browser,'--headless=new','--no-first-run','--no-default-browser-check',
            '--disable-background-networking','--disable-sync','--disable-extensions','--disable-component-update',
            '--mute-audio','--remote-debugging-port=0','--user-data-dir='+str(work/'profile'),'about:blank'],
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            for _ in range(200):
                try:
                    port=int((work/'profile/DevToolsActivePort').read_text().splitlines()[0])
                    with urlopen(f'http://127.0.0.1:{port}/json/list',timeout=1) as res:
                        tab=next(t for t in json.load(res) if t['type']=='page' and t['url']=='about:blank')
                    break
                except (OSError,IndexError,ValueError,StopIteration): time.sleep(.1)
            else: raise TimeoutError('No new blank profile')
            with connect(tab['webSocketDebuggerUrl'],max_size=16*1024*1024) as ws:
                product=call(ws,'Browser.getVersion')['product']
                print(product,flush=True)
                try:
                    expected={'chrome.exe':'Chrome/', 'msedge.exe':'Edg/'}.get(Path(browser).name.lower())
                    if expected and not product.startswith(expected):
                        raise RuntimeError(('unexpected browser',expected,product))
                    result=review(ws,f'http://127.0.0.1:{server.server_port}',work)
                except BaseException as failure:
                    try: call(ws,'Browser.close')
                    except Exception as close_error: failure.add_note(f'Browser.close: {close_error}')
                    raise
                else: call(ws,'Browser.close')
            if proc.wait(timeout=45)!=0: raise RuntimeError('unclean browser exit')
        finally:
            server.shutdown()
            if proc.poll() is None: proc.terminate();proc.wait(timeout=10)
    with (work/'result.json').open('x',encoding='utf8') as file:
        json.dump({'browser':product,**result},file,indent=2,ensure_ascii=False)
    print('PASS UI assertions:',result['assertions'],'screens:',len(result['screens']),'clean exit',flush=True)

if __name__=='__main__': main()
