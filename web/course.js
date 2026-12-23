const raw=`👋 التحيات
مرحبًا|Hello|你好|nǐ hǎo
صباح الخير|Good morning|早上好|zǎoshang hǎo
شكرًا|Thank you|谢谢|xièxie
عفوًا|You're welcome|不客气|bú kèqi
آسف|Sorry|对不起|duìbuqǐ
إلى اللقاء|Goodbye|再见|zàijiàn

🎒 مدرستي
كتاب|Book|书|shū
قلم رصاص|Pencil|铅笔|qiānbǐ
حقيبة مدرسية|Schoolbag|书包|shūbāo
معلّم|Teacher|老师|lǎoshī
طالب|Student|学生|xuésheng
مدرسة|School|学校|xuéxiào

🎨 الألوان
أحمر|Red|红色|hóngsè
أزرق|Blue|蓝色|lánsè
أصفر|Yellow|黄色|huángsè
أخضر|Green|绿色|lǜsè
أبيض|White|白色|báisè
أسود|Black|黑色|hēisè

🦁 الحيوانات
قط|Cat|猫|māo
كلب|Dog|狗|gǒu
أسد|Lion|狮子|shīzi
طائر|Bird|鸟|niǎo
سمكة|Fish|鱼|yú
باندا|Panda|熊猫|xióngmāo

🏡 عائلتي
أبي|Dad|爸爸|bàba
أمي|Mom|妈妈|māma
أخي الأكبر|Older brother|哥哥|gēge
أختي الكبرى|Older sister|姐姐|jiějie
أخي الأصغر|Younger brother|弟弟|dìdi
أختي الصغرى|Younger sister|妹妹|mèimei

🍎 الطعام
ماء|Water|水|shuǐ
تفاحة|Apple|苹果|píngguǒ
خبز|Bread|面包|miànbāo
حليب|Milk|牛奶|niúnǎi
أرز مطبوخ|Rice|米饭|mǐfàn
موز|Banana|香蕉|xiāngjiāo

🧮 الأعداد
واحد|One|一|yī
اثنان|Two|二|èr
ثلاثة|Three|三|sān
أربعة|Four|四|sì
خمسة|Five|五|wǔ
ستة|Six|六|liù
سبعة|Seven|七|qī
ثمانية|Eight|八|bā
تسعة|Nine|九|jiǔ
عشرة|Ten|十|shí

💬 أتحدّث
كيف حالك؟|How are you?|你好吗？|nǐ hǎo ma
أنا بخير|I'm fine.|我很好。|wǒ hěn hǎo
ما اسمك؟|What's your name?|你叫什么名字？|nǐ jiào shénme míngzi
أنا من اليمن|I'm from Yemen.|我来自也门。|wǒ láizì Yěmén
أحب القراءة|I love reading.|我喜欢看书。|wǒ xǐhuan kàn shū
أريد ماءً|I want water.|我想喝水。|wǒ xiǎng hē shuǐ

🌤 الطقس
الشمس|Sun|太阳|tàiyáng
مطر|Rain|雨|yǔ
ثلج|Snow|雪|xuě
رياح|Wind|风|fēng
حارّ|Hot|热|rè
بارد|Cold|冷|lěng

🚌 في الطريق
حافلة|Bus|公共汽车|gōnggòng qìchē
سيارة|Car|汽车|qìchē
درّاجة|Bicycle|自行车|zìxíngchē
قطار|Train|火车|huǒchē
طائرة|Airplane|飞机|fēijī
سفينة|Ship|船|chuán

⚽ هواياتي
ألعب كرة القدم|I play football.|我踢足球。|wǒ tī zúqiú
أرسم|I draw.|我画画。|wǒ huàhuà
أسبح|I swim.|我游泳。|wǒ yóuyǒng
أركض|I run.|我跑步。|wǒ pǎobù
أغنّي|I sing.|我唱歌。|wǒ chànggē
أقرأ كتابًا|I read a book.|我看书。|wǒ kàn shū

⏰ يومي
أستيقظ|I wake up.|我醒来。|wǒ xǐnglái
أنظّف أسناني|I brush my teeth.|我刷牙。|wǒ shuā yá
أتناول الفطور|I eat breakfast.|我吃早饭。|wǒ chī zǎofàn
أذهب للمدرسة|I go to school.|我去上学。|wǒ qù shàngxué
أعود إلى البيت|I go home.|我回家。|wǒ huí jiā
أنام|I sleep.|我睡觉。|wǒ shuìjiào`;
const scenes=`صباح الخير يا معلّمي!|Good morning, teacher!|老师 早上 好|lǎoshī zǎoshang hǎo
هذا كتابي.|This is my book.|这 是 我 的 书|zhè shì wǒ de shū
أنا أحب اللون الأزرق.|I like blue.|我 喜欢 蓝色|wǒ xǐhuan lánsè
لديّ قطّ.|I have a cat.|我 有 一只 猫|wǒ yǒu yì zhī māo
أحبّ أمّي.|I love my mom.|我 爱 妈妈|wǒ ài māma
أريد أن آكل تفاحة.|I want to eat an apple.|我 想 吃 一个 苹果|wǒ xiǎng chī yí ge píngguǒ
عندي ثلاثة كتب.|I have three books.|我 有 三 本 书|wǒ yǒu sān běn shū
أنا من اليمن.|I am from Yemen.|我 来自 也门|wǒ láizì Yěmén
الجوّ حارّ اليوم.|It is hot today.|今天 天气 很 热|jīntiān tiānqì hěn rè
أنا أركب الدرّاجة.|I ride a bike.|我 骑 自行车|wǒ qí zìxíngchē
أحب لعب كرة القدم.|I love playing football.|我 喜欢 踢 足球|wǒ xǐhuan tī zúqiú
أذهب إلى المدرسة صباحًا.|I go to school in the morning.|我 早上 去 上学|wǒ zǎoshang qù shàngxué`.split('\n').map(x=>x.split('|'));
const pictures='👋 🌅 🙏 🤝 🙇 👋 📖 ✏️ 🎒 🧑‍🏫 🧑‍🎓 🏫 🔴 🔵 🟡 🟢 ⚪ ⚫ 🐈 🐕 🦁 🐦 🐟 🐼 👨 👩 🧑 👩‍🦱 👦 👧 💧 🍎 🍞 🥛 🍚 🍌 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 💬 😊 🪪 🇾🇪 📚 🥤 ☀️ 🌧️ ❄️ 🌬️ 🥵 🥶 🚌 🚗 🚲 🚂 ✈️ 🚢 ⚽ 🎨 🏊 🏃 🎤 📖 🛏️ 🪥 🥣 🏫 🏠 😴'.split(' ');
const units=raw.trim().split('\n\n').map((u,i)=>{let [title,...rows]=u.split('\n');return {title:title.slice(title.indexOf(' ')+1),words:rows.map(a=>a.split('|')),i}}),words=units.flatMap(u=>u.words);
const letters='Apple Ball Cat Dog Egg Fish Goat Hat Ice Jam Kite Lion Moon Nest Orange Pen Queen Rabbit Sun Tree Umbrella Van Water Box Yellow Zebra'.split(' ');
const abc='تفاحة كرة قط كلب بيضة سمكة ماعز قبعة ثلج مربّى طائرة_ورقية أسد قمر عشّ برتقالة قلم ملكة أرنب شمس شجرة مظلة شاحنة_صغيرة ماء صندوق أصفر حمار_وحشي'.split(' ');
const tones=[['妈','mā','أم','ثابتة وعالية','─'],['麻','má','خَدَر (تنميل)','صاعدة كأنّك تسأل','↗'],['马','mǎ','حصان','تهبط ثم تصعد','↘↗'],['骂','mà','يوبّخ','هابطة بسرعة','↘'],['吗','ma','أداة للسؤال','خفيفة وقصيرة','·']];
