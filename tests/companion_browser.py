"""Rahal mascot only: use the local demo, a new profile and an explicit scratch dir.
Run python -B tests/companion_browser.py [--edge] [--frames]. No learner data.
"""
import base64, json, os, runpy, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.request import urlopen
from websockets.sync.client import connect

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT/'web/index.html').as_uri()+'?demo=1'
cdp = runpy.run_path(str(ROOT/'tests/browser.py'))['call']


def review(ws, out):
    def call(method, **args):
        return cdp(ws, method, **args)

    def js(expr):
        reply = call('Runtime.evaluate', expression=expr, returnByValue=True, awaitPromise=True)
        if 'exceptionDetails' in reply:
            raise RuntimeError(reply['exceptionDetails'].get('exception', {}).get('description', 'JS error'))
        return reply['result'].get('value')

    def size(w, h):
        call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=False)

    def motion(reduced):
        call('Emulation.setEmulatedMedia', features=[dict(name='prefers-reduced-motion', value='reduce' if reduced else 'no-preference')])

    def key(name, code):
        for action in ['keyDown','keyUp']:
            text = '\r' if name=='Enter' and action=='keyDown' else ''
            call('Input.dispatchKeyEvent', type=action, key=name, code=name, text=text, windowsVirtualKeyCode=code)

    def shot(name, clip=None):
        params = {'clip':clip} if clip else {}
        png = call('Page.captureScreenshot', format='png', **params)['data']
        (out/(name+'.png')).write_bytes(base64.b64decode(png))

    passed = []
    def check(label, expr):
        if js(expr) is not True:
            shot('failure')
            raise AssertionError((label,js('[buddy.dataset.scene,buddy.dataset.motion,document.activeElement.id,innerWidth]')))
        passed.append(label)

    call('Page.enable')
    call('Network.enable')
    call('Network.setBlockedURLs',urls=['http://*','https://*','ws://*','wss://*'])
    # Observe from the first document, not only after the test script is injected.
    call('Page.addScriptToEvaluateOnNewDocument',source='''
        window.issues=[]; window.__storageWrites=0;
        addEventListener('error',e=>issues.push(e.message||'error'),true);
        addEventListener('unhandledrejection',e=>issues.push('promise'));
        const nativeSet=Storage.prototype.setItem;
        Storage.prototype.setItem=function(...args){window.__storageWrites++;return nativeSet.apply(this,args)};
        window.__companionEarly=document.readyState==='loading'&&!document.querySelector('#companion');
    ''')
    size(820,1050)
    motion(False)
    call('Page.navigate',url=URL)
    deadline = time.monotonic()+15
    while not js('document.readyState==="complete" && location.href==='+json.dumps(URL)):
        if time.monotonic()>deadline: raise TimeoutError('demo did not load')
        time.sleep(.05)
    js('document.fonts.ready.then(()=>true)')
    check('early error and write observer installed before site scripts', 'window.__companionEarly===true && Array.isArray(issues)')
    js('''const buddy=document.querySelector('#companion'), label=document.querySelector('#buddyText');
        const gestures=()=>buddy.getAnimations({subtree:true}).filter(a=>a.animationName);
        const view=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))));
        const snapshot=()=>JSON.stringify([user,quiz]);
        say=()=>{};Math.random=()=>0.999;true''')
    check('local synthetic mode and existing portrait', '''isDemo && buddy.dataset.scene==='awards' &&
       buddy.querySelectorAll('image[href="icon.png"]').length===4 && buddy.querySelector('svg').getAttribute('aria-hidden')==='true' ''')
    check('home wave',"go(0); gestures().some(a=>a.animationName==='rahalWave')")
    js('startQuiz(1,0);const baseline=snapshot(),firstTip=label.textContent;buddyNext.focus()')
    if '--frames' in sys.argv: shot('prompt')
    key('Enter',13)
    check('request tip by keyboard without grading', '''firstTip!==label.textContent && buddyAnnounce.textContent===label.textContent &&
          document.activeElement===buddyNext && snapshot()===baseline''')
    if '--frames' in sys.argv:
        js('gestures().forEach(a=>a.finish());view()')
        shot('advice')
    key('Tab',9);key('Enter',13)
    check('keyboard pause',"document.activeElement===buddyMotion && buddyMotion.getAttribute('aria-pressed')==='true' && !gestures().length")
    key('Tab',9);key('Enter',13)
    check('keyboard collapse',"document.activeElement===buddyFold && !buddyBody.getClientRects().length && buddyFold.getAttribute('aria-expanded')==='false'")
    key('Enter',13)
    check('reopen keeps focus and pause',"document.activeElement===buddyFold && buddyBody.getClientRects().length>0 && rahGuide.quiet() && snapshot()===baseline")
    js('buddyMotion.click(); document.querySelector(".choice.correct").click();const claps=gestures();claps.forEach(a=>{a.pause();a.currentTime=0});true')
    check('correct: two paws animate twice and next stays focused', '''['rahalClapLeft','rahalClapRight'].every(n=>claps.some(a=>a.animationName===n && a.effect.getTiming().iterations===2)) && document.activeElement.matches('#feedback .btn')''')
    # SVG group bounds include the full unclipped icon. Measure the facing edges of the paw cutouts.
    js('''const pawX=side=>new DOMPoint(194,118).matrixTransform(buddy.querySelector('.paw'+side+' image').getScreenCTM()).x;
          const spread=()=>pawX('Right')-pawX('Left');
          const openGap=spread();claps.forEach(a=>a.currentTime=180);view()''')
    print('Paw gaps in CSS pixels:',js('[openGap,spread()]'),flush=True)
    check('paws meet then separate', 'openGap>8 && Math.abs(spread())<2')
    shot('applause')
    if '--frames' in sys.argv:
        for i in range(20):
            js('claps.forEach(a=>a.currentTime='+str(i*40)+');view()')
            shot('clap-%02d'%i)
    js('claps.forEach(a=>a.finish());view()')
    check('no looping or stuck pose',"!gestures().length && spread()>8")
    check('no replay on a paused correction', "go(0);resumeLesson(0);buddy.dataset.scene==='resume' && !gestures().length")
    if '--frames' in sys.argv: shot('resumed')
    check('wrong choice: supportive nod, not applause', '''advance();document.querySelector('.choice:not(.correct)').click();
       buddy.dataset.scene==='retry' && gestures().some(a=>a.animationName==='rahalNod') && !gestures().some(a=>a.animationName.includes('Clap'))''')
    if '--frames' in sys.argv:
        js('const nod=gestures();nod.forEach(a=>a.pause());true')
        for i in range(15):
            js('nod.forEach(a=>a.currentTime='+str(i*40)+');view()')
            shot('encourage-%02d'%i)
        js('nod.forEach(a=>{a.currentTime=100;a.play()});true')
    motion(True);js('view()')
    check('live reduced motion stops animation', "!gestures().length && buddyMotion.getAttribute('aria-disabled')==='true'")
    check('cannot override system setting; feedback remains', '''buddyMotion.click();advance();document.querySelector('.correct').click();
        buddy.dataset.tone==='win' && label.textContent.length>8 && !gestures().length && rahGuide.quiet()''')
    shot('quiet')
    motion(False);js('view()')
    check('no old applause when motion returns',"!gestures().length && !rahGuide.quiet()")
    js('go(0);switchLang(2);learn(3,0)')
    check('Chinese advice after changing language', "buddy.dataset.scene==='hanzi' && !label.textContent.includes('猫')")
    js('startRecall(1,true);buddyNext.click()')
    check('no revealed cue or false reward on self-assessment', '''!label.textContent.includes('猫') && !label.textContent.includes('māo') &&
        (showRecall(),buddy.dataset.scene==='compare') && buddy.dataset.motion!=='clap' ''')
    js('startQuiz(1,3);document.querySelector(".correct").click()')
    for w,h in [(320,660),(375,812),(820,1180),(1180,820)]:
        size(w,h);js('view()')
        check(f'fits {w}x{h}, readable controls outside answers', '''(()=>{
            const b=buddy.getBoundingClientRect(),a=document.querySelector('.choices').getBoundingClientRect();
            return b.width>0&&b.left>=0&&b.right<=innerWidth&&b.top>=a.bottom&&buddy.scrollWidth<=buddy.clientWidth+1&&
                b.bottom<=document.querySelector('#feedback').getBoundingClientRect().top&&
                [...buddy.querySelectorAll('button')].every(el=>el.offsetWidth>=44&&el.offsetHeight>=44)
        })()''')
        if w==375: shot('compact')
    js('''writingDeck=[units[3].words.find(w=>w[1]==='Cat')];writingN=hit=0;writeOne();
          const helpButton=document.querySelector('button[onclick="textHint()"]');myWord.value='mao';checkWriting();true''')
    check('Pinyin feedback has no stale hint action', '''buddy.dataset.scene==='romanized' && !helpButton.getClientRects().length &&
          document.activeElement.matches('#checked .btn') && label.textContent.includes('النغمات')''')
    check('single accessible status, no spoken duplication', '''document.querySelectorAll('#companion').length===1 &&
        buddyAnnounce.getAttribute('role')==='status' && buddyAnnounce.textContent==='' && !buddy.contains(document.activeElement)''')
    size(375,812)
    js('''readStory(0);document.querySelector('#sq0 button:not(.right)').click();view()''')
    check('story correction is readable without color, even if the companion is folded', '''(()=>{
        const note=document.querySelector('#sq0 [role="status"]');buddyFold.click();
        return buddy.dataset.scene==='readAgain' && note!==null && note.getClientRects().length>0 &&
          note.textContent.includes(document.querySelector('#sq0 .right').textContent) && !buddyBody.getClientRects().length
    })()''')
    check('story praise and focus on the next prompt', '''buddyFold.click();document.querySelector('#sq1 .right').click();
        buddy.dataset.scene==='readWin' && document.activeElement.matches('#sq2 p') && document.querySelector('#sq1 [role="status"]').textContent.includes('صحيح')''')
    js('''startQuiz(2);document.querySelector('.correct').click();view()''')
    check('phone: next action stays visible after the guide reacts', '''(()=>{
        const box=document.activeElement.getBoundingClientRect();return document.activeElement.matches('#feedback .btn')&&
        box.top>=0&&box.bottom<=innerHeight && buddy.getBoundingClientRect().bottom<=box.top
    })()''')
    shot('phone-response')
    check('pause clears ongoing decorative particles', '''finish('تجربة','',true);const started=!!document.querySelector('.burst');buddyMotion.click();
        started && !gestures().length && ![...document.querySelectorAll('.burst')].some(n=>n.getAnimations().length && n.getClientRects().length)''')
    check('no demo writes or unexpected runtime errors', "issues.length===0 && __storageWrites===0 && localStorage.length===0 && sessionStorage.length===0 && !performance.getEntriesByType('resource').some(r=>/^https?:/.test(r.name))")
    return {'browser':call('Browser.getVersion')['product'],'count':len(passed),'checks':passed}


def main():
    browser = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' if '--edge' in sys.argv else 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    out = Path(tempfile.mkdtemp(prefix='rahal-guide-',dir=os.environ['TMPDIR'])).resolve()
    print('Evidence:',out,flush=True)
    profile = out/'profile'
    process = subprocess.Popen([browser,'--headless=new','--disable-background-networking','--disable-sync','--disable-extensions',
        '--no-first-run','--no-default-browser-check','--disable-component-update','--mute-audio','--remote-debugging-port=0',
        '--user-data-dir='+str(profile),'about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic()+20
        while time.monotonic()<deadline:
            try:
                port = int((profile/'DevToolsActivePort').read_text().splitlines()[0])
                with urlopen(f'http://127.0.0.1:{port}/json/list',timeout=1) as response:
                    tab = next(t for t in json.load(response) if t['type']=='page' and t['url']=='about:blank')
                break
            except (OSError,StopIteration,ValueError,IndexError): time.sleep(.08)
        else: raise TimeoutError('isolated browser unavailable')
        with connect(tab['webSocketDebuggerUrl'],open_timeout=5,close_timeout=2,max_size=16*1024*1024) as ws:
            result=review(ws,out)
            cdp(ws,'Browser.close')
        # A slow profile flush must not turn a partial run into a PASS report.
        if process.wait(timeout=45)!=0:
            raise RuntimeError('nonzero exit from isolated browser')
        with (out/'result.json').open('x',encoding='utf-8') as report:
            json.dump(result,report,indent=2)
        print('PASS',result['browser'],result['count'],'companion checks; clean exit')
    finally:
        if process.poll() is None:
            process.terminate();process.wait(timeout=10)


if __name__=='__main__': main()
