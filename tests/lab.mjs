// One synthetic probe, not an adapter for the existing app.
import {reserve, answer, example} from '../p2/events.mjs';
import {openJournal,restoreBackup} from '../p2/storage.mjs';
import {MAX_BYTES} from '../p2/backup.mjs';

if (location.hostname === '127.0.0.1' && location.pathname === '/tests/lab.html') {
  mount(document.querySelector('section'));
  backupTools(document.querySelector('#backup'));
}

export function backupTools(box,space) {
  const button=document.createElement('button'), picker=document.createElement('input');
  const link=document.createElement('a'), status=document.createElement('p');
  status.setAttribute('role','status');
  button.textContent='تجهيز ملف';
  link.textContent='تنزيل النسخة'; link.hidden=true;
  picker.type='file'; picker.accept='.json'; picker.setAttribute('aria-label','استعادة ملف تجريبي');
  box.replaceChildren(button,link,document.createElement('hr'),picker,status);
  function message(stage,text) {
    box.dataset.stage=stage; status.textContent=text;
    button.disabled=picker.disabled=stage==='busy';
  }
  async function prepare() {
    message('busy','جارٍ التحقق…');
    if (link.href) URL.revokeObjectURL(link.href);
    link.hidden=true;
    let journal;
    try {
      journal=await openJournal(space);
      const text=await journal.exportBackup();
      const {body}=JSON.parse(text);
      link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      link.download='rahal-synthetic-'+body.count+'.json'; link.hidden=false;
      message('ready',`اللقطة تضم ${body.count} أحداث. ما يُحفظ بعدها يتطلب تصديرًا جديدًا.`);
    } catch { message('rejected','تعذر تجهيز ملف موثوق.'); }
    finally { journal?.close(); }
  }
  async function restore(file) {
    message('busy','جارٍ فحص النسخة واستعادتها منفصلة…');
    let copy;
    try {
      if (!file || file.size>MAX_BYTES) throw Error('BACKUP_SIZE');
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      const result=await restoreBackup(text);
      copy=await openJournal(result.space);
      if (await copy.exportBackup(result.version)!==text) throw Error('RESTORE_MISMATCH');
      message('verified',`تطابقت ${result.count} أحداث بعد الاستعادة. المساحة: ${result.space}`);
      return result;
    } catch { message('rejected','لم تتأكد الاستعادة؛ لم يُستبدل السجل الأصلي.'); }
    finally { copy?.close(); picker.value=''; }
  }
  button.onclick=prepare;
  picker.onchange=()=>restore(picker.files[0]);
  return {prepare,restore};
}

export async function mount(panel) {
  const context = {...example(), profileId:'00000000-0000-4000-8000-000000000001'};
  const status = document.createElement('p');
  const show = (stage, text) => {
    panel.dataset.stage = stage;
    status.textContent = text;
    panel.replaceChildren(status);
  };
  function saved(row) {
    show('saved', `محفوظ على هذا الجهاز · سجل ${row.localSeq} · النتيجة ${row.event.score}`);
  }
  const uncertain = () => show('uncertain','لم نتأكد من الحفظ. أعد فتح المختبر للتحقق.');
  show('opening','التحقق من آخر حدث…');
  let journal;
  try {
    journal = await openJournal();
    const existing = await journal.resume(context);
    const owner = await journal.ownership(context);
    if (!owner.writable && existing?.event.type !== 'answered') {
      show('readonly','هذه الجلسة للقراءة فقط.');
      const control = document.createElement('button');
      const pending = {};
      control.textContent = 'استلام الكتابة هنا';
      control.onclick = () => {
        control.disabled = true;
        pending.transfer = journal.takeOver(context,owner.generation).then(display).catch(() => {
          journal.close(); uncertain();
        });
      };
      panel.append(control);
      return pending;
    }
    return await display();
    async function display() {
      const row = await journal.resume(context) ?? await journal.append(reserve(context));
      if (row.event.type === 'answered') {
        saved(row);
        journal.close();
        return;
      }
      show('open','اختبار اصطناعي: اختر المربع');
      const machine = {};
      for (const id of row.event.context.order) {
        const button = document.createElement('button');
        button.textContent = id === 2 ? 'مربع □' : 'دائرة ○';
        button.onclick = () => {
          if (panel.dataset.stage !== 'open') return;
          panel.dataset.stage = 'saving';
          status.textContent = 'جارٍ الحفظ…';
          panel.querySelectorAll('button').forEach(b => { b.disabled = true; });
          machine.finished = journal.append(answer(row.event, Number(id === 2)))
            .then(saved, uncertain).finally(journal.close);
        };
        panel.append(button);
      }
      return machine;
    }
  } catch {
    journal?.close();
    uncertain();
  }
}
