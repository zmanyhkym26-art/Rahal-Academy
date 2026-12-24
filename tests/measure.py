"""Local browser only. Each size gets an independent isolated profile."""
import threading, tempfile, os, sys, json, runpy
from http.server import ThreadingHTTPServer
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
lab=runpy.run_path(str(ROOT/'tests/browser.py'))
Files,launch=lab['Files'],lab['launch']

stage=sys.argv[1]
if stage not in ('baseline','strict','growth'): raise ValueError(stage)
sizes=[0] if stage=='growth' else [100,1000,5000,10000,30000]
repeats=int(sys.argv[2]) if len(sys.argv)>2 else (500 if stage=='growth' else 20)
if not 1<=repeats<=20000: raise ValueError(repeats)
folder=Path(os.environ.get('TMPDIR') or tempfile.gettempdir())
with ThreadingHTTPServer(('127.0.0.1',0),Files) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        for size in sizes:
            profile=tempfile.mkdtemp(prefix='rahal-perf-',dir=folder)
            result=launch(server.server_port,profile,stage,dict(size=size,repeats=repeats))
            assert result['passed'][0]['end']==size+2*repeats
            if '--record' in sys.argv:
                file=ROOT/'docs'/('perf-'+stage+'.jsonl')
                with file.open('x' if size==sizes[0] else 'a',encoding='utf8',newline='\n') as out:
                    out.write(json.dumps(result['passed'][0])+'\n')
    finally: server.shutdown()
