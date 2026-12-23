// Standalone development only. The demo never reads or writes browser storage.
const isDemo = new URLSearchParams(location.search).get('demo') === '1';
const previewStore = {
  getItem(key) {
    if (!isDemo) return localStorage.getItem(key);
    const en = {built:{}, read:{0:3,1:3}, exams:{0:13}, stage:1};
    const zh = {built:{}, read:{0:2}, stage:0};
    for (const [lang,count] of [[en,12],[zh,3]]) {
      for (const lesson of units.slice(0,count)) {
        for (const item of lesson.words) lang[item[1]] = 2;
        lang.built[lesson.i] = true;
      }
    }
    return JSON.stringify({lang:1,1:en,2:zh});
  },
  setItem(key,value) { if(!isDemo) localStorage.setItem(key,value); }
};
document.getElementById('preview').textContent = isDemo
  ? 'تجربة ببيانات وهمية · تعود لحالتها الأولى عند تحديث الصفحة'
  : 'نسخة تطوير محلية';
const demoLink = document.getElementById('demo-link');
demoLink.textContent = isDemo ? 'إنهاء التجربة' : 'جرّب نتائج افتراضية';
demoLink.href = isDemo ? './index.html' : './index.html?demo=1';
