"""Negative controls for ui-review.py. One synthetic, disposable run per invocation.

No app file is modified. Only the test page receives a deliberate fault. A control
passes if and only if the real runner fails for that exact fault, without result.json.
"""
import argparse
from pathlib import Path
import runpy

CASES = {
    'lost-save': ('V1 answer saved before reload', '''
        if (persistent && d.Hello===2 && !d.I) {
            const normalSave=save;
            save=function(){
                if(d.I===2){window.uiFaultProbe='lost-save';return}
                return normalSave();
            };
        }
    '''),
    'dialogue-error': ('no faults before navigation', '''
        if (persistent && d.Hello===2 && d.I===2) {
            document.addEventListener('click',()=>{
                if(document.querySelector('#app').innerText.includes('تحديث الصفحة')){
                    window.uiFaultProbe='dialogue-error';
                    throw new Error('SYNTHETIC_DIALOGUE_ERROR');
                }
            },{once:true});
        }
    '''),
    'missing-observer': ('early error/storage observation and synthetic settings', None),
}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case',choices=CASES)
    case=parser.parse_args().case
    expected,script=CASES[case]
    run=runpy.run_path(str(Path(__file__).with_name('ui-review.py')))['main']
    lab=run.__globals__
    if script is None:
        lab['INIT']="window.uiFaultProbe='missing-observer';"
    else:
        lab['INIT']+="\naddEventListener('DOMContentLoaded',()=>{if(!isDemo){"+script+"}});"
    call=lab['call']
    review=lab['review']
    evidence=[]
    output=[]
    def observe(ws,method,**params):
        if method in ('Page.navigate','Browser.close'):
            state=call(ws,'Runtime.evaluate',expression='''window.uiFaultProbe ? [window.uiFaultProbe,
                window.faults||[],window.uiFaultProbe==='lost-save' && d.I===2 &&
                JSON.parse(localStorage.getItem('rahalV1'))[1].I===undefined] : null''',returnByValue=True)
            marker=state['result'].get('value')
            if marker: evidence.append(marker)
        return call(ws,method,**params)
    def track(ws,origin,work):
        output.append(work/'result.json')
        return review(ws,origin,work)
    lab.update(call=observe,review=track)
    def verify_fault():
        if len(evidence)!=1 or evidence[0][0]!=case: raise AssertionError(('fault not exercised',case,evidence))
        _,faults,lost=evidence[0]
        if case=='lost-save' and not lost: raise AssertionError('in-memory and persisted states did not diverge')
        if case=='dialogue-error' and not any('SYNTHETIC_DIALOGUE_ERROR' in f for f in faults):
            raise AssertionError('dialogue fault was not observed')
    try:
        run()
    except AssertionError as err:
        if not err.args or not isinstance(err.args[0],tuple) or err.args[0][0]!=expected: raise
        verify_fault()
        if len(output)!=1 or output[0].exists(): raise AssertionError('invalid pass report')
        print('NEGATIVE CONTROL PASS:',case,'rejected at:',expected,'; no result.json',flush=True)
    else:
        verify_fault()
        raise AssertionError(('FALSE PASS: fault ignored by runner',case,evidence))

if __name__=='__main__': main()
