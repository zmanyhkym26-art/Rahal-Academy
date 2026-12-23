"""Run the reviewed baseline, Node contract and isolated browser test without installing anything."""
from pathlib import Path
import hashlib, os, re, subprocess, sys, time

root = Path(__file__).resolve().parents[1]
log = []

def run(args, env=None):
    t = time.monotonic()
    proc = subprocess.run(args, cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                          env=env, encoding='utf-8', errors='replace', timeout=120)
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
node = run(['node','--test','tests/contract.test.mjs'])
if '# pass 5\n' not in node or '# fail 0' not in node: raise SystemExit('Contract count')
browsers = [os.getenv('RAHAL_BROWSER')]
if '--edge' in sys.argv:
    browsers.append(os.environ.get('RAHAL_EDGE','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'))
for browser in browsers:
    env = dict(os.environ)
    if browser: env['RAHAL_BROWSER'] = browser
    result = run([sys.executable,'-B','tests/browser.py'],env)
    if 'PASS 45 unique checks;' not in result: raise SystemExit('Browser count')
for path in [*files,root/'tests/browser.py',root/'tests/verify.py',root/'tests/lab.html']:
    log.append(hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.relative_to(root).as_posix())
print('PASS baseline + contract + browser(s):',len(browsers))
if '--record' in sys.argv:
    with (root/'docs/P2_RESULTS.txt').open('x',encoding='utf8',newline='\n') as target:
        target.write('\n\n'.join(log)+'\n')
