"""Run the reviewed baseline, Node contract and isolated browser test without installing anything."""
from pathlib import Path
import hashlib, os, re, subprocess, sys, time

root = Path(__file__).resolve().parents[1]
log = []

def run(args, env=None):
    t = time.monotonic()
    proc = subprocess.run(args, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          env=env, encoding='utf-8', errors='replace', timeout=600 if '--scale' in sys.argv else 120)
    if proc.returncode:
        raise SystemExit(proc.stdout)
    text = proc.stdout.replace(str(root),'[root]').strip()
    log.append(f'{Path(args[0]).name} {" ".join(args[1:])} ({time.monotonic()-t:.2f}s)\n{text}')
    print(text.splitlines()[-1] if text else args[-1]+': OK',flush=True)
    return text

run(['node','-v'])
run([sys.executable,'--version'])
run(['node','check.cjs'])
files = sorted([*root.glob('p2/*.mjs'),*root.glob('tests/*.mjs')])
for path in files:
    run(['node','--check',path.relative_to(root).as_posix()])
for path in root.glob('p2/*.mjs'):
    if re.search(r'localStorage|sessionStorage|rahalV1|rahalPortableV1|fetch\(|WebSocket|XMLHttpRequest|sendBeacon|/web/', path.read_text('utf8')):
        raise SystemExit('Unexpected legacy/network reference')
log.append('PASS static module isolation')
tests = sorted(p.relative_to(root).as_posix() for p in root.glob('tests/*.test.mjs'))
if not tests: raise SystemExit('No Node tests')
node = run(['node','--test','--test-reporter=tap',*tests])
counts = {k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped|todo|cancelled) (\d+)$',node,re.M)}
if not counts.get('pass') or counts.get('tests') != counts['pass'] or any(counts.get(k)!=0 for k in ('fail','skipped','todo','cancelled')):
    raise SystemExit('Incomplete Node checks')
print('TAP passed:', counts['pass'])
if '--scale' in sys.argv:
    volume = run(['node','tests/volume.mjs'])
    if volume.count('"allRowsAndCheckpoints":true')!=2: raise SystemExit('Incomplete volume checks')
    perf = run([sys.executable,'-B','tests/measure.py','strict','20'])
    for size in (100,1000,5000,10000,30000):
        if f'"size": {size}, "end": {size+40},' not in perf: raise SystemExit('Missing timing: '+str(size))
browsers = [os.getenv('RAHAL_BROWSER')]
if '--edge' in sys.argv:
    browsers.append(os.environ.get('RAHAL_EDGE','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'))
for browser in browsers:
    env = dict(os.environ)
    if browser: env['RAHAL_BROWSER'] = browser
    result = run([sys.executable,'-B','tests/browser.py'],env)
    if not re.search(r'^PASS [1-9]\d* unique checks;',result,re.M): raise SystemExit('Incomplete browser run')
    for label in ['commit-first: 100 verified','transfer-first: 100 verified','simultaneous: 100 verified',
                  'restart before hint:', 'same opportunity=OPPORTUNITY_TAKEN','conflicting replay refused',
                  'summary repaired from verified history','corrupt journal refuses further writes',
                  'interrupted restore: events','rollback empty: meta','second generation multiorigin roundtrip',
                  'manual bad file refused without overwrite','invalid turn leaves original intact: skillVersion',
                  'same family form and item variants survive replay and restore','bounded events:',
                  'compact import aborted in second page','legacy file above compact threshold verifies in lab']:
        if label not in result: raise SystemExit('Missing coverage: '+label)
    learn = run([sys.executable,'-B','tests/learning_browser.py'],env)
    if 'PASS learning browser' not in learn or not all(x in learn for x in (
            'restored priority from evidence', 'journal decision day 2', 'stable scheduling day 5',
            'stamp retained', 'gate resumed', 'hint persisted', 'v3 restore exact', 'no lossy downgrade',
            'overnight pinned gate', 'overnight stamp restored')):
        raise SystemExit('Incomplete learning checks')
    if '--scale' in sys.argv:
        bulk = run([sys.executable,'-B','tests/browser.py','--scale'],env)
        for label in ['bulk-export.export:', 'bulk-restore.restore:', 'bulk-confirm.appendAt11001:',
                      '10000 attempts: 22000 rows, 4 cursors, summaries and bytes identical after restart']:
            if label not in bulk: raise SystemExit('Missing scale check: '+label)
        new = run([sys.executable,'-B','tests/browser.py','--strict'],env)
        parts = run([sys.executable,'-B','tests/browser.py','--parts'],env)
        for label in ['detectionMs=', 'real windows both quarantined', 'one receipt and reward',
                      'retry quarantine after abort fences cached writer', 'diagnostic abort cannot roll back fence',
                      'malformed ownership leaves both handles healthy', 'malformed takeOver leaves both handles healthy',
                      'bad input not corruption', 'save detects fresh', 'save detects state', 'full before export',
                      'old page detected with concurrent learning at 30k','no partially visible journal',
                      'abort after activation request','activation rollback keeps staging inaccessible',
                      'activation rollback leaves source intact','reject excess depth before JSON.parse',
                      '30001st event retained','refuse order','refuse duplicate','refuse missing','refuse damaged',
                      'v1 import byte-identical','v2 import byte-identical']:
            if label not in new+parts: raise SystemExit('Missing incremental check: '+label)
for path in [*files,root/'tests/browser.py',root/'tests/verify.py',root/'tests/measure.py',root/'tests/learning_browser.py',root/'tests/lab.html']:
    log.append(hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.relative_to(root).as_posix())
print('PASS baseline + contract + browser(s):',len(browsers))
if '--record' in sys.argv or '--record-final' in sys.argv:
    if '--scale' not in sys.argv: raise SystemExit('Recording requires --scale')
    target = root/('docs/B_ACCEPTANCE_FINAL.txt' if '--record-final' in sys.argv else 'docs/B_FINAL.txt')
    with target.open('x',encoding='utf8',newline='\n') as out:
        out.write('\n\n'.join(log)+'\n')
