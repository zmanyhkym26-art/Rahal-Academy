const stages=[
['انطلاقتي','أحيّي وأسمّي الأشياء من حولي','🌤️'],
['عالمي الصغير','أعرّف بنفسي وأصف بيتي ومدرستي','🌿'],
['في المدينة','أسأل عن الطريق وأشتري وأطلب المساعدة','🧭'],
['أحكي وأخطّط','أحكي ما حدث وأرتّب خططي وأقارن','🏮'],
['صوتي ورأيي','أشرح رأيي وأحلّ مشكلة وأحكي قصة','🏆']];
const notes=`استخدم Good قبل وقت اليوم في التحية.|في التحية يمكنك أن تبدأ بمن تخاطبه، ثم تقول 早上好.
قبل الاسم نقول my للدلالة على الملكية.|ضع 的 بين صاحب الشيء والشيء المملوك.
بعد I like يمكن وضع اسم لون.|喜欢 تعني أحبّ أو يعجبني، ثم يأتي الشيء.
ضع a قبل اسم مفرد غير محدّد يبدأ بصوت ساكن.|مع الحيوان نعدّ باستخدام 只 بين العدد والاسم.
للتعبير عن المحبة نقول I love ثم الشخص.|يمكن حذف 的 مع الأقارب، مثل 我妈妈.
بعد want to يأتي الفعل في صورته الأساسية.|ضع 想 قبل الفعل للتعبير عن الرغبة.
بعد عدد أكبر من واحد نقول books بالجمع.|نستخدم 本 لعدّ الكتب ولا نغيّر شكل كلمة كتاب.
بعد I نستخدم am، ثم from لبيان البلد.|بعد 来自 نذكر البلد مباشرة.
نستخدم It is لوصف الطقس.|في الجملة الخبرية البسيطة تأتي 很 قبل صفة مثل 热.
نقول ride a bike عند الحديث عن ركوب الدرّاجة.|يأتي الفعل 骑 قبل وسيلة الركوب.
بعد love يمكن استخدام فعل ينتهي بـ ing.|بعد 喜欢 يمكن وضع فعل مثل 踢.
غالبًا نضع وقت النشاط في نهاية الجملة.|نضع الوقت مثل 早上 قبل الفعل.`.split('\n').map(s=>s.split('|'));
const talks=`كيف حالك اليوم؟|How are you today?|你今天好吗？|nǐ jīntiān hǎo ma
ماذا في حقيبتك؟|What's in your bag?|你的书包里有什么？|nǐ de shūbāo lǐ yǒu shénme
ما اللون الذي تحبّه؟|What color do you like?|你喜欢什么颜色？|nǐ xǐhuan shénme yánsè
هل عندك حيوان أليف؟|Do you have a pet?|你有宠物吗？|nǐ yǒu chǒngwù ma
من هذه؟|Who is she?|她是谁？|tā shì shéi
ماذا تريد أن تأكل؟|What do you want to eat?|你想吃什么？|nǐ xiǎng chī shénme
كم كتابًا عندك؟|How many books do you have?|你有几本书？|nǐ yǒu jǐ běn shū
من أين أنت؟|Where are you from?|你来自哪里？|nǐ láizì nǎlǐ
كيف الطقس اليوم؟|How's the weather today?|今天天气怎么样？|jīntiān tiānqì zěnmeyàng
كيف تذهب إلى المدرسة؟|How do you get to school?|你怎么去学校？|nǐ zěnme qù xuéxiào
ما هي هوايتك؟|What's your hobby?|你的爱好是什么？|nǐ de àihào shì shénme
متى تذهب إلى المدرسة؟|When do you go to school?|你什么时候去上学？|nǐ shénme shíhou qù shàngxué`.split('\n').map(s=>s.split('|'));
const replies=[['بخير، شكرًا!','Fine, thank you!','很好，谢谢！','hěn hǎo xièxie'],['فيها كتاب.','There is a book in it.','里面有一本书。','lǐmiàn yǒu yì běn shū'],,,['هذه أمّي.','She is my mom.','她是我妈妈。','tā shì wǒ māma']];
const extra=`🪪 من أنا؟
أنا|I|我|wǒ/أنت|You|你|nǐ/هو|He|他|tā/هي|She|她|tā/اسم|Name|名字|míngzi/صديق|Friend|朋友|péngyou
ما اسمك؟|What is your name?|你叫什么名字？|nǐ jiào shénme míngzi
اسمي علي.|My name is Ali.|我 叫 阿里|wǒ jiào Ālǐ
تقول My name is ثم اسمك.|الفعل 叫 متبوعًا باسمك يعرّف الآخرين بك.

🎂 عمري
أحد عشر|Eleven|十一|shíyī/اثنا عشر|Twelve|十二|shí'èr/ثلاثة عشر|Thirteen|十三|shísān/عشرون|Twenty|二十|èrshí/سنة|Year|年|nián/عيد ميلاد|Birthday|生日|shēngrì
كم عمرك؟|How old are you?|你多大了？|nǐ duō dà le
عمري أحد عشر عامًا.|I am eleven years old.|我 十一 岁 了|wǒ shíyī suì le
نقول I am ثم العدد ثم years old.|في العمر نضع 岁 بعد العدد، دون 是.

👨‍👩‍👧 أقاربي
جدّي لأبي|Grandpa on my dad's side|爷爷|yéye/جدّتي لأبي|Grandma on my dad's side|奶奶|nǎinai/عمّي الأصغر من أبي|Dad's younger brother|叔叔|shūshu/خالتي|My mother's sister|姨妈|yímā/طفل|Child|孩子|háizi/عائلة|Family|家庭|jiātíng
مَن هذا؟|Who is this?|这是谁？|zhè shì shéi
هذا جدّي.|This is my grandfather.|这 是 我 爷爷|zhè shì wǒ yéye
استخدم This is لتقديم شخص قريب منك.|حدّد صلة القرابة، فوالد الأب يُسمّى 爷爷.

🏠 غرف البيت
بيت|Home|家|jiā/غرفة|Room|房间|fángjiān/مطبخ|Kitchen|厨房|chúfáng/غرفة نوم|Bedroom|卧室|wòshì/حمّام|Bathroom|卫生间|wèishēngjiān/غرفة جلوس|Living room|客厅|kètīng
أين أمّي؟|Where is Mom?|妈妈在哪儿？|māma zài nǎr
إنها في المطبخ.|She is in the kitchen.|她 在 厨房|tā zài chúfáng
تسبق in المكان الذي يوجد فيه الشخص.|ضع 在 قبل المكان دون إضافة 是.

🛏 أشيائي
سرير|Bed|床|chuáng/طاولة|Table|桌子|zhuōzi/كرسي|Chair|椅子|yǐzi/باب|Door|门|mén/نافذة|Window|窗户|chuānghu/مصباح|Lamp|灯|dēng
ماذا يوجد في غرفتك؟|What is in your room?|你的房间里有什么？|nǐ de fángjiān lǐ yǒu shénme
يوجد سرير في غرفتي.|There is a bed in my room.|我 的 房间 里 有 一张 床|wǒ de fángjiān lǐ yǒu yì zhāng chuáng
نبدأ بـ There is لذكر شيء واحد موجود.|ابدأ بالمكان ثم 有 ثم الشيء الموجود.

📍 أين هو؟
فوق|On top of|上面|shàngmiàn/تحت|Under|下面|xiàmiàn/داخل|Inside|里面|lǐmiàn/خارج|Outside|外面|wàimiàn/بجانب|Beside|旁边|pángbiān/خلف|Behind|后面|hòumiàn
أين القط؟|Where is the cat?|猫在哪里？|māo zài nǎlǐ
القط تحت الكرسي.|The cat is under the chair.|猫 在 椅子 下面|māo zài yǐzi xiàmiàn
ضع under قبل الشيء الذي يعلو القط.|نقول اسم الشيء أولًا ثم 下面.

📒 في الصف
دفتر|Notebook|本子|běnzi/مسطرة|Ruler|尺子|chǐzi/ممحاة|Eraser|橡皮|xiàngpí/سبّورة|Blackboard|黑板|hēibǎn/قلم حبر جاف|Ballpoint pen|圆珠笔|yuánzhūbǐ/زميل صف|Classmate|同学|tóngxué
ماذا تحتاج؟|What do you need?|你需要什么？|nǐ xūyào shénme
أحتاج إلى ممحاة.|I need an eraser.|我 需要 一块 橡皮|wǒ xūyào yí kuài xiàngpí
قل an قبل اسم يبدأ بصوت متحرّك مثل eraser.|需要 يتبعه الشيء المطلوب، و块 تعدّ قطع الممحاة.

🧑‍🏫 أفهم المعلّم
افتح|Open|打开|dǎkāi/أغلق|Close|关上|guānshàng/استمع|Listen|听|tīng/اكتب|Write|写|xiě/اقرأ|Read|读|dú/أجِب|Answer|回答|huídá
هل يمكنك قراءة هذا؟|Can you read this?|你能读这个吗？|nǐ néng dú zhège ma
نعم، أستطيع قراءته.|Yes, I can read it.|我 能 读 这个|wǒ néng dú zhège
بعد can نستخدم الفعل مباشرة دون to.|能 قبل الفعل تعني أن الشخص قادر عليه.

👕 ملابسي
قميص|Shirt|衬衫|chènshān/حذاء|Shoe|鞋|xié/قبّعة|Hat|帽子|màozi/سروال|Pants|裤子|kùzi/جوارب|Socks|袜子|wàzi/معطف|Coat|外套|wàitào
ما لون قميصك؟|What color is your shirt?|你的衬衫是什么颜色的？|nǐ de chènshān shì shénme yánsè de
أرتدي قميصًا أبيض.|I am wearing a white shirt.|我 穿着 一件 白 衬衫|wǒ chuānzhe yí jiàn bái chènshān
الصفة white تسبق الاسم shirt.|穿着 يصف ما ترتديه الآن. نعدّ القمصان بـ 件.

🙂 مشاعري
سعيد|Happy|开心|kāixīn/حزين|Sad|难过|nánguò/متعب|Tired|累|lèi/جائع|Hungry|饿|è/عطشان|Thirsty|渴|kě/خائف|Scared|害怕|hàipà
كيف تشعر؟|How do you feel?|你感觉怎么样？|nǐ gǎnjué zěnmeyàng
أنا متعب جدًّا.|I am very tired.|我 很 累|wǒ hěn lèi
نضع very قبل الصفة لزيادة قوّتها.|很 تربط الشخص بالصفة، وقد تعني جدًّا.

🖐 جسمي
رأس|Head|头|tóu/يد|Hand|手|shǒu/عين|Eye|眼睛|yǎnjing/أذن|Ear|耳朵|ěrduo/أنف|Nose|鼻子|bízi/فم|Mouth|嘴|zuǐ
كم عينًا لديك؟|How many eyes do you have?|你有几只眼睛？|nǐ yǒu jǐ zhī yǎnjing
لديّ عينان.|I have two eyes.|我 有 两只 眼睛|wǒ yǒu liǎng zhī yǎnjing
أضف s إلى eye عند الجمع.|قبل أداة العدّ نقول 两 بدلًا من 二 للعدد اثنين.

🐇 أصف الأشياء
كبير|Big|大|dà/صغير|Small|小|xiǎo/طويل القامة|Tall|高|gāo/قصير القامة|Short in height|矮|ǎi/سريع|Fast|快|kuài/بطيء|Slow|慢|màn
كيف يبدو كلبك؟|What does your dog look like?|你的狗长什么样？|nǐ de gǒu zhǎng shénme yàng
كلبي صغير جدًّا.|My dog is very small.|我 的 狗 很 小|wǒ de gǒu hěn xiǎo
نستخدم is مع اسم مفرد مثل dog قبل الصفة.|في وصف شيء نقول الاسم ثم 很 ثم الصفة.

🏙 في الحيّ
مدينة|City|城市|chéngshì/شارع|Street|街道|jiēdào/حديقة عامة|Park|公园|gōngyuán/مكتبة عامة|Library|图书馆|túshūguǎn/متجر|Shop|商店|shāngdiàn/مسجد|Mosque|清真寺|qīngzhēnsì
إلى أين تذهب؟|Where are you going?|你去哪儿？|nǐ qù nǎr
أنا ذاهب إلى المكتبة.|I am going to the library.|我 去 图书馆|wǒ qù túshūguǎn
بعد going to نذكر الوجهة.|ضع اسم المكان مباشرة بعد 去.

↪ الاتجاهات
يسار|Left|左边|zuǒbian/يمين|Right|右边|yòubian/مباشرة للأمام|Straight ahead|一直往前|yìzhí wǎng qián/انعطف|Turn|拐|guǎi/تقاطع|Intersection|路口|lùkǒu/الطريق|Road|路|lù
كيف أصل إلى الحديقة؟|How do I get to the park?|去公园怎么走？|qù gōngyuán zěnme zǒu
انعطف يسارًا عند التقاطع.|Turn left at the intersection.|在 路口 往 左 拐|zài lùkǒu wǎng zuǒ guǎi
ابدأ بالفعل Turn لإعطاء تعليمات.|ضع المكان أولًا ثم الاتجاه ثم الفعل 拐.

🚏 رحلتي بالحافلة
محطّة حافلات|Bus stop|公交车站|gōngjiāo chēzhàn/تذكرة|Ticket|票|piào/سائق|Driver|司机|sījī/راكب|Passenger|乘客|chéngkè/اصعد للمركبة|Get on|上车|shàng chē/انزل من المركبة|Get off|下车|xià chē
أين ننزل؟|Where do we get off?|我们在哪儿下车？|wǒmen zài nǎr xià chē
ننزل في المحطة التالية.|We get off at the next stop.|我们 在 下一站 下车|wǒmen zài xià yí zhàn xià chē
استعمل get off للنزول من الحافلة.|تسبق 在 المكان الذي يحدث فيه الفعل.

🥕 في السوق
سوق|Market|市场|shìchǎng/خضار|Vegetables|蔬菜|shūcài/طماطم|Tomato|西红柿|xīhóngshì/بطاطس|Potato|土豆|tǔdòu/جزر|Carrot|胡萝卜|húluóbo/بصل|Onion|洋葱|yángcōng
ماذا تريد أن تشتري؟|What do you want to buy?|你想买什么？|nǐ xiǎng mǎi shénme
أريد شراء بعض الخضار.|I want to buy some vegetables.|我 想 买 一些 蔬菜|wǒ xiǎng mǎi yìxiē shūcài
كلمة some لكمية غير محددة.|ضع 一些 قبل ما تريد منه بعضًا.

🍊 الفاكهة
برتقالة|Orange|橙子|chéngzi/عنب|Grapes|葡萄|pútao/بطيخ|Watermelon|西瓜|xīguā/مانجو|Mango|芒果|mángguǒ/ليمون|Lemon|柠檬|níngméng/فراولة|Strawberry|草莓|cǎoméi
أي فاكهة تحب أكثر؟|Which fruit do you like best?|你最喜欢什么水果？|nǐ zuì xǐhuan shénme shuǐguǒ
أحب المانجو أكثر شيء.|I like mangoes best.|我 最 喜欢 芒果|wǒ zuì xǐhuan mángguǒ
نضع best في نهاية هذه الجملة.|نضع 最 قبل 喜欢 للتفضيل.

💰 كم الثمن؟
نقود|Money|钱|qián/يوان|Yuan|元|yuán/رخيص|Cheap|便宜|piányi/غالي الثمن|Expensive|贵|guì/يشتري|Buy|买|mǎi/يبيع|Sell|卖|mài
كم ثمن هذا الكتاب؟|How much is this book?|这本书多少钱？|zhè běn shū duōshao qián
ثمنه عشرة يوانات.|It costs ten yuan.|这 本 书 十 元|zhè běn shū shí yuán
نستخدم How much للسؤال عن السعر.|للسؤال عن الثمن اختم بـ 多少钱.

🍜 في المطعم
مطعم|Restaurant|餐厅|cāntīng/قائمة طعام|Menu|菜单|càidān/حساء|Soup|汤|tāng/معكرونة صينية|Noodles|面条|miàntiáo/لحم دجاج|Chicken meat|鸡肉|jīròu/لحم بقر|Beef|牛肉|niúròu
ماذا تود أن تأكل؟|What would you like to eat?|您想吃点儿什么？|nín xiǎng chī diǎnr shénme
أودّ وعاءً من المعكرونة الصينية.|I would like a bowl of noodles.|我 想 要 一碗 面条|wǒ xiǎng yào yì wǎn miàntiáo
استخدم I would like للطلب بأدب.|碗 تعني وعاءً وتُستخدم لعدّ الأطباق.

🥤 أطلب مشروبًا
شاي|Tea|茶|chá/عصير|Juice|果汁|guǒzhī/كوب|Cup|杯子|bēizi/زجاجة|Bottle|瓶子|píngzi/سكّر|Sugar|糖|táng/ثلج للمشروب|Ice|冰|bīng
أتريد الشاي أم العصير؟|Would you like tea or juice?|你要茶还是果汁？|nǐ yào chá háishi guǒzhī
أريد كوب شاي دون سكّر.|I want a cup of tea without sugar.|我 要 一杯 茶 不 加 糖|wǒ yào yì bēi chá bù jiā táng
استعمل without قبل الشيء الذي لا تريده.|还是 تربط بين خيارين في السؤال، و不加 تعني لا تضف.

📦 كيف أساعدك؟
يساعد|Help|帮助|bāngzhù/يحمل باليد|Carry by hand|提|tí/صندوق|Box|箱子|xiāngzi/ثقيل|Heavy|重|zhòng/خفيف الوزن|Light in weight|轻|qīng/من فضلك|Please|请|qǐng
هل تساعدني في حمل هذا الصندوق؟|Can you help me carry this box?|你能帮我提这个箱子吗？|nǐ néng bāng wǒ tí zhège xiāngzi ma
بالطبع أستطيع مساعدتك.|Of course I can help you.|当然 我 可以 帮 你|dāngrán wǒ kěyǐ bāng nǐ
بعد help نذكر الشخص الذي نساعده.|يأتي الشخص بعد 帮 ثم الفعل المطلوب.

🏥 عند الطبيب
طبيب|Doctor|医生|yīshēng/مستشفى|Hospital|医院|yīyuàn/حمّى|Fever|发烧|fāshāo/سعال|Cough|咳嗽|késou/صداع|Headache|头疼|tóuténg/يستريح|Rest|休息|xiūxi
ما بك؟|What's wrong?|你怎么了？|nǐ zěnme le
لديّ صداع.|I have a headache.|我 头 疼|wǒ tóu téng
نقول have a headache للإخبار بوجود صداع.|ضع العضو قبل 疼 لوصف الألم.

🔎 أبحث عن حقيبتي
يبحث عن|Look for|找|zhǎo/يعثر على|Find|找到|zhǎodào/يفقد|Lose|丢失|diūshī/مفتاح|Key|钥匙|yàoshi/هاتف محمول|Mobile phone|手机|shǒujī/محفظة|Wallet|钱包|qiánbāo
عمّ تبحث؟|What are you looking for?|你在找什么？|nǐ zài zhǎo shénme
أبحث عن مفتاحي.|I am looking for my key.|我 在 找 我 的 钥匙|wǒ zài zhǎo wǒ de yàoshi
نستخدم am مع looking لوصف عمل يجري الآن.|تأتي 在 قبل الفعل للتعبير عن الاستمرار.

🌳 نزهة في الحديقة
شجرة|Tree|树|shù/زهرة|Flower|花|huā/عشب|Grass|草|cǎo/بحيرة|Lake|湖|hú/جسر|Bridge|桥|qiáo/مقعد طويل|Bench|长椅|chángyǐ
ماذا ترى قرب البحيرة؟|What can you see by the lake?|你在湖边看到了什么？|nǐ zài húbiān kàndào le shénme
أرى جسرًا طويلًا.|I can see a long bridge.|我 能 看见 一座 长桥|wǒ néng kànjiàn yí zuò cháng qiáo
نضع long قبل الشيء الطويل.|نستخدم 座 لعدّ أشياء مثل الجسور والجبال.

📅 متى؟
أمس|Yesterday|昨天|zuótiān/اليوم|Today|今天|jīntiān/غدًا|Tomorrow|明天|míngtiān/الآن|Now|现在|xiànzài/صباح|Morning|早上|zǎoshang/مساء|Evening|晚上|wǎnshang
متى عدت إلى البيت؟|When did you get home?|你什么时候回家的？|nǐ shénme shíhou huí jiā de
عدت إلى البيت أمس.|I got home yesterday.|我 昨天 回 家 了|wǒ zuótiān huí jiā le
الماضي من get هو got، وبعد did نعيده إلى get.|ضع 昨天 قبل الفعل للإشارة إلى أمس.

⌚ الساعة
ساعة زمنية|Hour|小时|xiǎoshí/دقيقة|Minute|分钟|fēnzhōng/نصف|Half|半|bàn/الظهر|Noon|中午|zhōngwǔ/مبكّر|Early|早|zǎo/متأخّر|Late|晚|wǎn
كم الساعة الآن؟|What time is it now?|现在几点？|xiànzài jǐ diǎn
الساعة السابعة والنصف.|It is half past seven.|现在 七 点 半|xiànzài qī diǎn bàn
بعد half past اذكر الساعة التي مضى نصفها.|ضع 点 بعد الساعة ثم 半 للنصف.

🗓 أسبوعي
الاثنين|Monday|星期一|xīngqīyī/الثلاثاء|Tuesday|星期二|xīngqī'èr/الأربعاء|Wednesday|星期三|xīngqīsān/الخميس|Thursday|星期四|xīngqīsì/الجمعة|Friday|星期五|xīngqīwǔ/السبت|Saturday|星期六|xīngqīliù/الأحد|Sunday|星期天|xīngqītiān
في أي يوم نلتقي؟|What day shall we meet?|我们星期几见面？|wǒmen xīngqījǐ jiànmiàn
لنلتقِ يوم الجمعة.|Let's meet on Friday.|我们 星期五 见面 吧|wǒmen xīngqīwǔ jiànmiàn ba
نستخدم on قبل أيام الأسبوع.|نختم بـ 吧 للاقتراح بلطف.

🧹 عاداتي
دائمًا|Always|总是|zǒngshì/غالبًا|Often|经常|jīngcháng/أحيانًا|Sometimes|有时候|yǒushíhou/أبدًا مع النفي|Never|从不|cóngbù/كل يوم|Every day|每天|měitiān/كل أسبوع|Every week|每周|měi zhōu
كم مرة تقرأ؟|How often do you read?|你多久读一次书？|nǐ duōjiǔ dú yí cì shū
أقرأ كل مساء.|I read every evening.|我 每天 晚上 都 看书|wǒ měitiān wǎnshang dōu kàn shū
نقول every evening دون حرف جر قبلها.|كل مساء تُقال 每天晚上، ويمكن تأكيد التكرار بـ 都.

📖 ماذا حدث؟
ذهبتُ|I went|我去了|wǒ qù le/رأيتُ|I saw|我看见了|wǒ kànjiàn le/أكلتُ|I ate|我吃了|wǒ chī le/اشتريتُ|I bought|我买了|wǒ mǎi le/لعبتُ|I played|我玩了|wǒ wán le/كتبتُ|I wrote|我写了|wǒ xiě le
ماذا فعلت أمس؟|What did you do yesterday?|你昨天做了什么？|nǐ zuótiān zuò le shénme
ذهبت إلى الحديقة أمس.|I went to the park yesterday.|我 昨天 去 了 公园|wǒ zuótiān qù le gōngyuán
الماضي من go هو went، احفظهما معًا.|في هذه الجملة تشير 了 إلى اكتمال الذهاب.

🧳 خطة الغد
يخطّط|Plan|计划|jìhuà/يسافر|Travel|旅行|lǚxíng/يزور شخصًا|Visit someone|看望|kànwàng/ينتظر|Wait|等|děng/ينطلق|Set out|出发|chūfā/يصل|Arrive|到达|dàodá
ماذا ستفعل غدًا؟|What will you do tomorrow?|你明天打算做什么？|nǐ míngtiān dǎsuàn zuò shénme
سأزور جدتي غدًا.|I will visit my grandmother tomorrow.|我 明天 打算 看望 奶奶|wǒ míngtiān dǎsuàn kànwàng nǎinai
بعد will يأتي الفعل دون تغيير.|打算 قبل الفعل تعبّر عن خطتك.

⚖ أقارن
أكبر حجمًا|Bigger|更大|gèng dà/أصغر حجمًا|Smaller|更小|gèng xiǎo/أسرع|Faster|更快|gèng kuài/أبطأ|Slower|更慢|gèng màn/أطول قامة|Taller|更高|gèng gāo/أقصر قامة|Shorter in height|更矮|gèng ǎi
أيهما أسرع، القطار أم الدراجة؟|Which is faster, a train or a bike?|火车和自行车哪个更快？|huǒchē hé zìxíngchē nǎge gèng kuài
القطار أسرع من الدراجة.|A train is faster than a bike.|火车 比 自行车 快|huǒchē bǐ zìxíngchē kuài
ضع than بعد صفة المقارنة.|ضع 比 بين الشيئين ثم الصفة في النهاية.

🎈 دعوة صديق
حفلة|Party|聚会|jùhuì/يدعو|Invite|邀请|yāoqǐng/ينضم|Join|参加|cānjiā/معًا|Together|一起|yìqǐ/مشغول|Busy|忙|máng/لديه وقت|Have time|有空|yǒu kòng
هل لديك وقت غدًا؟|Are you free tomorrow?|你明天有空吗？|nǐ míngtiān yǒu kòng ma
نعم، لنلعب معًا.|Yes, let's play together.|好 我们 一起 玩 吧|hǎo wǒmen yìqǐ wán ba
بعد Let's نضع الفعل مباشرة.|تسبق 一起 الفعل الذي سنفعله معًا.

🏔 مغامرة في الطبيعة
جبل|Mountain|山|shān/بحر|Sea|海|hǎi/نهر|River|河|hé/غابة|Forest|森林|sēnlín/جزيرة|Island|岛|dǎo/سماء|Sky|天空|tiānkōng
هل رأيت البحر من قبل؟|Have you ever seen the sea?|你看过海吗？|nǐ kàn guo hǎi ma
نعم، رأيت البحر مرتين.|Yes, I have seen the sea twice.|我 看 过 两次 海|wǒ kàn guo liǎng cì hǎi
نستخدم have seen لتجربة سابقة دون وقت محدد.|تأتي 过 بعد الفعل عند الحديث عن تجربة.

🍳 أرتب الخطوات
أولًا|First|首先|shǒuxiān/ثم|Then|然后|ránhòu/أخيرًا|Finally|最后|zuìhòu/يغسل|Wash|洗|xǐ/يقطّع|Cut|切|qiē/يخلط|Mix|搅拌|jiǎobàn
كيف تحضّر الفاكهة؟|How do you prepare the fruit?|你怎么准备水果？|nǐ zěnme zhǔnbèi shuǐguǒ
أغسلها أولًا ثم أقطّعها.|First I wash it, then I cut it.|我 先 洗 水果 然后 切 水果|wǒ xiān xǐ shuǐguǒ ránhòu qiē shuǐguǒ
اربط خطوتين باستعمال First ثم then.|先 قبل الخطوة الأولى و然后 قبل الثانية.

📱 عبر الهاتف
يتصل هاتفيًا|Make a phone call|打电话|dǎ diànhuà/رسالة قصيرة|Text message|短信|duǎnxìn/يرسل|Send|发|fā/يستلم|Receive|收到|shōudào/صورة فوتوغرافية|Photo|照片|zhàopiàn/رقم|Number|号码|hàomǎ
هل وصلتك صورتي؟|Did you get my photo?|你收到我的照片了吗？|nǐ shōudào wǒ de zhàopiàn le ma
لم تصلني بعد.|I have not received it yet.|我 还 没有 收到|wǒ hái méiyǒu shōudào
استخدم not مع yet بمعنى لم يحدث حتى الآن.|还没有 قبل الفعل تعني لم يحدث بعد.

🏅 مهاراتي
يستطيع بعد تعلّم|Know how to|会|huì/يتعلّم|Learn|学习|xuéxí/يتدرّب|Practice|练习|liànxí/يحاول|Try|尝试|chángshì/ينجح|Succeed|成功|chénggōng/يتذكّر|Remember|记得|jìde
هل تستطيع السباحة؟|Can you swim?|你会游泳吗？|nǐ huì yóuyǒng ma
لا أستطيع السباحة بعد.|I cannot swim yet.|我 还 不 会 游泳|wǒ hái bú huì yóuyǒng
نكتب cannot كلمة واحدة للنفي.|不会 تنفي امتلاك المهارة، و还 تضيف معنى بعد.

💡 أشرح السبب
لأنّ|Because|因为|yīnwèi/لذلك|So|所以|suǒyǐ/لماذا|Why|为什么|wèishénme/سبب|Reason|原因|yuányīn/مهم|Important|重要|zhòngyào/مفيد|Useful|有用|yǒuyòng
لماذا تتعلّم اللغات؟|Why do you learn languages?|你为什么学语言？|nǐ wèishénme xué yǔyán
أتعلّم اللغات لأنها مفيدة.|I learn languages because they are useful.|因为 语言 很 有用 所以 我 学 语言|yīnwèi yǔyán hěn yǒuyòng suǒyǐ wǒ xué yǔyán
بعد because اذكر السبب، ولا تضف so في الجملة نفسها.|ابدأ بالسبب بعد 因为 ثم النتيجة بعد 所以.

❤️ ما أفضّله
يفضّل|Prefer|更喜欢|gèng xǐhuan/يختار|Choose|选择|xuǎnzé/ممتع|Interesting|有趣|yǒuqù/مملّ|Boring|无聊|wúliáo/سهل|Easy|容易|róngyì/صعب|Difficult|难|nán
أتفضّل القراءة أم الرسم؟|Do you prefer reading or drawing?|你更喜欢看书还是画画？|nǐ gèng xǐhuan kàn shū háishi huàhuà
أفضّل القراءة لأنها ممتعة.|I prefer reading because it is interesting.|我 更喜欢 看书 因为 看书 很 有趣|wǒ gèng xǐhuan kàn shū yīnwèi kàn shū hěn yǒuqù
استعمل prefer قبل النشاط المفضّل بصيغة ing.|更喜欢 تعني أفضّل، ثم نذكر النشاط.

🗣 رأيي
أعتقد|I think|我觉得|wǒ juéde/أوافق|I agree|我同意|wǒ tóngyì/لا أوافق|I disagree|我不同意|wǒ bù tóngyì/فكرة|Idea|主意|zhǔyi/صحيح|Correct|对|duì/خطأ|Wrong|错|cuò
ما رأيك في هذه الفكرة؟|What do you think of this idea?|你觉得这个主意怎么样？|nǐ juéde zhège zhǔyi zěnmeyàng
أعتقد أنها فكرة جيدة.|I think it is a good idea.|我 觉得 这 是 一个 好主意|wǒ juéde zhè shì yí ge hǎo zhǔyi
ابدأ بـ I think ثم قل رأيك بجملة كاملة.|بعد 我觉得 أضف رأيك مباشرة.

🌦 إذا حدث هذا
إذا|If|如果|rúguǒ/ربما|Maybe|也许|yěxǔ/بالتأكيد|Definitely|一定|yídìng/يبقى|Stay|待|dāi/تمطر|It rains|下雨|xià yǔ/مظلّة|Umbrella|雨伞|yǔsǎn
ماذا ستفعل إذا أمطرت؟|What will you do if it rains?|如果下雨你会做什么？|rúguǒ xià yǔ nǐ huì zuò shénme
إذا أمطرت فسأبقى في البيت.|If it rains, I will stay at home.|如果 下雨 我 就 待在 家里|rúguǒ xià yǔ wǒ jiù dāi zài jiālǐ
نستعمل المضارع بعد If وwill مع النتيجة.|ضع الشرط بعد 如果 والنتيجة بعد 就.

🛠 حلّ مشكلة
مشكلة|Problem|问题|wèntí/حلّ|Solution|解决办法|jiějué bànfǎ/مكسور|Broken|坏了|huài le/يصلح|Repair|修理|xiūlǐ/يفحص|Check|检查|jiǎnchá/مرّة أخرى|Again|再一次|zài yí cì
لماذا تمشي اليوم؟|Why are you walking today?|你今天为什么走路？|nǐ jīntiān wèishénme zǒulù
دراجتي معطّلة لذلك أمشي.|My bike is broken, so I am walking.|我 的 自行车 坏了 所以 我 走路|wǒ de zìxíngchē huài le suǒyǐ wǒ zǒulù
اربط المشكلة بنتيجتها باستخدام so.|للتعبير عن تغيّر الحالة نقول 坏了.

🤝 أعمل مع فريق
فريق|Team|队伍|duìwu/مباراة|Match|比赛|bǐsài/يفوز|Win|赢|yíng/يخسر|Lose a game|输|shū/يتعاون|Work together|合作|hézuò/يشجّع|Encourage|鼓励|gǔlì
هل فزتم بالمباراة؟|Did you win the match?|你们赢了比赛吗？|nǐmen yíng le bǐsài ma
خسرنا لكننا تعلّمنا الكثير.|We lost, but we learned a lot.|我们 输 了 但是 学到 了 很多|wǒmen shū le dànshì xuédào le hěn duō
اربط فكرتين متعاكستين باستخدام but.|استخدم 但是 قبل الفكرة المختلفة.

🐢 البيئة
بيئة|Environment|环境|huánjìng/نظيف|Clean|干净|gānjìng/متّسخ|Dirty|脏|zāng/نفايات|Trash|垃圾|lājī/يحمي|Protect|保护|bǎohù/يوفّر الموارد|Conserve|节约|jiéyuē
كيف نحمي البيئة؟|How can we protect the environment?|我们怎么保护环境？|wǒmen zěnme bǎohù huánjìng
علينا أن نوفّر الماء.|We should save water.|我们 应该 节约 用水|wǒmen yīnggāi jiéyuē yòngshuǐ
بعد should اذكر الفعل بصورته الأساسية للنصيحة.|应该 تعني ينبغي، ثم يأتي الفعل.

💻 أبحث وأتعلّم
حاسوب|Computer|电脑|diànnǎo/إنترنت|Internet|互联网|hùliánwǎng/موقع إلكتروني|Website|网站|wǎngzhàn/درس|Lesson|课|kè/لغة|Language|语言|yǔyán/قاموس|Dictionary|词典|cídiǎn
كيف تتعلّم كلمات جديدة؟|How do you learn new words?|你是怎么学生词的？|nǐ shì zěnme xué shēngcí de
أستخدم قاموسًا لأتعلّم كلمات جديدة.|I use a dictionary to learn new words.|我 用 词典 学习 生词|wǒ yòng cídiǎn xuéxí shēngcí
نستخدم to مع الفعل لتوضيح الهدف.|بعد 用 اذكر الأداة ثم ما تفعله بها.

✉ رسالة قصيرة
رسالة ورقية|Letter|信|xìn/يكتب إلى|Write to|写信给|xiě xìn gěi/يشتاق إلى|Miss someone|想念|xiǎngniàn/قريبًا|Soon|很快|hěn kuài/يأمل|Hope|希望|xīwàng/أخبار|News|消息|xiāoxi
ماذا كتبت لصديقك؟|What did you write to your friend?|你给朋友写了什么？|nǐ gěi péngyou xiě le shénme
آمل أن أراك قريبًا.|I hope to see you soon.|我 希望 很快 见到 你|wǒ xīwàng hěn kuài jiàndào nǐ
عندما تتحدّث عن أملك في فعل شيء، قل I hope to ثم الفعل.|بعد 希望 تأتي الأمنية، و很快 تسبق الفعل.

📚 أحكي قصة
قصة|Story|故事|gùshi/فجأة|Suddenly|突然|tūrán/في البداية|At first|一开始|yì kāishǐ/بعد ذلك|After that|后来|hòulái/في النهاية|In the end|最终|zuìzhōng/يكتشف|Discover|发现|fāxiàn
ماذا حدث في النهاية؟|What happened in the end?|最后发生了什么？|zuìhòu fāshēng le shénme
في النهاية وجدنا القطّ.|In the end, we found the cat.|最终 我们 找到 了 猫|zuìzhōng wǒmen zhǎodào le māo
الماضي من find هو found.|تدلّ 到 في 找到 على نجاح البحث.

🌏 بلدي وثقافتي
اليمن|Yemen|也门|Yěmén/الصين|China|中国|Zhōngguó/عاصمة|Capital city|首都|shǒudū/تاريخ|History|历史|lìshǐ/ثقافة|Culture|文化|wénhuà/قديم|Ancient|古老|gǔlǎo
أين تقع صنعاء؟|Where is Sanaa?|萨那在哪里？|Sànà zài nǎlǐ
صنعاء مدينة قديمة في اليمن.|Sanaa is an ancient city in Yemen.|萨那 是 也门 的 一座 古老 的 城市|Sànà shì Yěmén de yí zuò gǔlǎo de chéngshì
نقول an قبل ancient لأنّها تبدأ بصوت متحرك.|نضع 的 بعد الصفة 古老 وقبل الاسم 城市.

🚀 حلمي
حُلم|Dream|梦想|mèngxiǎng/مستقبل|Future|未来|wèilái/مهندس|Engineer|工程师|gōngchéngshī/طيّار|Pilot|飞行员|fēixíngyuán/عالِم|Scientist|科学家|kēxuéjiā/يصبح|Become|成为|chéngwéi
ماذا تريد أن تصبح في المستقبل؟|What do you want to be in the future?|你将来想做什么？|nǐ jiānglái xiǎng zuò shénme
أريد أن أصبح مهندسًا لأبني الجسور.|I want to become an engineer to build bridges.|为了 建造 桥梁 我 想 成为 一名 工程师|wèile jiànzào qiáoliáng wǒ xiǎng chéngwéi yì míng gōngchéngshī
استخدم want to become ثم المهنة، وأضف هدفك بعد to.|تُستخدم 名 مع المهن، و为了 تشرح الهدف.`;
for(const s of extra.trim().split(/\n\s*\n/)){
 let [label,rows,question,sentence,tip]=s.split('\n'),i=units.length,emoji=label.split(' ')[0];
 let list=rows.split('/').map(a=>a.split('|'));
 units.push({title:label.slice(emoji.length+1),words:list,i,emoji});words.push(...list);pictures.push(...list.map(()=>emoji));talks.push(question.split('|'));scenes.push(sentence.split('|'));notes.push(tip.split('|'))
}
const stories=`حقيبة ليلى
هذه ليلى. حقيبتها زرقاء.|This is Layla. Her schoolbag is blue.|这是蕾拉。她的书包是蓝色的。|zhè shì Lěilā. tā de shūbāo shì lánsè de
في الحقيبة كتابان وتفاحة.|There are two books and an apple in the bag.|书包里有两本书和一个苹果。|shūbāo lǐ yǒu liǎng běn shū hé yí ge píngguǒ
التفاحة لأخيها الصغير.|The apple is for her little brother.|苹果是给她弟弟的。|píngguǒ shì gěi tā dìdi de
?ما لون الحقيبة؟|أزرق|أحمر|أصفر
?كم كتابًا فيها؟|اثنان|واحد|ثلاثة
?لمن التفاحة؟|لأخيها الصغير|للمعلّم|لأختها
صف حقيبتك واذكر شيئين فيها.

يوم مشمس
اليوم مشمس. أذهب إلى الحديقة مع أبي.|It is sunny today. I go to the park with Dad.|今天是晴天。我和爸爸去公园。|jīntiān shì qíngtiān. wǒ hé bàba qù gōngyuán
أبي يركب دراجته وأنا أركض.|Dad rides his bike and I run.|爸爸骑自行车，我跑步。|bàba qí zìxíngchē, wǒ pǎobù
نشرب الماء ثم نعود إلى البيت.|We drink water and then go home.|我们喝水，然后回家。|wǒmen hē shuǐ, ránhòu huí jiā
?من ذهب معي؟|أبي|أمي|أختي
?ماذا أفعل في الحديقة؟|أركض|أسبح|أرسم
?ماذا نفعل قبل العودة؟|نشرب الماء|نأكل الخبز|نقرأ
قل كيف هو الطقس اليوم واذكر نشاطًا تحبّه.

زيـارة صديق
اسمي سامي وعمري أحد عشر عامًا.|My name is Sami. I am eleven years old.|我叫萨米，今年十一岁。|wǒ jiào Sàmǐ, jīnnián shíyī suì
هذا صديقي علي. منزله بجانب مدرستنا.|This is my friend Ali. His home is beside our school.|这是我的朋友阿里。他家在我们学校旁边。|zhè shì wǒ de péngyou Ālǐ. tā jiā zài wǒmen xuéxiào pángbiān
نقرأ الكتب في غرفته. قطّه ينام تحت الطاولة.|We read books in his room. His cat sleeps under the table.|我们在他的房间里看书。他的猫在桌子下面睡觉。|wǒmen zài tā de fángjiān lǐ kàn shū. tā de māo zài zhuōzi xiàmiàn shuìjiào
?كم عمر سامي؟|١١|١٠|١٢
?أين بيت علي؟|بجانب المدرسة|خلف السوق|بجانب البحر
?من تحت الطاولة؟|القط|سامي|علي
عرّف بنفسك واذكر عمرك وصف مكان شيء في غرفتك.

المسطرة المفقودة
أحتاج إلى مسطرة طويلة لأرسم بيتًا.|I need a long ruler to draw a house.|我需要一把长尺子来画房子。|wǒ xūyào yì bǎ cháng chǐzi lái huà fángzi
أفتح حقيبتي، لكنني لا أجد إلا دفترًا وقلمًا.|I open my bag, but I only find a notebook and a pencil.|我打开书包，但只找到一个本子和一支铅笔。|wǒ dǎkāi shūbāo, dàn zhǐ zhǎodào yí ge běnzi hé yì zhī qiānbǐ
يشير زميلي إلى النافذة. مسطرتي هناك!|My classmate points to the window. My ruler is there!|同学指着窗户。我的尺子在那里！|tóngxué zhǐzhe chuānghu. wǒ de chǐzi zài nàlǐ
?ماذا أريد أن أرسم؟|بيتًا|شجرة|قطًا
?ما الذي لم يكن في الحقيبة؟|المسطرة|الدفتر|قلم الرصاص
?من ساعدني؟|زميلي|جدّي|المعلّم
صف ثلاثة أشياء تستخدمها في الصف وأين تضعها.

رحلة إلى السوق
يوم الجمعة ذهبت إلى السوق بالحافلة مع أمّي.|On Friday I took the bus to the market with Mom.|星期五，我和妈妈坐公交车去了市场。|xīngqīwǔ, wǒ hé māma zuò gōngjiāochē qù le shìchǎng
أردت المانجو لكن ثمنها كان غاليًا.|I wanted mangoes, but they were expensive.|我想买芒果，但是芒果太贵了。|wǒ xiǎng mǎi mángguǒ, dànshì mángguǒ tài guì le
اشترينا البرتقال بدلًا منها. ساعدت أمّي في حمل الكيس.|We bought oranges instead. I helped Mom carry the bag.|我们买了橙子。我帮妈妈提袋子。|wǒmen mǎi le chéngzi. wǒ bāng māma tí dàizi
?كيف ذهبنا؟|بالحافلة|سيرًا|بالقطار
?لماذا تركنا المانجو؟|ثمنها غالٍ|لم نجدها|كانت صغيرة
?ماذا اشترينا؟|البرتقال|المانجو|التفاح
مثّل دور زبون يسأل عن السعر ثم يطلب فاكهة ويشكر البائع.

أين المكتبة؟
سألت السائق عن الطريق إلى المكتبة.|I asked the driver how to get to the library.|我问司机怎么去图书馆。|wǒ wèn sījī zěnme qù túshūguǎn
قال لي أن أنزل في المحطة التالية ثم أنعطف يمينًا.|He told me to get off at the next stop and turn right.|他让我在下一站下车，然后往右拐。|tā ràng wǒ zài xià yí zhàn xià chē, ránhòu wǎng yòu guǎi
وجدت المكتبة بين مطعم وحديقة. استعرت كتابًا عن الحيوانات.|I found the library between a restaurant and a park. I borrowed a book about animals.|我在餐厅和公园之间找到了图书馆。我借了一本关于动物的书。|wǒ zài cāntīng hé gōngyuán zhījiān zhǎodào le túshūguǎn. wǒ jiè le yì běn guānyú dòngwù de shū
?من أعطاني التعليمات؟|السائق|صديقي|بائع
?إلى أين انعطفت؟|يمينًا|يسارًا|عدت للخلف
?ما موضوع الكتاب؟|الحيوانات|الطبخ|المدن
اشرح لصديق طريقًا خياليًا إلى مكتبة باستخدام ثلاث خطوات.

موعد تغيّر
أمس اتفقنا على لعب الكرة في السابعة والنصف صباحًا.|Yesterday we agreed to play football at seven thirty in the morning.|昨天我们说好早上七点半踢足球。|zuótiān wǒmen shuōhǎo zǎoshang qī diǎn bàn tī zúqiú
لكن المطر كان غزيرًا هذا الصباح، فأرسل لي صديقي رسالة.|But it rained heavily this morning, so my friend sent me a message.|可是今天早上下了大雨，所以朋友给我发了短信。|kěshì jīntiān zǎoshang xià le dà yǔ, suǒyǐ péngyou gěi wǒ fā le duǎnxìn
اقترح أن نلتقي بعد الظهر. إذا لم يتوقف المطر فسنلعب الشطرنج في بيته.|He suggested meeting in the afternoon. If the rain doesn't stop, we'll play chess at his house.|他建议下午见面。如果雨不停，我们就在他家下棋。|tā jiànyì xiàwǔ jiànmiàn. rúguǒ yǔ bù tíng, wǒmen jiù zài tā jiā xià qí
?متى كان الموعد الأول؟|٧ ونصف صباحًا|٧ مساءً|ظهرًا
?لماذا تغيّر الموعد؟|المطر|المرض|الدراسة
?ما الخطة البديلة إن استمر المطر؟|اللعب في البيت|السباحة|كرة القدم
احكِ عمّا فعلته أمس ثم اذكر خطتك غدًا وخطة بديلة.

رحلة إلى الجبل
زرت البحر مرّتين، لكنني لم أصعد جبلًا من قبل.|I have visited the sea twice, but I have never climbed a mountain.|我去过两次海边，但从来没爬过山。|wǒ qù guo liǎng cì hǎibiān, dàn cónglái méi pá guo shān
السبت الماضي انطلقنا مبكّرين. كان الطريق أطول ممّا توقّعت.|Last Saturday we set out early. The road was longer than I expected.|上星期六我们很早就出发了。路比我想的长。|shàng xīngqīliù wǒmen hěn zǎo jiù chūfā le. lù bǐ wǒ xiǎng de cháng
توقّفنا لنستريح ثم وصلنا إلى القمّة. صوّرت النهر وأرسلت الصورة لجدّي.|We stopped to rest and then reached the top. I took a photo of the river and sent it to Grandpa.|我们休息了一会儿，然后到了山顶。我拍了一张河的照片，发给了爷爷。|wǒmen xiūxi le yíhuìr, ránhòu dào le shāndǐng. wǒ pāi le yì zhāng hé de zhàopiàn, fā gěi le yéye
?أيّ تجربة كانت جديدة؟|صعود الجبل|زيارة البحر|التصوير
?كيف كان الطريق مقارنةً بتوقعي؟|أطول|أقصر|كما توقعت
?مَن تلقّى الصورة؟|جدّي|أبي|صديقي
قارن بين الجبل والبحر ثم احكِ رحلة في أربع جمل مرتّبة.

فكرة لفريقنا
بعد المباراة رأينا زجاجات فارغة كثيرة في الملعب.|After the match we saw many empty bottles on the field.|比赛结束后，我们看到球场上有很多空瓶子。|bǐsài jiéshù hòu, wǒmen kàndào qiúchǎng shang yǒu hěn duō kōng píngzi
قال بعض الأصدقاء إن التنظيف صعب لأن الملعب كبير.|Some friends said cleaning was difficult because the field was big.|有些朋友说，球场很大，打扫起来很难。|yǒuxiē péngyou shuō, qiúchǎng hěn dà, dǎsǎo qǐlái hěn nán
اقترحت أن تعمل كل مجموعة في جزء صغير. وافق الجميع وأنهينا العمل في عشر دقائق.|I suggested that each group clean a small area. Everyone agreed, and we finished in ten minutes.|我建议每组打扫一小块地方。大家都同意了，我们十分钟就做完了。|wǒ jiànyì měi zǔ dǎsǎo yì xiǎo kuài dìfang. dàjiā dōu tóngyì le, wǒmen shí fēnzhōng jiù zuòwán le
في المرّة القادمة سنحضر زجاجاتنا الخاصة ونأخذها معنا بعد اللعب.|Next time we'll bring our own bottles and take them home after the game.|下次我们会自己带水瓶，踢完球再把水瓶带回家。|xià cì wǒmen huì zìjǐ dài shuǐpíng, tī wán qiú zài bǎ shuǐpíng dài huí jiā
?ما سبب اعتراض بعض الأصدقاء؟|مساحة الملعب|قلّة الزجاجات|بداية المباراة
?كيف حلّ الفريق المشكلة؟|قسّم العمل|أجّل العمل|ترك المكان
?أيّ فكرة تمنع تكرار المشكلة؟|إعادة الزجاجات للبيت|اللعب بسرعة|تغيير الموعد
اعرض مشكلة في المدرسة واقترح حلّين. اختر أحدهما واشرح السبب.

رسالة من صنعاء
صديقي العزيز، سألتني في رسالتك لماذا أريد أن أصبح مهندسًا.|Dear friend, in your letter you asked why I want to become an engineer.|亲爱的朋友，你在信里问我为什么想成为工程师。|qīn'ài de péngyou, nǐ zài xìn lǐ wèn wǒ wèishénme xiǎng chéngwéi gōngchéngshī
أحب بيوت صنعاء القديمة. كلّما مشيت مع جدّي حكى لي قصّة عن أحدها.|I love the old houses of Sanaa. Every time I walk with Grandpa, he tells me a story about one of them.|我喜欢萨那的老房子。每次和爷爷散步，他都会给我讲一座老房子的故事。|wǒ xǐhuan Sànà de lǎo fángzi. měi cì hé yéye sànbù, tā dōu huì gěi wǒ jiǎng yí zuò lǎo fángzi de gùshi
أريد أن أتعلّم كيف أحمي هذه البيوت وأبني مدارس جديدة أيضًا.|I want to learn how to protect these houses and build new schools too.|我想学习怎样保护这些房子，也想建新的学校。|wǒ xiǎng xuéxí zěnyàng bǎohù zhèxiē fángzi, yě xiǎng jiàn xīn de xuéxiào
رسمت أمس مدرسة صغيرة. سأرسل لك الرسم غدًا. ما حلمك أنت؟|Yesterday I drew a small school. I'll send you the drawing tomorrow. What is your dream?|昨天我画了一所小学校。明天我会把画发给你。你的梦想是什么？|zuótiān wǒ huà le yì suǒ xiǎo xuéxiào. míngtiān wǒ huì bǎ huà fā gěi nǐ. nǐ de mèngxiǎng shì shénme
?من يروي قصص البيوت؟|الجدّ|المهندس|الصديق
?لماذا اختار الكاتب الهندسة؟|ليحمي البيوت ويبني مدارس|ليسافر كثيرًا|ليصبح معلّمًا
?ماذا يعد أن يرسل غدًا؟|رسم مدرسة|صورة جدّه|مفتاح بيت
أجب عن الرسالة بخمس جمل. عرّف بنفسك، صف مدينتك، احكِ شيئًا فعلته، واشرح حلمك وسببه.`.split('\n\n').map(s=>{let [title,...lines]=s.split('\n'),task=lines.pop();return {title,task,lines:lines.filter(x=>!x.startsWith('?')).map(x=>x.split('|')),qs:lines.filter(x=>x.startsWith('?')).map(x=>x.slice(1).split('|'))}});
