// One synthetic probe, not an adapter for the existing app.
import {reserve, answer, example} from '../p2/events.mjs';
import {openJournal} from '../p2/storage.mjs';

if (location.hostname === '127.0.0.1' && location.pathname === '/tests/lab.html') {
  mount(document.querySelector('section'));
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
