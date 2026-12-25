"""Synthetic tests only. Each invocation uses a new browser profile and loopback port."""
import json, os, shutil, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
from websockets.sync.client import connect

ROOT = Path(__file__).resolve().parents[1]
BROWSER = os.getenv('RAHAL_BROWSER') or shutil.which('google-chrome') or shutil.which('chromium') or 'C:/Program Files/Google/Chrome/Application/chrome.exe'

class Files(BaseHTTPRequestHandler):
    def handle(self):
        try: super().handle()
        except ConnectionResetError: pass  # Chrome cancelled an unused preconnection.
    def log_message(self, format, *args): pass
    def do_GET(self):
        if self.path == '/':
            content, kind = b'<!doctype html><meta charset=utf-8><title>Rahal synthetic lab</title>', 'text/html'
        elif self.path == '/peer':
            content, kind = b'<!doctype html><script type=module src="/tests/peer.mjs"></script>', 'text/html'
        elif self.path == '/tests/lab.html':
            content, kind = (ROOT/'tests/lab.html').read_bytes(), 'text/html'
        elif self.path in ('/p2/events.mjs','/p2/storage.mjs','/p2/replay.mjs','/p2/backup.mjs','/p2/segments.mjs','/p2/parts.mjs',
                           '/tests/browser.mjs','/tests/lab.mjs','/tests/peer.mjs','/tests/races.mjs',
                           '/p2/day.mjs','/p2/planner.mjs','/p2/routes.mjs','/p2/learning.mjs','/p2/schedule.mjs','/p2/checks.mjs','/tests/decision.mjs',
                           '/tests/perf.mjs','/tests/strict.mjs','/tests/transfer.mjs','/tests/parts.mjs','/tests/audit.mjs','/tests/scale.mjs','/tests/volume.mjs','/tests/turns.mjs','/tests/restore.mjs') and (ROOT / self.path[1:]).is_file():
            content, kind = (ROOT / self.path[1:]).read_bytes(), 'text/javascript'
        else:
            return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type', kind + '; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'none'")
        self.end_headers()
        self.wfile.write(content)

def call(ws, method, **params):
    ws.send(json.dumps(dict(id=1, method=method, params=params)))
    while True:
        reply = json.loads(ws.recv(timeout=900))
        if reply.get('id') == 1:
            if 'error' in reply: raise RuntimeError(reply['error']['message'])
            return reply['result']

def launch(port, profile, stage, state):
    origin = f'http://127.0.0.1:{port}/'
    proc = subprocess.Popen([BROWSER, '--headless=new', '--enable-precise-memory-info', '--no-first-run', '--no-default-browser-check',
        '--disable-popup-blocking', '--disable-background-networking', '--disable-sync', '--disable-extensions', '--disable-component-update',
        '--remote-debugging-port=0', '--user-data-dir='+profile, origin], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        deadline = time.monotonic()+20
        while time.monotonic()<deadline:
            try:
                debug = int((Path(profile)/'DevToolsActivePort').read_text().splitlines()[0])
                with urlopen(f'http://127.0.0.1:{debug}/json/list', timeout=1) as response:
                    tab = next(t for t in json.load(response) if t['url']==origin and t['type']=='page')
                break
            except (OSError, StopIteration, ValueError, IndexError): time.sleep(.1)
        else: raise TimeoutError('isolated browser did not start')
        with connect(tab['webSocketDebuggerUrl'],open_timeout=5,close_timeout=2,max_size=24*1024*1024) as ws:
            print(stage,call(ws,'Browser.getVersion')['product'],flush=True)
            while time.monotonic() < deadline:
                ready = call(ws,'Runtime.evaluate',expression="location.href === " + json.dumps(origin) + " && document.readyState === 'complete'")
                if ready['result'].get('value'): break
                time.sleep(.05)
            else: raise TimeoutError('lab page not loaded')
            module = stage[5:] if stage in ('unit-strict','unit-parts','unit-decision') else 'perf' if stage in ('baseline','strict','growth') else 'scale' if stage.startswith('bulk-') else 'restore' if stage in ('export','restore','confirm') else 'browser'
            expr = "import('/tests/%s.mjs').then(m=>m.run(%s,%s))" % (module,json.dumps(stage),json.dumps(state))
            result = call(ws,'Runtime.evaluate',expression=expr,awaitPromise=True,returnByValue=True)
            if 'exceptionDetails' in result:
                raise RuntimeError(result['exceptionDetails'].get('exception',{}).get('description','browser exception'))
            value = result['result']['value']
            print(json.dumps(value['passed']),flush=True)
            call(ws,'Browser.close')
        proc.wait(timeout=12)
        return value
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)

if __name__ == '__main__':
    if sys.argv[1:] == ['--manual']:
        with ThreadingHTTPServer(('127.0.0.1',8769),Files) as server:
            print('http://127.0.0.1:8769/tests/lab.html',flush=True)
            try: server.serve_forever()
            except KeyboardInterrupt: pass
        sys.exit(0)
    scratch = os.environ.get('TMPDIR') or tempfile.gettempdir()
    profile = tempfile.mkdtemp(prefix='rahal-synthetic-', dir=scratch)
    with ThreadingHTTPServer(('127.0.0.1',0), Files) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        state, checks = None, []
        try:
            recovery = ('export','restore','confirm')
            phases = recovery if '--recovery' in sys.argv else ('present','unassisted','submit','resume',*recovery)
            if '--scale' in sys.argv: phases=('bulk-export','bulk-restore','bulk-confirm')
            if '--strict' in sys.argv: phases=('unit-strict',)
            if '--parts' in sys.argv: phases=('unit-parts',)
            for phase in phases:
                if phase in ('restore','bulk-restore'):
                    if not isinstance(state,dict) or not isinstance(state.get('file'),str):
                        raise RuntimeError('missing export')
                    # New browser profile: the external file is the only input, not the first IDB.
                    output=Path(tempfile.mkdtemp(prefix='rahal-files-',dir=scratch))/'synthetic.json'
                    output.write_bytes(state['file'].encode('utf-8'))
                    profile=tempfile.mkdtemp(prefix='rahal-recovered-',dir=scratch)
                    state={'file':output.read_bytes().decode('utf-8')}
                result = launch(server.server_port,profile,phase,state)
                checks.extend(result['passed'])
                state = result['state']
        finally:
            server.shutdown()
    if not checks or len(checks)!=len(set(checks)): raise AssertionError('invalid browser evidence')
    print('PASS',len(checks),'unique checks;',len(phases),'separate browser launches')
