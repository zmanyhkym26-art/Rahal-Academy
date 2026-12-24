import {openJournal} from '../p2/storage.mjs';
import {openSegments,importBackup} from '../p2/segments.mjs';
import {MAX_BYTES} from '../p2/backup.mjs';
import {restoreParts,split,container} from '../p2/parts.mjs';

// Manual synthetic transfer only. A failed import does not change the selected source.
export function mountTransfer(box) {
  const exportButton=document.createElement('button'), pick=document.createElement('input');
  const download=document.createElement('a'), status=document.createElement('p');
  let source;
  exportButton.textContent='تجهيز أرشيف كامل';
  pick.type='file';pick.accept='.rah,.json';pick.setAttribute('aria-label','استعادة أرشيف المختبر');
  download.textContent='تنزيل الأرشيف';download.hidden=true;
  status.setAttribute('role','status');
  box.replaceChildren(exportButton,download,document.createElement('hr'),pick,status);
  function show(stage,msg) {
    box.dataset.stage=stage;status.textContent=msg;
    pick.disabled=exportButton.disabled=stage==='busy';
  }
  function reset() {
    if(download.hasAttribute('href')) URL.revokeObjectURL(download.href);
    download.removeAttribute('href');download.hidden=true;
    show('busy','يجري تدقيق جميع المقاطع…');
  }
  async function prepare() {
    reset();let j;
    try {
      j=source?await openSegments(source):await openJournal();
      const bundle=await j.exportParts(), file=container(bundle);
      download.href=URL.createObjectURL(file);download.download='rahal-synthetic.rah';download.hidden=false;
      show('ready',`عدد الأجزاء: ${bundle.parts.length} · المصدر: ${source??'المختبر الأول'}`);
      return file;
    } catch {show('rejected','لا يوجد أرشيف مؤكد. افحص السجل قبل المحاولة مجددًا.');}
    finally {j?.close();}
  }
  async function restore(file) {
    reset();let j;
    try {
      if(await file.slice(0,8).text()==='RAHAL03:') j=await restoreParts(await split(file));
      else {
        if(file.size>MAX_BYTES) throw Error('BACKUP_SIZE');
        j=await importBackup(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
      }
      source=j.space;show('verified',`تحققت الاستعادة إلى مساحة مستقلة: ${source}. التصدير الآن من هذه المساحة.`);
      return source;
    } catch {show('rejected','لم تتأكد الاستعادة. بقي المصدر السابق دون استبدال.');}
    finally {j?.close();pick.value='';}
  }
  pick.onchange=()=>restore(pick.files[0]);exportButton.onclick=prepare;
  return {prepare,restore};
}
if(location.pathname==='/tests/lab.html' && location.hostname==='127.0.0.1') mountTransfer(document.querySelector('#archive'));
