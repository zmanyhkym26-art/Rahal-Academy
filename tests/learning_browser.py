"""Isolated learning lab; local browser restarts and a real synthetic file."""
import os, runpy, sys, tempfile, threading
from pathlib import Path
from http.server import ThreadingHTTPServer
lab=runpy.run_path(str(Path(__file__).with_name('browser.py')))
Files,launch=lab['Files'],lab['launch']
scratch = Path(os.environ.get('TMPDIR') or tempfile.gettempdir())
folder = Path(tempfile.mkdtemp(prefix='lab-B-', dir=scratch))
with ThreadingHTTPServer(('127.0.0.1', 0), Files) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        state, passed = {}, []
        for phase in ('hint', 'mid', 'finish', 'restore', 'pause', 'overnight'):
            if phase == 'pause':
                state = {}
            if phase == 'restore':
                file = folder/'synthetic.rah'
                with file.open('xb') as f:
                    f.write(state.pop('file').encode('ascii'))
                state['file'] = file.read_bytes().decode('ascii')
                print('archive bytes:',file.stat().st_size)
            profile=folder/('source' if phase!='restore' else 'independent')
            result=launch(server.server_port, str(profile), 'unit-decision', {**state,'phase':phase})
            passed.extend(result['passed'])
            state=result['state']
    finally:
        server.shutdown()
if len(passed)!=len(set(passed)) or not {'hint persisted','gate resumed','stamp retained','v3 restore exact',
                                        'stale plan refused','overnight stamp restored'}.issubset(passed):
    sys.exit('Incomplete B checks')
print('PASS learning browser',len(passed),'checks; six launches, two profiles')
