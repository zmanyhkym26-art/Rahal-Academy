"""Synthetic abrupt-close and transient storage failure check for B.
Fresh profiles, loopback only, no learner data. Run with explicit TMPDIR scratch.
"""
import json, os, runpy, shutil, subprocess, sys, tempfile, threading, time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
import psutil
from websockets.sync.client import connect

if not __debug__: raise RuntimeError('assertions required')
ROOT=Path(__file__).resolve().parents[1]
work=Path(tempfile.mkdtemp(prefix='rahal-b-crash-',dir=os.environ['TMPDIR'])).resolve()
browser=os.getenv('RAHAL_BROWSER') or 'C:/Program Files/Google/Chrome/Application/chrome.exe'
allowed=['/tests/lab.html','/tests/lab.mjs','/tests/transfer.mjs','/tests/crash.mjs',
         '/p2/events.mjs','/p2/segments.mjs','/p2/parts.mjs','/p2/backup.mjs','/p2/replay.mjs',
         '/p2/schedule.mjs','/p2/learning.mjs','/p2/day.mjs','/p2/planner.mjs','/p2/routes.mjs',
         '/p2/checks.mjs','/p2/storage.mjs']
class Files(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_GET(self):
        if self.path not in allowed: return self.send_error(404)
        path=ROOT/self.path[1:]
        if not path.is_file() or path.is_symlink(): return self.send_error(404)
        self.send_response(200)
        kind='text/html' if path.suffix=='.html' else 'text/javascript'
        self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'")
        self.end_headers()
        try:self.wfile.write(path.read_bytes())
        except (ConnectionResetError,BrokenPipeError,ConnectionAbortedError):pass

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
        except (OSError,ValueError,IndexError,StopIteration):time.sleep(.08)
    else:raise TimeoutError('new browser not ready')
    return proc,connect(tab['webSocketDebuggerUrl'],open_timeout=6,close_timeout=2,max_size=16*1024*1024)

def call(ws,method,**params):
    ws.send(json.dumps(dict(id=1,method=method,params=params)))
    while True:
        r=json.loads(ws.recv(timeout=180))
        if r.get('id')==1:
            if 'error' in r:raise RuntimeError(r['error']['message'])
            return r['result']
def js(ws,code):
    r=call(ws,'Runtime.evaluate',expression=code,returnByValue=True,awaitPromise=True)
    if 'exceptionDetails' in r:
        raise RuntimeError(r['exceptionDetails'].get('exception',{}).get('description',str(r['exceptionDetails']))[:700])
    return r['result'].get('value')
def open_lab(ws,origin):
    call(ws,'Page.enable');call(ws,'Network.enable');call(ws,'Network.setBlockedURLs',urls=['https://*/*'])
    r=call(ws,'Page.navigate',url=origin+'/tests/lab.html')
    if r.get('errorText'):raise RuntimeError(r['errorText'])
    end=time.monotonic()+12
    while time.monotonic()<end:
        if js(ws,"document.readyState==='complete' && location.pathname==='/tests/lab.html'"):break
        time.sleep(.05)
    else:raise TimeoutError('lab did not load')
def module_call(ws,name,arg=None):
    expr=f"import('/tests/crash.mjs').then(m=>m.{name}({json.dumps(arg) if arg is not None else ''}))"
    return js(ws,expr)
def kill_tree(proc,ws=None):
    try:
        parent=psutil.Process(proc.pid); kids=parent.children(recursive=True)
        for p in kids:
            try:p.kill()
            except psutil.Error:pass
        proc.kill();proc.wait(timeout=20);psutil.wait_procs(kids,timeout=10)
    except psutil.Error:pass
    if ws:
        try:ws.close()
        except Exception:pass

checks=[]; evidence={}
with ThreadingHTTPServer(('127.0.0.1',0),Files) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    try:
        # Transient storage failure: no partial event, no quarantine, retry once succeeds.
        prof=work/'quota-profile';proc,ws=start(prof)
        try:
            open_lab(ws,origin)
            q=module_call(ws,'quota')
            assert q['thrown'] and q['caught']=='QuotaExceededError:synthetic quota',q
            assert q['before']==q['after'] and q['beforeRows']==q['afterRows'] and not q['blocked'],q
            assert q['retry']==len(q['before'])+1 and len(q['final'])==len(q['before'])+1 and q['final'][:len(q['before'])]==q['before'],q
            assert q['finalRows'][:len(q['beforeRows'])]==q['beforeRows'],q
            assert q['head']['localSeq']==len(q['final']),q
            evidence['quota']=q
            checks+=['quota: rejected DOMException without acknowledging event',
                     'quota: timeline bytes/ids unchanged after failed transaction',
                     'quota: healthy journal remains writable and retry commits one event']
        finally:
            try:call(ws,'Browser.close');proc.wait(timeout=40)
            except Exception:pass
            if proc.poll() is None:
                proc.kill();proc.wait(timeout=15)
            try:ws.close()
            except Exception:pass
        # Abrupt process death after acknowledged writes, then restart same profile.
        prof=work/'crash-profile';proc,ws=start(prof)
        try:
            open_lab(ws,origin);state=module_call(ws,'prep')
            assert state and len(state['ids'])==state['count']==4 and len(state['plan']['tasks'])==3,state
            proc.kill();proc.wait(timeout=20)
            try:ws.close()
            except Exception:pass
            time.sleep(.35)
            checks.append('crash: killed browser process without graceful close after 4 acknowledged events')
        finally:kill_tree(proc)
        proc2,ws2=start(prof)
        try:
            open_lab(ws2,origin)
            v=module_call(ws2,'verify',state)
            assert v['before']=={'plan':True,'head':True,'rows':True},v
            assert v['appended']==state['count']+1 and v['end']==state['count']+1 and v['final']==state['count']+1 and v['planStillEqual'] and not v['blocked'],v
            evidence['crash']={'eventsBeforeKill':state['count'],'appendAfterRestart':v['appended'],'end':v['end'],'before':v['before'],'blocked':v['blocked']}
            checks+=['crash: reopened same profile, original plan/head/all event ids intact',
                     'crash: next event appended once, plan still pinned, journal healthy']
        finally:
            try:call(ws2,'Browser.close');proc2.wait(timeout=40)
            except Exception:pass
            if proc2.poll() is None:
                proc2.kill();proc2.wait(timeout=15)
            try:ws2.close()
            except Exception:pass
        # A damaged state must not allow metadata ownership writes via takeOver.
        prof=work/'damage-takeover-profile';proc3,ws3=start(prof)
        try:
            open_lab(ws3,origin);d=module_call(ws3,'takeoverAfterDamage')
            assert d['error']=='CORRUPT' and d['result'] is None and d['blocked'],d
            assert d['ownerUnchanged'] and d['generationAfter']==d['generationBefore'],d
            evidence['damagedTakeover']=d
            checks.append('damage: takeOver rejects damaged state and does not rewrite owner/generation')
        finally:
            try:call(ws3,'Browser.close');proc3.wait(timeout=40)
            except Exception:pass
            if proc3.poll() is None:
                proc3.kill();proc3.wait(timeout=15)
            try:ws3.close()
            except Exception:pass
    finally:server.shutdown()
result=dict(browser=browser,date=datetime.now().astimezone().isoformat(timespec='seconds'),checks=checks,evidence=evidence,
            scope='Synthetic B only; profile killed after acknowledged transaction. Does not simulate power loss mid-transaction or a physical tablet; those require separate tests.')
with (work/'result.json').open('x',encoding='utf8') as f:json.dump(result,f,ensure_ascii=False,indent=2)
print('Result:',(work/'result.json').as_posix())
print('PASS B durability checks:',len(checks),'browser:',browser)
