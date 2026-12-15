import { SUBJECT_IDS, isSubjectId } from '../../ai-tutor/domain/subjects';
import { isQuestionDifficulty, type QuestionDifficulty } from './question';

export const FUN_QUESTION_SOURCE = 'fun-sample';
export const FUN_QUESTIONS_PER_SLOT = 12;
export const FUN_QUESTION_GRADES = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
] as const;

export const GRADE_LABELS_FA: Record<
  (typeof FUN_QUESTION_GRADES)[number],
  string
> = {
  1: 'اول',
  2: 'دوم',
  3: 'سوم',
  4: 'چهارم',
  5: 'پنجم',
  6: 'ششم',
  7: 'هفتم',
  8: 'هشتم',
  9: 'نهم',
  10: 'دهم',
  11: 'یازدهم',
  12: 'دوازدهم',
};

export type FunQuestionChoice = { key: string; text: string };

export type FunQuestionTemplate = {
  type: 'multiple_choice';
  difficulty: QuestionDifficulty;
  subject: string;
  topic: string;
  stem: string;
  choices: FunQuestionChoice[];
  correctKey: string;
};

export type FunQuestionBankFile = {
  source: string;
  questions: FunQuestionTemplate[];
};

export type ExpandedFunQuestion = FunQuestionTemplate & {
  grade: number;
  source: string;
};

type Flavor = {
  subject: string;
  topic: string;
  creature: string;
  item: string;
  item2: string;
  place: string;
  belongCorrect: string;
  belongOthers: [string, string, string];
  oddCorrect: string;
  oddOthers: [string, string, string];
  riddleStem: string;
  riddleCorrect: string;
  riddleOthers: [string, string, string];
  factStem: string;
  factCorrect: string;
  factOthers: [string, string, string];
  sloganStem: string;
  sloganCorrect: string;
  sloganOthers: [string, string, string];
  trickStem: string;
  trickCorrect: string;
  trickOthers: [string, string, string];
};

const DIFFICULTIES: QuestionDifficulty[] = [
  'easy',
  'easy',
  'easy',
  'medium',
  'medium',
  'medium',
  'hard',
  'hard',
  'hard',
  'konkoor',
  'konkoor',
  'konkoor',
];

const KEYS = ['a', 'b', 'c', 'd'] as const;

const FLAVORS: Flavor[] = [
  {
    subject: 'persian',
    topic: 'واژه‌های بازیگوش',
    creature: 'روباه کتاب‌خوان',
    item: 'واژه',
    item2: 'قافیه',
    place: 'کتابخانهٔ نُویس',
    belongCorrect: 'داستان',
    belongOthers: ['آچار', 'باتری', 'فرمون دوچرخه'],
    oddCorrect: 'یخچال',
    oddOthers: ['تشبیه', 'استعاره', 'واج‌آرایی'],
    riddleStem:
      'در پایهٔ {gradeLabel} چیزی است که خوانده می‌شود اما راه نمی‌رود. چیست؟',
    riddleCorrect: 'کتاب',
    riddleOthers: ['کفش', 'ابر', 'قاشق'],
    factStem:
      'در سیارهٔ نُویس، زنگ فارسی پایهٔ {gradeLabel} با چه چیزی شروع می‌شود؟',
    factCorrect: 'یک سلام بلند به واژه‌ها',
    factOthers: ['پرتاب گچ به ماه', 'خاموش کردن خورشید', 'دویدن روی سقف'],
    sloganStem: 'شعار کلاس فارسی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'هر واژه یک دوست است',
    sloganOthers: ['هیچ‌کس نخواند', 'مداد ممنوع', 'فقط عدد'],
    trickStem:
      'اگر همهٔ جمله‌های پایهٔ {gradeLabel} یک‌بار دست بزنند، اول چه باید کرد؟',
    trickCorrect: 'گوش داد و بعد جواب داد',
    trickOthers: ['فرار به جنگل', 'خوردن دفتر', 'قفل کردن الفبا'],
  },
  {
    subject: 'writing',
    topic: 'جمله‌های رنگی',
    creature: 'کبوتر جوهرى',
    item: 'جمله',
    item2: 'نقطه',
    place: 'میز نویسندگی',
    belongCorrect: 'پاراگراف',
    belongOthers: ['آچار فرانسه', 'تایر', 'سوپ یخ‌زده'],
    oddCorrect: 'تراکتور',
    oddOthers: ['مقدمه', 'نتیجه', 'عنوان'],
    riddleStem: 'در پایهٔ {gradeLabel} چیزی که حرف می‌زند اما دهان ندارد چیست؟',
    riddleCorrect: 'نامه',
    riddleOthers: ['سنگ', 'ابر', 'صندلی'],
    factStem: 'قانون طلایی نگارش نُویس در پایهٔ {gradeLabel} چیست؟',
    factCorrect: 'اول فکر کن، بعد بنویس',
    factOthers: ['فقط خط‌خطی کن', 'دفتر را ببند', 'با پا بنویس'],
    sloganStem: 'شعار زنگ نگارش پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'یک جملهٔ روشن بهتر از ده جملهٔ تار است',
    sloganOthers: ['نقطه ممنوع', 'همه چیز را پاک کن', 'بی‌نظم بنویس'],
    trickStem: 'اگر متن پایهٔ {gradeLabel} شلوغ شد، نُویس چه می‌کند؟',
    trickCorrect: 'کوتاه و مرتب‌اش می‌کند',
    trickOthers: ['آن را به یخچال می‌گذارد', 'به گربه می‌دهد', 'آتش می‌زند'],
  },
  {
    subject: 'math',
    topic: 'عددهای بازیگوش',
    creature: 'پنگوئن حساب‌دار',
    item: 'عدد',
    item2: 'جمع',
    place: 'سیارهٔ جدول‌ضرب',
    belongCorrect: 'جمع',
    belongOthers: ['قاشق چای‌خوری', 'کلاه بارانی', 'ملودیکا'],
    oddCorrect: 'موز',
    oddOthers: ['زوج', 'فرد', 'صفر'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی همیشه راست می‌گوید اگر درست حساب شود؟',
    riddleCorrect: 'جواب مسئله',
    riddleOthers: ['سایه', 'باد', 'بالش'],
    factStem: 'در کلاس ریاضی نُویس پایهٔ {gradeLabel}، ۲ به‌علاوهٔ ۲ چند است؟',
    factCorrect: '۴',
    factOthers: ['۲۲', '۰', '۸'],
    sloganStem: 'شعار زنگ ریاضی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'آرام بشمار، درست برس',
    sloganOthers: ['عدد را قورت بده', 'خط‌کش را پنهان کن', 'فقط حدس بزن'],
    trickStem:
      'اگر همهٔ عددهای پایهٔ {gradeLabel} پشت هم قایم شوند، اول کدام را صدا می‌کنیم؟',
    trickCorrect: 'همان که مسئله خواسته',
    trickOthers: ['بزرگ‌ترین ابر', 'صدای زنگ', 'گربهٔ همسایه'],
  },
  {
    subject: 'science',
    topic: 'آزمایش‌های بامزه',
    creature: 'قورباغهٔ آزمایشگر',
    item: 'ذره‌بین',
    item2: 'نمونه',
    place: 'آزمایشگاه حبابی',
    belongCorrect: 'مشاهده',
    belongOthers: ['ملکهٔ شطرنج', 'فرش پرنده', 'سوپ جوراب'],
    oddCorrect: 'تلویزیون خاموش',
    oddOthers: ['جامد', 'مایع', 'گاز'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی بالا می‌رود اما پرنده نیست؟',
    riddleCorrect: 'حباب هوا',
    riddleOthers: ['سنگ', 'لنگر', 'کتاب قطور'],
    factStem: 'در آزمایشگاه نُویس پایهٔ {gradeLabel} اولین کار چیست؟',
    factCorrect: 'با دقت نگاه کردن',
    factOthers: ['همه چیز را مخلوط کردن', 'فرار از زنگ', 'خوردن مواد'],
    sloganStem: 'شعار علوم پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'بپرس، ببین، بفهم',
    sloganOthers: ['دست نزن به سؤال', 'چشم‌ها را ببند', 'فقط حفظ کن'],
    trickStem: 'اگر یخ در کلاس پایهٔ {gradeLabel} آب شود، چه شده است؟',
    trickCorrect: 'گرما گرفته و مایع شده',
    trickOthers: ['به ماه پریده', 'ناراحت شده', 'امضا کرده'],
  },
  {
    subject: 'quran',
    topic: 'کلاس آرام نُویس',
    creature: 'گنجشک صفحه‌نشان',
    item: 'نشان‌صفحه',
    item2: 'دفتر تلاوت',
    place: 'کلاس آرام قرآن',
    belongCorrect: 'احترام به کتاب',
    belongOthers: ['دویدن روی میز', 'پرتاب مداد', 'فریاد بی‌دلیل'],
    oddCorrect: 'توپ فوتبال گل‌آلود',
    oddOthers: ['آرامش', 'ادب', 'توجه'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی را با آرامش و احترام باز می‌کنیم؟',
    riddleCorrect: 'کتاب درس',
    riddleOthers: ['یخچال همسایه', 'چمدان هواپیما', 'درِ آسانسور ماه'],
    factStem: 'در زنگ قرآن پایهٔ {gradeLabel} نُویس اول چه می‌کند؟',
    factCorrect: 'آرام می‌نشیند و گوش می‌دهد',
    factOthers: [
      'با توپ بازی می‌کند',
      'دفتر را پنهان می‌کند',
      'از پنجره فریاد می‌زند',
    ],
    sloganStem: 'شعار کلاس قرآن پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'آرام باش و خوب گوش کن',
    sloganOthers: [
      'عجله کن و رد شو',
      'صدا را تا ته راهرو ببر',
      'صفحه را تا کن',
    ],
    trickStem: 'اگر کسی در پایهٔ {gradeLabel} سؤالی داشت، چه کند؟',
    trickCorrect: 'با ادب بپرسد',
    trickOthers: ['میز را بزند', 'کلاس را ترک کند', 'سؤال را قورت بدهد'],
  },
  {
    subject: 'heavenly-gifts',
    topic: 'مهربانی‌های کوچک',
    creature: 'ابر مهربان',
    item: 'لبخند',
    item2: 'کمک',
    place: 'باغ مهربانی',
    belongCorrect: 'همدلی',
    belongOthers: ['هل دادن دوست', 'پنهان کردن مداد دیگران', 'مسخره کردن'],
    oddCorrect: 'قهر بی‌دلیل',
    oddOthers: ['بخشش', 'راستگویی', 'سپاس'],
    riddleStem: 'در پایهٔ {gradeLabel} چیزی که با دادن بیشتر می‌شود چیست؟',
    riddleCorrect: 'مهربانی',
    riddleOthers: ['شکلات تنها در جیب', 'راز بد', 'خشم'],
    factStem: 'هدیهٔ آسمانی کلاس پایهٔ {gradeLabel} از نظر نُویس چیست؟',
    factCorrect: 'یک کار خوب برای دیگران',
    factOthers: [
      'قفل کردن در حیاط',
      'جمع کردن همهٔ توپ‌ها برای خود',
      'خاموش کردن چراغ دوستی',
    ],
    sloganStem: 'شعار این زنگ در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'یک کار خوب، روز را روشن می‌کند',
    sloganOthers: ['اول خودت، بعد هیچ‌کس', 'لبخند ممنوع', 'کمک نکن'],
    trickStem: 'اگر دوستی در پایهٔ {gradeLabel} ناراحت بود، چه کنیم؟',
    trickCorrect: 'کنارش بمانیم و مهربان باشیم',
    trickOthers: [
      'بلندتر بخندیم',
      'بروید سراغ بازی خودتان فقط',
      'نامه‌اش را پاره کنید',
    ],
  },
  {
    subject: 'religion',
    topic: 'انتخاب‌های خوب',
    creature: 'چراغ‌قوهٔ ادب',
    item: 'کار نیک',
    item2: 'نیت خوب',
    place: 'کلاس پیام‌های روشن',
    belongCorrect: 'راستگویی',
    belongOthers: ['غیبت', 'مسخره کردن', 'دروغ با خنده'],
    oddCorrect: 'ظلم به دوست',
    oddOthers: ['عدالت', 'امانت', 'احترام'],
    riddleStem: 'در پایهٔ {gradeLabel} کدام کار همیشه کلاس را روشن‌تر می‌کند؟',
    riddleCorrect: 'کار درست و مهربان',
    riddleOthers: ['پنهان کردن حقیقت', 'داد زدن', 'تقصیر را گردن میز انداختن'],
    factStem: 'در این زنگ پایهٔ {gradeLabel} نُویس چه را تمرین می‌کند؟',
    factCorrect: 'انتخاب کار خوب',
    factOthers: ['پرواز با صندلی', 'جمع کردن ابر', 'قفل کردن زنگ تفریح'],
    sloganStem: 'شعار کلاس پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'نیت خوب، کار خوب',
    sloganOthers: [
      'هر چه پیش آید خوش آید بی‌فکر',
      'دوست را رها کن',
      'قول را فراموش کن',
    ],
    trickStem: 'اگر بین دو راه در پایهٔ {gradeLabel} ماندیم، چه کنیم؟',
    trickCorrect: 'راهی را انتخاب کنیم که به کسی آسیب نزند',
    trickOthers: [
      'سکه بیندازیم و بی‌فکر برویم',
      'هر دو را خراب کنیم',
      'از کلاس بدویم',
    ],
  },
  {
    subject: 'social-studies',
    topic: 'شهر بازیگوش',
    creature: 'سنجاب شهردار',
    item: 'نقشه',
    item2: 'محله',
    place: 'میدان شهر نُویس',
    belongCorrect: 'همسایگی',
    belongOthers: [
      'سفر به مرکز زمین با قاشق',
      'پختن ابر',
      'بستن همهٔ درها برای همیشه',
    ],
    oddCorrect: 'فضاپیمای خاموش',
    oddOthers: ['خانواده', 'مدرسه', 'محله'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی راه را نشان می‌دهد اما خودش راه نمی‌رود؟',
    riddleCorrect: 'نقشه',
    riddleOthers: ['باد', 'گربه', 'توپ'],
    factStem: 'در شهر نُویس پایهٔ {gradeLabel} مهم‌ترین قانون خیابان چیست؟',
    factCorrect: 'مواظب دیگران بودن',
    factOthers: ['همه با عجله بدوند', 'چراغ را نادیده بگیرند', 'فقط بوق بزنند'],
    sloganStem: 'شعار مطالعات اجتماعی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'با هم بهتر می‌سازیم',
    sloganOthers: ['هر کس برای خودش', 'نقشه را پاره کن', 'محله را فراموش کن'],
    trickStem: 'اگر در پایهٔ {gradeLabel} کسی راه را گم کرد، چه کنیم؟',
    trickCorrect: 'با نقشه و مهربانی راهنمایی‌اش کنیم',
    trickOthers: ['نقشه را قایم کنیم', 'بخندیم و برویم', 'نام شهر را عوض کنیم'],
  },
  {
    subject: 'art',
    topic: 'رنگ‌های فراری',
    creature: 'گربهٔ نقاش',
    item: 'رنگ',
    item2: 'قلم‌مو',
    place: 'کارگاه رنگین‌کمان',
    belongCorrect: 'نقاشی',
    belongOthers: ['مالیات فضایی', 'چرخ‌دندهٔ زنگ‌زده', 'سوپ نمک'],
    oddCorrect: 'چکش سنگین',
    oddOthers: ['آبرنگ', 'مداد رنگی', 'بوم'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی روی کاغذ می‌رقصد اما پا ندارد؟',
    riddleCorrect: 'رنگ',
    riddleOthers: ['صندلی', 'کیف', 'زنگ مدرسه'],
    factStem: 'قانون کارگاه هنر پایهٔ {gradeLabel} چیست؟',
    factCorrect: 'رنگ را روی لباس دوست نریز',
    factOthers: [
      'همه چیز را سیاه کن',
      'قلم‌مو را قایم کن',
      'فقط نگاه کن و هیچ نکش',
    ],
    sloganStem: 'شعار زنگ هنر پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'هر رنگ یک حرف دارد',
    sloganOthers: ['سفید ممنوع', 'فقط کپی کن', 'تخیل خاموش'],
    trickStem: 'اگر نقاشی پایهٔ {gradeLabel} خراب شد، نُویس چه می‌گوید؟',
    trickCorrect: 'یک لایهٔ جدید بکش و ادامه بده',
    trickOthers: ['دفتر را پرتاب کن', 'رنگ را ممنوع کن', 'دیگر هرگز نکش'],
  },
  {
    subject: 'life-skills',
    topic: 'کارهای روزمرهٔ بامزه',
    creature: 'راکون مرتب',
    item: 'مسواک',
    item2: 'لیست کار',
    place: 'خانهٔ مرتب نُویس',
    belongCorrect: 'شستن دست',
    belongOthers: ['پرواز با جارو', 'خوابیدن داخل یخچال', 'پوشیدن کفش روی دست'],
    oddCorrect: 'فراموش کردن صبحانه برای همیشه',
    oddOthers: ['خواب کافی', 'غذای سالم', 'حرکت روزانه'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی صبح‌ها دندان‌ها را خوشحال می‌کند؟',
    riddleCorrect: 'مسواک',
    riddleOthers: ['بادکنک', 'کلید پیانو', 'عینک آفتابی گربه'],
    factStem: 'مهارت زندگی نُویس در پایهٔ {gradeLabel} از کجا شروع می‌شود؟',
    factCorrect: 'کار کوچک امروز',
    factOthers: ['قول فردای خیلی دور', 'منتظر جادو ماندن', 'به هم ریختن اتاق'],
    sloganStem: 'شعار این زنگ در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'کار کوچک، روز بزرگ',
    sloganOthers: ['بعداً هیچ‌وقت', 'بی‌برنامه باش', 'کمک نخواه'],
    trickStem: 'اگر کارها در پایهٔ {gradeLabel} زیاد شد، چه کنیم؟',
    trickCorrect: 'یکی‌یکی و با فهرست پیش برویم',
    trickOthers: [
      'همه را همزمان فریاد بزنیم',
      'فهرست را پنهان کنیم',
      'بخوابیم تا کارها خودشان تمام شوند',
    ],
  },
  {
    subject: 'physical-education',
    topic: 'حرکت‌های خنده‌دار',
    creature: 'خرگوش ورزشکار',
    item: 'توپ',
    item2: 'کشش',
    place: 'زمین بازی نُویس',
    belongCorrect: 'گرم‌کردن',
    belongOthers: ['خوردن توپ', 'خوابیدن زیر تور', 'بستن کفش دوست'],
    oddCorrect: 'مبل راحتی',
    oddOthers: ['دویدن', 'پریدن', 'کشش'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی گرد است و دوست دارد شوت شود؟',
    riddleCorrect: 'توپ',
    riddleOthers: ['کتاب هندسه', 'لیوان', 'زنگ مدرسه'],
    factStem: 'قبل از بازی در پایهٔ {gradeLabel} نُویس چه می‌کند؟',
    factCorrect: 'بدن را گرم می‌کند',
    factOthers: [
      'بدون کفش می‌دود',
      'آب را فراموش می‌کند',
      'مستقیم مسابقه سخت می‌گذارد',
    ],
    sloganStem: 'شعار تربیت بدنی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'بازی کن، مراقب دوستت باش',
    sloganOthers: ['فقط برنده شو', 'بشین و نگاه کن', 'توپ را قایم کن'],
    trickStem: 'اگر کسی در بازی پایهٔ {gradeLabel} افتاد، چه کنیم؟',
    trickCorrect: 'بایستیم و کمک کنیم',
    trickOthers: [
      'سریع‌تر بدویم و نخندیم حتی',
      'توپ را برداریم و برویم',
      'زنگ را نادیده بگیریم',
    ],
  },
  {
    subject: 'thinking',
    topic: 'فکرهای کلاه به سر',
    creature: 'جغد کنجکاو',
    item: 'سؤال',
    item2: 'ایده',
    place: 'اتاق فکر ابری',
    belongCorrect: 'پرسیدن چرا',
    belongOthers: ['بستن گوش‌ها', 'حفظ جواب غلط', 'قهر با مسئله'],
    oddCorrect: 'شتاب بی‌فکر',
    oddOthers: ['دلیل', 'شاهد', 'نتیجه'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی سنگین نیست اما مغز را حرکت می‌دهد؟',
    riddleCorrect: 'یک سؤال خوب',
    riddleOthers: ['سنگ', 'کولهٔ آجری', 'میز'],
    factStem: 'اولین ابزار تفکر نُویس در پایهٔ {gradeLabel} چیست؟',
    factCorrect: 'مکث کوتاه قبل از جواب',
    factOthers: ['جواب تصادفی', 'تکرار حرف بغل‌دستی', 'تغییر موضوع به ناهار'],
    sloganStem: 'شعار زنگ تفکر پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'آرام فکر کن، روشن بگو',
    sloganOthers: ['اول فریاد، بعد فکر', 'سؤال ممنوع', 'ایده را پنهان کن'],
    trickStem: 'اگر دو دلیل در پایهٔ {gradeLabel} مخالف هم بودند، چه کنیم؟',
    trickCorrect: 'هر دو را بسنجیم و بعد انتخاب کنیم',
    trickOthers: [
      'هر دو را دور بریزیم',
      'سکه بیندازیم',
      'با صدای بلند‌تر برنده شویم',
    ],
  },
  {
    subject: 'work-technology',
    topic: 'ابزارهای مهربان',
    creature: 'ربات آچار به دست',
    item: 'پیچ',
    item2: 'نقشهٔ ساخت',
    place: 'کارگاه ایمن',
    belongCorrect: 'عینک ایمنی',
    belongOthers: ['جوراب خیس روی مدار', 'دویدن با قیچی', 'بستن چشم هنگام برش'],
    oddCorrect: 'بالش پر قو',
    oddOthers: ['پیچ‌گوشتی', 'خط‌کش', 'گیره'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی می‌چرخد تا دو قطعه دوست شوند؟',
    riddleCorrect: 'پیچ',
    riddleOthers: ['ابر', 'نقاشی', 'آواز'],
    factStem: 'قانون کارگاه پایهٔ {gradeLabel} چیست؟',
    factCorrect: 'اول ایمنی، بعد ساخت',
    factOthers: ['ابزار را پرتاب کن', 'دستور را رد کن', 'دستان خیس روی برق'],
    sloganStem: 'شعار کار و فناوری پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'بساز، اما ایمن بساز',
    sloganOthers: ['عجله کن و بشکن', 'نقشه را پاره کن', 'ابزار را قایم کن'],
    trickStem: 'اگر دستگاه در پایهٔ {gradeLabel} عجیب صدا داد، چه کنیم؟',
    trickCorrect: 'می‌ایستیم و به مربی می‌گوییم',
    trickOthers: [
      'صدایش را بیشتر می‌کنیم',
      'درش را با پا باز می‌کنیم',
      'نادیده می‌گیریم',
    ],
  },
  {
    subject: 'arabic',
    topic: 'کلمه‌های مسافر',
    creature: 'شتر واژه‌دان',
    item: 'کلمه',
    item2: 'حرف',
    place: 'بازار واژه‌ها',
    belongCorrect: 'سلام',
    belongOthers: ['چرخ‌گوشت', 'پرز قالی', 'باتری ساعت'],
    oddCorrect: 'یخچال',
    oddOthers: ['کتاب', 'قلم', 'دفتر'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی از زبانی به زبان دیگر سفر می‌کند؟',
    riddleCorrect: 'کلمه',
    riddleOthers: ['صندلی کلاس', 'زنگ تفریح', 'کیف ورزشی'],
    factStem: 'در کلاس عربی نُویس پایهٔ {gradeLabel} اول چه می‌شنویم؟',
    factCorrect: 'یک سلام روشن',
    factOthers: ['صدای توپ', 'فریاد راهرو', 'خاموشی کامل بدون دلیل'],
    sloganStem: 'شعار زنگ عربی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'کلمه را آرام بخوان',
    sloganOthers: [
      'از رو رد شو',
      'حرف‌ها را قاطی کن',
      'دفتر را نبند هرگز حتی برای فکر',
    ],
    trickStem: 'اگر کلمه‌ای در پایهٔ {gradeLabel} سخت بود، چه کنیم؟',
    trickCorrect: 'تکه‌تکه بخوانیم و تمرین کنیم',
    trickOthers: [
      'از صفحه بپریم',
      'کلمه را پاک کنیم',
      'زبان را عوض کنیم ناگهانی',
    ],
  },
  {
    subject: 'english',
    topic: 'کلمات سوار بر چمدان',
    creature: 'طوطی پلی‌گلات',
    item: 'کلمه',
    item2: 'فلش‌کارت',
    place: 'فرودگاه واژه‌ها',
    belongCorrect: 'hello',
    belongOthers: ['screwdriver', 'refrigerator motor', 'traffic cone'],
    oddCorrect: 'spaceship soup',
    oddOthers: ['cat', 'book', 'school'],
    riddleStem: 'In grade {gradeLabel} what greets you without waving a hand?',
    riddleCorrect: 'the word hello',
    riddleOthers: ['a silent chair', 'a closed window', 'a hungry eraser'],
    factStem:
      'Novis English class in grade {gradeLabel} starts with which word?',
    factCorrect: 'hello',
    factOthers: ['goodbye forever', 'silence', 'run'],
    sloganStem: 'شعار انگلیسی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'یک کلمهٔ تازه هر روز',
    sloganOthers: ['هیچ نگو', 'فقط ترجمهٔ ماشینی', 'لغت را قایم کن'],
    trickStem: 'If a word in grade {gradeLabel} is new, what should we do?',
    trickCorrect: 'say it slowly and use it',
    trickOthers: [
      'hide the book',
      'skip the page forever',
      'shout in another language',
    ],
  },
  {
    subject: 'defense',
    topic: 'آمادگی آرام',
    creature: 'لاک‌پشت نگهبان',
    item: 'کلاه ایمنی',
    item2: 'نقشهٔ خروج',
    place: 'حیاط ایمن مدرسه',
    belongCorrect: 'آرامش در تمرین',
    belongOthers: ['شوخی با زنگ خطر', 'دویدن بی‌مسیر', 'بستن راه خروج'],
    oddCorrect: 'بادکنک جشن',
    oddOthers: ['نظم', 'هشیاری', 'کمک'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی در خطر، راه را نشان می‌دهد؟',
    riddleCorrect: 'نقشهٔ خروج',
    riddleOthers: ['آبنبات', 'تلویزیون', 'بالش'],
    factStem: 'در تمرین آمادگی پایهٔ {gradeLabel} اولین کار چیست؟',
    factCorrect: 'آرام ماندن و گوش دادن',
    factOthers: [
      'هل دادن دیگران',
      'قایم شدن زیر میز اشتباهی برای شوخی',
      'نادیده گرفتن مربی',
    ],
    sloganStem: 'شعار این زنگ در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'آرام، هشیار، منظم',
    sloganOthers: [
      'هر کس برای خودش فرار کند',
      'شوخی با ایمنی',
      'نقشه را گم کن',
    ],
    trickStem: 'اگر زنگ تمرین در پایهٔ {gradeLabel} به صدا درآمد، چه کنیم؟',
    trickCorrect: 'مسیر تمرین را با نظم می‌رویم',
    trickOthers: [
      'توپ را برمی‌داریم و بازی می‌کنیم',
      'در را قفل می‌کنیم',
      'فریاد می‌کشیم بی‌دلیل',
    ],
  },
  {
    subject: 'physics',
    topic: 'نیروهای بازیگوش',
    creature: 'الکترون اسکیت‌سوار',
    item: 'نیرو',
    item2: 'شتاب',
    place: 'پیست حرکت نُویس',
    belongCorrect: 'شتاب',
    belongOthers: ['سوپ عدس', 'کلاه بافتنی گربه', 'ملودرام'],
    oddCorrect: 'بالش پر',
    oddOthers: ['جرم', 'نیرو', 'شتاب'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی توپ را از جا تکان می‌دهد؟',
    riddleCorrect: 'نیرو',
    riddleOthers: ['رنگ توپ', 'اسم توپ', 'سایهٔ توپ'],
    factStem:
      'اگر در پایهٔ {gradeLabel} نیرو صفر باشد و اصطکاک نباشد، سرعت چه می‌شود؟',
    factCorrect: 'ثابت می‌ماند',
    factOthers: [
      'حتماً صفر می‌شود',
      'بی‌نهایت می‌شود فوری',
      'عوض به رنگ آبی می‌شود',
    ],
    sloganStem: 'شعار فیزیک پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'حرکت را ببین، دلیلش را بپرس',
    sloganOthers: ['فرمول را قورت بده', 'آزمایش ممنوع', 'اندازه نگیر'],
    trickStem:
      'اگر دو نیرو در پایهٔ {gradeLabel} هم‌اندازه و خلاف هم باشند، برآیند چیست؟',
    trickCorrect: 'صفر',
    trickOthers: ['دو برابر', 'بی‌نهایت', 'رنگین‌کمان'],
  },
  {
    subject: 'chemistry',
    topic: 'مولکول‌های مهمان',
    creature: 'مولکول کلاه به سر',
    item: 'اتم',
    item2: 'پیوند',
    place: 'آشپزخانهٔ عنصرها',
    belongCorrect: 'واکنش',
    belongOthers: ['طناب کوه', 'فال روزنامه', 'برگهٔ جریمه'],
    oddCorrect: 'پیانو',
    oddOthers: ['عنصر', 'ترکیب', 'مخلوط'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی خیلی کوچک است اما دنیای ماده را می‌سازد؟',
    riddleCorrect: 'اتم',
    riddleOthers: ['اتوبوس', 'کوه', 'اقیانوس'],
    factStem:
      'در آزمایشگاه شیمی نُویس پایهٔ {gradeLabel} هیچ‌وقت چه کار نمی‌کنیم؟',
    factCorrect: 'چشیدن مواد',
    factOthers: ['پوشیدن عینک', 'خواندن برچسب', 'شستن دست'],
    sloganStem: 'شعار شیمی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'مواد را بشناس، بی‌احتیاط قاطی نکن',
    sloganOthers: [
      'همه را در یک لیوان بریز',
      'برچسب را بکن',
      'هود را خاموش بگذار',
    ],
    trickStem:
      'اگر دو ماده در پایهٔ {gradeLabel} فقط کنار هم باشند و خواص جدا بمانند، چیست؟',
    trickCorrect: 'مخلوط',
    trickOthers: ['عنصر تازه', 'سیاه‌چاله', 'آینه'],
  },
  {
    subject: 'biology',
    topic: 'موجودات کنجکاو',
    creature: 'میکروب عینکی',
    item: 'سلول',
    item2: 'برگ',
    place: 'باغچهٔ زنده',
    belongCorrect: 'تنفس',
    belongOthers: ['شارژر سنگی', 'چاپگر ابری', 'کارت اعتباری درخت'],
    oddCorrect: 'ریموت تلویزیون',
    oddOthers: ['ریشه', 'ساقه', 'برگ'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی سبز است و آشپزخانهٔ گیاه است؟',
    riddleCorrect: 'برگ',
    riddleOthers: ['آجر', 'میخ', 'شیشه'],
    factStem: 'واحد سازندهٔ موجود زنده در کلاس پایهٔ {gradeLabel} چیست؟',
    factCorrect: 'سلول',
    factOthers: ['چرخ‌دنده', 'پیکسل', 'آجر سفالی'],
    sloganStem: 'شعار زیست پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'زندگی را با دقت نگاه کن',
    sloganOthers: ['نمونه را له کن', 'باغچه را فراموش کن', 'سؤال نپرس'],
    trickStem: 'اگر گیاه پایهٔ {gradeLabel} نور نبیند، کدام کار سخت می‌شود؟',
    trickCorrect: 'ساخت غذا',
    trickOthers: ['شوت کردن توپ', 'حل معادله', 'نقاشی با گچ'],
  },
  {
    subject: 'geology',
    topic: 'سنگ‌های داستان‌گو',
    creature: 'سنگ‌نورد مهربان',
    item: 'سنگ',
    item2: 'لایه',
    place: 'درهٔ لایه‌لایه',
    belongCorrect: 'کانی',
    belongOthers: ['نرم‌افزار هوا', 'سوپ ابری', 'بلیت سینما'],
    oddCorrect: 'بادکنک هلیومی',
    oddOthers: ['آذرین', 'رسوبی', 'دگرگونی'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی سخت است و خاطرهٔ زمین را نگه می‌دارد؟',
    riddleCorrect: 'سنگ',
    riddleOthers: ['ابر پنبه‌ای', 'حباب', 'پر'],
    factStem: 'لایه‌های زمین در کلاس پایهٔ {gradeLabel} شبیه چیست؟',
    factCorrect: 'کتابی با صفحه‌های خیلی قدیمی',
    factOthers: ['یک لیوان آب خالی', 'یک توپ فوتبال فقط', 'یک آینهٔ جیبی'],
    sloganStem: 'شعار زمین‌شناسی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'زمین حرف می‌زند اگر گوش بدهی',
    sloganOthers: [
      'سنگ را دور بینداز بی‌نگاه',
      'لایه را هم بزن',
      'نقشه را ببند',
    ],
    trickStem:
      'اگر رودخانه در پایهٔ {gradeLabel} سنگ را صاف کند، چه فرآیندی است؟',
    trickCorrect: 'فرسایش',
    trickOthers: ['جوشیدن', 'برق‌گرفتگی', 'عکاسی'],
  },
  {
    subject: 'history',
    topic: 'دیروزهای ماجراجو',
    creature: 'ساعت شنی سخنگو',
    item: 'روایت',
    item2: 'سند',
    place: 'موزهٔ کوچک نُویس',
    belongCorrect: 'سند',
    belongOthers: ['فال قهوه', 'شایعهٔ راهرو', 'حدس بی‌منبع'],
    oddCorrect: 'کنسول بازی',
    oddOthers: ['گاه‌شمار', 'منبع', 'رویداد'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی گذشته را نگه می‌دارد اما خودش پیر نمی‌شود مثل انسان؟',
    riddleCorrect: 'سند نوشته',
    riddleOthers: ['باد', 'سوپ', 'سایه'],
    factStem: 'مورخ نُویس در پایهٔ {gradeLabel} اول دنبال چیست؟',
    factCorrect: 'شاهد و سند',
    factOthers: ['شایعه‌های بامزه فقط', 'حدس شبانه', 'پاک کردن تاریخ'],
    sloganStem: 'شعار تاریخ پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'بپرس چه کسی نوشته و چرا',
    sloganOthers: [
      'هر قصه را عین حقیقت بگیر',
      'تاریخ را دور بریز',
      'فقط سال‌ها را حفظ کن',
    ],
    trickStem: 'اگر دو روایت در پایهٔ {gradeLabel} فرق داشتند، چه کنیم؟',
    trickCorrect: 'منبع هر کدام را مقایسه کنیم',
    trickOthers: [
      'بلندتر حرف بزنیم',
      'هر دو را پنهان کنیم',
      'تاریخ را عوض کنیم',
    ],
  },
  {
    subject: 'geography',
    topic: 'نقشه‌های رنگین',
    creature: 'بادنماى چرخان',
    item: 'قاره',
    item2: 'اقیانوس',
    place: 'نقشهٔ دیواری نُویس',
    belongCorrect: 'اقلیم',
    belongOthers: ['دسر یخچالی', 'ریموت گم‌شده', 'جوراب تک'],
    oddCorrect: 'پیانوی بزرگ',
    oddOthers: ['کوه', 'رود', 'دشت'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی جهان را کوچک می‌کند اما سفر نمی‌رود؟',
    riddleCorrect: 'نقشه',
    riddleOthers: ['کوله', 'بلیت', 'چمدان'],
    factStem: 'روی نقشهٔ پایهٔ {gradeLabel} آبی بزرگ معمولاً چیست؟',
    factCorrect: 'اقیانوس یا دریا',
    factOthers: ['دفتر مشق', 'آسمان شب فقط', 'رنگ اضافی نقاش'],
    sloganStem: 'شعار جغرافیا پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'جا را بشناس تا راه را گم نکنی',
    sloganOthers: [
      'نقشه را تا کن و فراموش کن',
      'جهت‌ها بی‌اهمیت‌اند',
      'فقط پایتخت حفظ کن',
    ],
    trickStem:
      'اگر کسی در پایهٔ {gradeLabel} بگوید شمال همان بالاست همیشه، چه اشکالی دارد؟',
    trickCorrect: 'روی زمین جهت به نقشه بستگی دارد نه به سقف کلاس',
    trickOthers: [
      'شمال یک میوه است',
      'شمال فقط در تابستان است',
      'شمال یعنی زنگ تفریح',
    ],
  },
  {
    subject: 'sociology',
    topic: 'جمع‌های دوستانه',
    creature: 'مورچهٔ خبرنگار',
    item: 'نقش اجتماعی',
    item2: 'هنجار',
    place: 'میدان گفت‌وگو',
    belongCorrect: 'همکاری',
    belongOthers: ['بی‌اعتنایی کامل', 'قطع حرف همه', 'پنهان کردن قاعده بازی'],
    oddCorrect: 'جزیرهٔ خالی از آدم',
    oddOthers: ['گروه', 'نهاد', 'تعامل'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی دیده نمی‌شود اما صف را منظم می‌کند؟',
    riddleCorrect: 'قاعدهٔ مورد توافق',
    riddleOthers: ['آجر', 'بادکنک', 'سایه'],
    factStem: 'در جمع نُویس پایهٔ {gradeLabel} قدرت از کجا می‌آید؟',
    factCorrect: 'از نقش‌ها و توافق‌ها',
    factOthers: ['از رنگ کیف', 'از بلندی صدا فقط', 'از نشستن کنار پنجره'],
    sloganStem: 'شعار جامعه‌شناسی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'فرد را در جمع ببین',
    sloganOthers: ['جمع را انکار کن', 'نقش را مسخره کن', 'گفت‌وگو ممنوع'],
    trickStem:
      'اگر هنجاری در پایهٔ {gradeLabel} کسی را آزار داد، دانش‌آموز نُویس چه می‌پرسد؟',
    trickCorrect: 'این قاعده عادلانه است یا باید عوض شود؟',
    trickOthers: [
      'پس همه باید آزار ببینند',
      'هیچ قاعده‌ای وجود ندارد',
      'فقط قوی‌ترها حق دارند',
    ],
  },
  {
    subject: 'philosophy',
    topic: 'پرسش‌های کلاه‌دار',
    creature: 'قورباغهٔ اندیشمند',
    item: 'پرسش',
    item2: 'برهان',
    place: 'ایوان گفت‌وگو',
    belongCorrect: 'چرایی',
    belongOthers: ['شتاب بی‌دلیل', 'حفظ طوطی‌وار', 'قهر با سؤال'],
    oddCorrect: 'چکش بنایی',
    oddOthers: ['مفهوم', 'استدلال', 'پیش‌فرض'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی جواب نیست اما راه جواب را باز می‌کند؟',
    riddleCorrect: 'پرسش خوب',
    riddleOthers: ['قفل', 'دیوار', 'پرده'],
    factStem: 'فیلسوف نُویس در پایهٔ {gradeLabel} اول چه می‌کند؟',
    factCorrect: 'واژه‌ها را روشن می‌کند',
    factOthers: ['همه را متهم می‌کند', 'بحث را می‌بندد', 'از سؤال فرار می‌کند'],
    sloganStem: 'شعار فلسفه پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'روشن بپرس تا روشن بفهمی',
    sloganOthers: [
      'ابهام را دوست بدار و همان‌جا بمان',
      'برهان لازم نیست',
      'فقط شعار بده',
    ],
    trickStem:
      'اگر دو حرف در پایهٔ {gradeLabel} هر دو زیبا بودند، فلسفه چه می‌خواهد؟',
    trickCorrect: 'دلیل هر کدام را ببینیم',
    trickOthers: ['زیباترین خط برنده است', 'هر دو غلط‌اند', 'سؤال را حذف کنیم'],
  },
  {
    subject: 'logic',
    topic: 'دام‌های راست و دروغ',
    creature: 'گربهٔ اگرـآنگاه',
    item: 'گزاره',
    item2: 'نتیجه',
    place: 'میز صدق و کذب',
    belongCorrect: 'استنتاج',
    belongOthers: ['حدس هواشناسی کیف', 'فال ورق', 'رنگ مورد علاقه'],
    oddCorrect: 'کیک شکلاتی',
    oddOthers: ['مقدمه', 'نتیجه', 'نقیض'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی اگر نقض شود، از پا می‌افتد؟',
    riddleCorrect: 'استدلال',
    riddleOthers: ['باد', 'سایه', 'صندلی'],
    factStem: 'اگر مقدمه در پایهٔ {gradeLabel} غلط باشد، نتیجه چه می‌شود؟',
    factCorrect: 'قابل اعتماد نیست',
    factOthers: [
      'حتماً درست است',
      'تبدیل به شعر می‌شود',
      'نیازی به بررسی ندارد',
    ],
    sloganStem: 'شعار منطق پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'از مقدمه تا نتیجه را قدم‌به‌قدم برو',
    sloganOthers: [
      'وسط را بپر',
      'نتیجه را اول فریاد بزن',
      'نقیض را نادیده بگیر',
    ],
    trickStem:
      'اگر «همه گربه‌ها پرواز می‌کنند» در پایهٔ {gradeLabel} گفته شود، منطق چه می‌گوید؟',
    trickCorrect: 'مقدمه را رد کن؛ نتیجه دنبالش می‌افتد',
    trickOthers: ['پس گربه‌ها خلبان‌اند', 'منطق تعطیل است', 'باید باور کنیم'],
  },
  {
    subject: 'economics',
    topic: 'انتخاب‌های کمیاب',
    creature: 'سنجاب خزانه‌دار',
    item: 'منبع',
    item2: 'انتخاب',
    place: 'بازار میوهٔ نُویس',
    belongCorrect: 'کمیابی',
    belongOthers: ['جادوی بی‌پایان', 'جعبهٔ خالی ابدی', 'وقت نامحدود خیالی'],
    oddCorrect: 'ابر پنبه‌ای',
    oddOthers: ['هزینه', 'منفعت', 'انتخاب'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی وقتی کم است، انتخاب سخت می‌شود؟',
    riddleCorrect: 'منبع',
    riddleOthers: ['سایه', 'نام درس', 'رنگ تخته'],
    factStem: 'هزینهٔ فرصت در کلاس پایهٔ {gradeLabel} یعنی چه؟',
    factCorrect: 'بهترین چیزی که از دست می‌دهی',
    factOthers: ['قیمت برچسب فقط', 'مالیات ابرها', 'وزن کیف'],
    sloganStem: 'شعار اقتصاد پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'با منبع کم، انتخاب هوشمند',
    sloganOthers: [
      'همه چیز رایگان و بی‌پایان است',
      'انتخاب لازم نیست',
      'قیمت را حدس بزن',
    ],
    trickStem:
      'اگر در پایهٔ {gradeLabel} دو هدیۀ خوب باشد و فقط یکی را بشود برداشت، چه مفهومی است؟',
    trickCorrect: 'هزینهٔ فرصت',
    trickOthers: ['گرانش زمین', 'فوتوسنتز', 'قافیه'],
  },
  {
    subject: 'psychology',
    topic: 'حال‌های رنگی',
    creature: 'آفتاب‌پرست احساسات',
    item: 'هیجان',
    item2: 'توجه',
    place: 'اتاق آرام ذهن',
    belongCorrect: 'نام‌گذاری احساس',
    belongOthers: ['انکار کامل حال', 'سرزنش بی‌وقفه', 'مقایسهٔ بی‌رحم'],
    oddCorrect: 'آچار لوله‌کشی',
    oddOthers: ['حافظه', 'توجه', 'هیجان'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی دیده نمی‌شود اما روی تصمیم اثر می‌گذارد؟',
    riddleCorrect: 'هیجان',
    riddleOthers: ['خط‌کش', 'گچ', 'زنگ'],
    factStem:
      'وقتی حواس در پایهٔ {gradeLabel} پرت است، نُویس چه پیشنهاد می‌کند؟',
    factCorrect: 'یک مکث و برگشت به کار',
    factOthers: ['سه کار همزمان', 'سرزنش طولانی', 'رها کردن خواب برای همیشه'],
    sloganStem: 'شعار روان‌شناسی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'حال را بشناس، بعد انتخاب کن',
    sloganOthers: [
      'احساس یعنی ضعف',
      'توجه لازم نیست',
      'همه باید یک حال داشته باشند',
    ],
    trickStem:
      'اگر کسی در پایهٔ {gradeLabel} عصبانی بود، کدام کار منطقی‌تر است؟',
    trickCorrect: 'نام حس را بگوید و کمی صبر کند',
    trickOthers: [
      'فوری تصمیم بزرگ بگیرد',
      'دیگران را سرزنش کند',
      'حس را انکار کند',
    ],
  },
  {
    subject: 'literary-sciences',
    topic: 'آرایه‌های رقصان',
    creature: 'بلبل وزن‌شناس',
    item: 'بیت',
    item2: 'آرایه',
    place: 'ایوان شعر نُویس',
    belongCorrect: 'وزن',
    belongOthers: ['آچار بکس', 'نمودار بورس', 'چرخ‌دنده'],
    oddCorrect: 'باتری قلمی',
    oddOthers: ['تشبیه', 'استعاره', 'جناس'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی کوتاه است اما دنیای بزرگی می‌سازد؟',
    riddleCorrect: 'بیت',
    riddleOthers: ['اتوبان', 'انبار', 'استادیوم'],
    factStem:
      'اگر در پایهٔ {gradeLabel} چیزی به چیز دیگر مانند شود، نامش چیست؟',
    factCorrect: 'تشبیه',
    factOthers: ['مالیات', 'شتاب', 'کانی'],
    sloganStem: 'شعار علوم ادبی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'صورت را ببین، خیال را هم بشنو',
    sloganOthers: ['آرایه یعنی تزئین بی‌معنی', 'وزن را حذف کن', 'فقط معنی لغت'],
    trickStem:
      'اگر در پایهٔ {gradeLabel} «چشم روزگار» آمد، نزدیک‌ترین آرایه کدام است؟',
    trickCorrect: 'تشخیص',
    trickOthers: ['استوکیومتری', 'گسل', 'عرض جغرافیایی'],
  },
  {
    subject: 'human-geography',
    topic: 'نقشهٔ خانهٔ ما',
    creature: 'کبوتر استان‌شناس',
    item: 'استان',
    item2: 'مرز',
    place: 'نقشهٔ ایران روی دیوار',
    belongCorrect: 'استان',
    belongOthers: ['کهکشان آندرومدا', 'قارهٔ نامرئی', 'اقیانوس خیالی کلاس'],
    oddCorrect: 'یخچال فریزر',
    oddOthers: ['شهر', 'روستا', 'استان'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی ایران را تکه‌تکهٔ اداری نشان می‌دهد؟',
    riddleCorrect: 'استان',
    riddleOthers: ['قفسه', 'زنگ', 'گچ'],
    factStem: 'جغرافیای ایران در کلاس پایهٔ {gradeLabel} از کجا شروع می‌شود؟',
    factCorrect: 'از جای زندگی خودمان روی نقشه',
    factOthers: [
      'از کرهٔ ماه',
      'از داستان جن و پری',
      'از پایتخت کشورهای دور فقط',
    ],
    sloganStem: 'شعار این درس در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'خانه را روی نقشه پیدا کن',
    sloganOthers: ['مرز را پاک کن', 'استان را فراموش کن', 'فقط کشورهای دور'],
    trickStem:
      'اگر دو شهر در پایهٔ {gradeLabel} آب‌وهوای متفاوت دارند، دلیل محتمل چیست؟',
    trickCorrect: 'جایگاه جغرافیایی متفاوت',
    trickOthers: ['رنگ پرچم مدرسه', 'نام معلم', 'ساعت زنگ تفریح'],
  },
  {
    subject: 'contemporary-history',
    topic: 'خبرهای دیروز نزدیک',
    creature: 'روزنامهٔ پرنده',
    item: 'رویداد',
    item2: 'منبع خبر',
    place: 'بایگانی معاصر نُویس',
    belongCorrect: 'گاه‌شمار معاصر',
    belongOthers: ['افسانهٔ اژدها', 'دستور پخت کیک', 'جدول ضرب'],
    oddCorrect: 'اسباب‌بازی کوکی',
    oddOthers: ['سند', 'عکس تاریخی', 'روایت شاهدان'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی دیروز نزدیک را از قصه جدا می‌کند؟',
    riddleCorrect: 'منبع قابل بررسی',
    riddleOthers: ['شایعه', 'حدس شبانه', 'جوک کلاس'],
    factStem: 'تاریخ معاصر در کلاس پایهٔ {gradeLabel} یعنی چه؟',
    factCorrect: 'رویدادهای نزدیک‌تر به امروز',
    factOthers: ['فقط عصر سنگ', 'فقط آینده', 'فقط درس ریاضی'],
    sloganStem: 'شعار این درس در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'خبر را با سند بخوان',
    sloganOthers: ['هر تیتر یعنی حقیقت', 'گذشته مهم نیست', 'منبع لازم نیست'],
    trickStem: 'اگر دو خبر در پایهٔ {gradeLabel} ضد هم بودند، چه کنیم؟',
    trickCorrect: 'زمان، مکان و منبع را چک کنیم',
    trickOthers: [
      'خبر هیجانی‌تر را بپذیریم',
      'هر دو را حذف کنیم',
      'بحث را قفل کنیم',
    ],
  },
  {
    subject: 'social-identity',
    topic: 'منِ جمع‌شده',
    creature: 'آینهٔ مهربان',
    item: 'نقش',
    item2: 'ارزش',
    place: 'حلقهٔ گفت‌وگوی کلاس',
    belongCorrect: 'هویت',
    belongOthers: ['شارژر خراب', 'لاستیک پنچر', 'کنسرو نخود'],
    oddCorrect: 'متهٔ برقی',
    oddOthers: ['خانواده', 'زبان', 'آداب'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی «من» را به «ما» وصل می‌کند؟',
    riddleCorrect: 'نقش‌ها و ارزش‌های مشترک',
    riddleOthers: ['رنگ کیف', 'شمارهٔ کفش', 'ساعت زنگ'],
    factStem: 'هویت اجتماعی در کلاس پایهٔ {gradeLabel} از نظر نُویس چیست؟',
    factCorrect: 'تصویری که در رابطه با دیگران شکل می‌گیرد',
    factOthers: ['فقط نمرهٔ ریاضی', 'فقط قد', 'فقط برند لباس'],
    sloganStem: 'شعار هویت اجتماعی پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'خودت باش، در جمع هم مسئول باش',
    sloganOthers: ['جمع را انکار کن', 'نقش یعنی تظاهر', 'ارزش‌ها بی‌اهمیت‌اند'],
    trickStem: 'اگر دو نقش در پایهٔ {gradeLabel} با هم تنش داشتند، چه کنیم؟',
    trickCorrect: 'هر دو را بشناسیم و تعادل پیدا کنیم',
    trickOthers: ['یکی را کاملاً پاک کنیم', 'قهر کنیم', 'نقش را انکار کنیم'],
  },
  {
    subject: 'discrete-math',
    topic: 'شمارش‌های جزیره‌ای',
    creature: 'پنگوئن گراف‌کش',
    item: 'رأس',
    item2: 'یال',
    place: 'جزیرهٔ گراف',
    belongCorrect: 'گراف',
    belongOthers: ['سوپ جو', 'ابر کومه‌ای', 'فرش پرنده'],
    oddCorrect: 'کیک تولد',
    oddOthers: ['مجموعه', 'ترتیب', 'شمارش'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی نقطه را به نقطه وصل می‌کند؟',
    riddleCorrect: 'یال',
    riddleOthers: ['مه', 'عطر', 'سایه'],
    factStem:
      'اگر در پایهٔ {gradeLabel} دو مجموعه هیچ عضو مشترکی نداشته باشند، چه می‌گوییم؟',
    factCorrect: 'تهی‌اشتراک‌اند',
    factOthers: ['مساوی‌اند', 'نامتناهی‌اند', 'منفی‌اند'],
    sloganStem: 'شعار ریاضیات گسسته پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'شمارش دقیق، مسیر روشن',
    sloganOthers: ['تقریب کافی است همیشه', 'رأس را پاک کن', 'ترتیب مهم نیست'],
    trickStem:
      'اگر از A به B دو مسیر باشد در پایهٔ {gradeLabel}، گراف چه می‌گوید؟',
    trickCorrect: 'بیش از یک راه بین دو رأس هست',
    trickOthers: ['حتماً هیچ راهی نیست', 'رأس‌ها حذف شده‌اند', 'یال یعنی ضرب'],
  },
  {
    subject: 'geometry',
    topic: 'شکل‌های فراری',
    creature: 'مثلث پرنده',
    item: 'زاویه',
    item2: 'ضلع',
    place: 'صفحهٔ شطرنجی',
    belongCorrect: 'مثلث',
    belongOthers: ['ملودی', 'ادویه', 'ابریشم'],
    oddCorrect: 'ساعت شنی شکلاتی',
    oddOthers: ['نقطه', 'خط', 'صفحه'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی سه ضلع دارد و هرگز چهارپا نیست؟',
    riddleCorrect: 'مثلث',
    riddleOthers: ['مربع', 'دایره', 'خط'],
    factStem:
      'مجموع زاویه‌های داخلی مثلث در کلاس پایهٔ {gradeLabel} چند درجه است؟',
    factCorrect: '۱۸۰',
    factOthers: ['۹۰', '۳۶۰', '۰'],
    sloganStem: 'شعار هندسه پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'شکل را بکش تا بفهمی',
    sloganOthers: [
      'تصور کافی است بدون شکل',
      'زاویه را حدس بزن',
      'ضلع را پاک کن',
    ],
    trickStem: 'اگر هر سه ضلع در پایهٔ {gradeLabel} برابر باشند، مثلث چیست؟',
    trickCorrect: 'متساوی‌الاضلاع',
    trickOthers: ['قائم‌الزاویهٔ حتماً', 'دایره', 'خط موازی'],
  },
  {
    subject: 'calculus',
    topic: 'شیب‌های سرسره‌ای',
    creature: 'موش مشتق‌گیر',
    item: 'شیب',
    item2: 'حد',
    place: 'سرسرهٔ نمودار',
    belongCorrect: 'مشتق',
    belongOthers: ['سماور', 'گلیم', 'بلیت اتوبوس'],
    oddCorrect: 'قاشق چوبی',
    oddOthers: ['حد', 'پیوستگی', 'مشتق'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی شیب خط مماس را می‌گوید؟',
    riddleCorrect: 'مشتق',
    riddleOthers: ['مساحت کلاس', 'رنگ نمودار', 'نام محور'],
    factStem: 'اگر نمودار در پایهٔ {gradeLabel} خط افقی باشد، مشتق چیست؟',
    factCorrect: 'صفر',
    factOthers: ['بی‌نهایت', 'همان مقدار y', 'منفی یک همیشه'],
    sloganStem: 'شعار حسابان پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'تغییر را اندازه بگیر',
    sloganOthers: ['نمودار را دور بینداز', 'حد لازم نیست', 'شیب یعنی ارتفاع'],
    trickStem:
      'اگر در پایهٔ {gradeLabel} به یک نقطه نزدیک شویم اما نرسیم، از چه حرف می‌زنیم؟',
    trickCorrect: 'حد',
    trickOthers: ['مساحت مثلث', 'قافیه', 'گسل'],
  },
  {
    subject: 'statistics',
    topic: 'داده‌های شیطان‌بلا',
    creature: 'جغد میانگین',
    item: 'داده',
    item2: 'میانگین',
    place: 'جدول فراوانی',
    belongCorrect: 'نمونه',
    belongOthers: ['افسانهٔ اژدها', 'دستور کیک', 'ملودی'],
    oddCorrect: 'گیتار',
    oddOthers: ['میانگین', 'میانه', 'نما'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی وسط داده‌های مرتب نشسته است؟',
    riddleCorrect: 'میانه',
    riddleOthers: ['زنگ مدرسه', 'گچ', 'پنجره'],
    factStem: 'میانگین در کلاس پایهٔ {gradeLabel} یعنی چه؟',
    factCorrect: 'جمع داده‌ها تقسیم بر تعداد',
    factOthers: ['بزرگ‌ترین داده', 'اولین داده', 'دادهٔ تصادفی'],
    sloganStem: 'شعار آمار پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'قبل از نتیجه، داده را ببین',
    sloganOthers: ['یک عدد کافی است همیشه', 'نمودار ممنوع', 'نمونه یعنی همه'],
    trickStem:
      'اگر یک داده در پایهٔ {gradeLabel} خیلی پرت باشد، روی کدام شاخص بیشتر اثر می‌گذارد؟',
    trickCorrect: 'میانگین',
    trickOthers: ['رنگ نمودار', 'نام درس', 'ساعت کلاس'],
  },
  {
    subject: 'islamic-history',
    topic: 'روایت‌های روشن',
    creature: 'قاصدک گاه‌شمار',
    item: 'روایت',
    item2: 'گاه‌شمار',
    place: 'حلقهٔ قصهٔ تاریخ',
    belongCorrect: 'گاه‌شمار',
    belongOthers: ['جدول ضرب', 'دستور کیک', 'نقشهٔ گنج دزدان'],
    oddCorrect: 'توپ بسکتبال',
    oddOthers: ['منبع', 'رویداد', 'زمینه'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی ترتیب رخدادها را نگه می‌دارد؟',
    riddleCorrect: 'گاه‌شمار',
    riddleOthers: ['پاک‌کن', 'زنگ', 'کیف'],
    factStem: 'در این درس پایهٔ {gradeLabel} نُویس اول دنبال چیست؟',
    factCorrect: 'ترتیب رویداد و زمینه',
    factOthers: ['جوک کلاس', 'نمرهٔ ورزش', 'رنگ نقشه'],
    sloganStem: 'شعار تاریخ اسلام پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'با احترام بخوان، با دقت بپرس',
    sloganOthers: ['جزئیات را حذف کن', 'منبع مهم نیست', 'فقط نام‌ها را حفظ کن'],
    trickStem: 'اگر دو تاریخ در پایهٔ {gradeLabel} نزدیک هم بودند، چه کنیم؟',
    trickCorrect: 'زمینه و ترتیب را جداگانه بررسی کنیم',
    trickOthers: ['یکی را پاک کنیم', 'هر دو را یکی کنیم', 'درس را عوض کنیم'],
  },
  {
    subject: 'arabic-specialized',
    topic: 'صرف‌های مسافر',
    creature: 'قلم نیِ دقیق',
    item: 'وزن',
    item2: 'ریشه',
    place: 'دفتر صرف و نحو',
    belongCorrect: 'ریشه',
    belongOthers: ['باتری', 'تایر', 'سوپ'],
    oddCorrect: 'یخچال',
    oddOthers: ['فعل', 'فاعل', 'مفعول'],
    riddleStem:
      'در پایهٔ {gradeLabel} چه چیزی سه حرفی است و خانواده‌ای از کلمه‌ها می‌سازد؟',
    riddleCorrect: 'ریشه',
    riddleOthers: ['میز', 'زنگ', 'پنجره'],
    factStem: 'در عربی تخصصی پایهٔ {gradeLabel} دقت نُویس روی چیست؟',
    factCorrect: 'وزن و نقش کلمه',
    factOthers: ['رنگ جلد', 'تعداد صفحات فقط', 'ساعت زنگ'],
    sloganStem: 'شعار این درس در پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'ریشه را پیدا کن تا معنی روشن شود',
    sloganOthers: ['وزن را نادیده بگیر', 'نقش لازم نیست', 'فقط ترجمهٔ تند'],
    trickStem:
      'اگر دو کلمه در پایهٔ {gradeLabel} هم‌خانواده باشند، چه اشتراکی دارند؟',
    trickCorrect: 'ریشه',
    trickOthers: ['رنگ جوهر', 'اندازهٔ خط', 'شمارهٔ صفحه'],
  },
  {
    subject: 'jurisprudence',
    topic: 'پرسش‌های مسئولانه',
    creature: 'چراغ مطالعهٔ آرام',
    item: 'مسئله',
    item2: 'دلیل',
    place: 'حلقهٔ پرسش مؤدبانه',
    belongCorrect: 'پرسش با ادب',
    belongOthers: ['مسخره کردن سؤال', 'قطع سخن بی‌دلیل', 'قهر با کلاس'],
    oddCorrect: 'توپ گلی',
    oddOthers: ['نیت', 'عمل', 'مسئولیت'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی قبل از عمل می‌آید و جهت می‌دهد؟',
    riddleCorrect: 'نیت',
    riddleOthers: ['زنگ تفریح', 'کیف', 'گچ'],
    factStem: 'در این زنگ پایهٔ {gradeLabel} نُویس چه تمرینی می‌کند؟',
    factCorrect: 'پرسیدن دلیل کارها با احترام',
    factOthers: [
      'حکم صادر کردن برای همه بی‌شنیدن',
      'بستن بحث',
      'شوخی با پرسش دیگران',
    ],
    sloganStem: 'شعار درس عقاید و احکام پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'بپرس، بفهم، مسئول باش',
    sloganOthers: ['بدون فهم تکرار کن', 'دلیل لازم نیست', 'پرسش بی‌ادبی است'],
    trickStem: 'اگر مسئله‌ای در پایهٔ {gradeLabel} مبهم بود، چه کنیم؟',
    trickCorrect: 'سؤال دقیق بپرسیم و دلیل بخواهیم',
    trickOthers: [
      'حدس بزنیم و تمام',
      'موضوع را عوض کنیم',
      'دیگران را سرزنش کنیم',
    ],
  },
  {
    subject: 'ethics',
    topic: 'رفتارهای روشن',
    creature: 'فانوس ادب',
    item: 'رفتار',
    item2: 'نیت',
    place: 'کلاس مهربانی عملی',
    belongCorrect: 'امانت',
    belongOthers: ['مسخره کردن', 'پیمان‌شکنی', 'بی‌احترامی'],
    oddCorrect: 'ظلم',
    oddOthers: ['صدق', 'ادب', 'انصاف'],
    riddleStem: 'در پایهٔ {gradeLabel} چه چیزی اگر شکست، درست کردنش سخت است؟',
    riddleCorrect: 'اعتماد',
    riddleOthers: ['مداد', 'برگه', 'پاک‌کن'],
    factStem: 'اخلاق در کلاس نُویس پایهٔ {gradeLabel} یعنی چه؟',
    factCorrect: 'رفتار مسئولانه با دیگران',
    factOthers: [
      'فقط حرف زیبا بدون عمل',
      'برنده شدن به هر قیمت',
      'سکوت همیشگی',
    ],
    sloganStem: 'شعار اخلاق پایهٔ {gradeLabel} کدام است؟',
    sloganCorrect: 'همان‌طور رفتار کن که دوست داری با تو رفتار شود',
    sloganOthers: [
      'فقط اگر کسی ببیند',
      'قوی‌تر همیشه حق دارد',
      'قول لازم نیست',
    ],
    trickStem: 'اگر اشتباهی در پایهٔ {gradeLabel} رخ داد، کار اخلاقی چیست؟',
    trickCorrect: 'عذرخواهی و جبران',
    trickOthers: [
      'انکار کامل',
      'تقصیر را گردن میز انداختن',
      'فراموش کردن بدون جبران',
    ],
  },
];

function toFaDigits(value: number): string {
  return String(value).replace(
    /[0-9]/g,
    (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)],
  );
}

function withChoices(
  subject: string,
  topic: string,
  difficulty: QuestionDifficulty,
  stem: string,
  correct: string,
  wrongs: [string, string, string],
  slot: number,
): FunQuestionTemplate {
  const arranged: [string, string, string, string] = ['', '', '', ''];
  arranged[slot] = correct;
  let index = 0;
  for (let i = 0; i < 4; i += 1) {
    if (i !== slot) {
      arranged[i] = wrongs[index]!;
      index += 1;
    }
  }
  return {
    type: 'multiple_choice',
    difficulty,
    subject,
    topic,
    stem,
    choices: [
      { key: 'a', text: arranged[0] },
      { key: 'b', text: arranged[1] },
      { key: 'c', text: arranged[2] },
      { key: 'd', text: arranged[3] },
    ],
    correctKey: KEYS[slot],
  };
}

export function buildFunQuestionTemplates(): FunQuestionTemplate[] {
  const seen = new Set(FLAVORS.map((item) => item.subject));
  if (seen.size !== FLAVORS.length) {
    throw new Error('fun question flavors have duplicate subjects');
  }
  for (const id of SUBJECT_IDS) {
    if (!seen.has(id)) {
      throw new Error(`missing fun question flavor for subject ${id}`);
    }
  }

  const questions: FunQuestionTemplate[] = [];
  for (const flavor of FLAVORS) {
    const rows: Array<{
      stem: string;
      correct: string;
      wrongs: [string, string, string];
    }> = [
      {
        stem: `در پایهٔ {gradeLabel}، ${flavor.creature} {n1} ${flavor.item} داشت و {n2} ${flavor.item} دیگر گرفت. حالا چند ${flavor.item} دارد؟`,
        correct: '{sum}',
        wrongs: ['{n1}', '{n2}', '{prod}'],
      },
      {
        stem: `زنگ پایهٔ {gradeLabel} بود که ${flavor.creature} {n1} ${flavor.item} داشت و {n2} تا را داد. چند ${flavor.item} ماند؟`,
        correct: '{remain}',
        wrongs: ['{sum}', '{n1}', '{n2}'],
      },
      {
        stem: `در کلاس پایهٔ {gradeLabel} کدام گزینه به این درس می‌خورد؟`,
        correct: flavor.belongCorrect,
        wrongs: flavor.belongOthers,
      },
      {
        stem: `روی میز ${flavor.place} در پایهٔ {gradeLabel}، {n1} ${flavor.item} و {n2} ${flavor.item2} است. روی هم چند چیز است؟`,
        correct: '{sum}',
        wrongs: ['{quad}', '{n1}', '{prod}'],
      },
      {
        stem: `در پایهٔ {gradeLabel} کدام گزینه با بقیه هم‌خانواده نیست؟`,
        correct: flavor.oddCorrect,
        wrongs: flavor.oddOthers,
      },
      {
        stem: `${flavor.creature} برای این درس در پایهٔ {gradeLabel} معمولاً کجا می‌رود؟`,
        correct: flavor.place,
        wrongs: ['سطح ماه', 'داخل کتری', 'قطار نامرئی'],
      },
      {
        stem: `اگر ${flavor.creature} در پایهٔ {gradeLabel} {n1} بستهٔ ۴ تایی ${flavor.item} بخرد، چند ${flavor.item} دارد؟`,
        correct: '{quad}',
        wrongs: ['{n1}', '{sum}', '{prod}'],
      },
      {
        stem: `${flavor.creature} اول {n2} ${flavor.item} داشت؛ حالا در پایهٔ {gradeLabel} {n1} تا دارد. چند تا اضافه کرده است؟`,
        correct: '{added}',
        wrongs: ['{n1}', '{n2}', '{sum}'],
      },
      {
        stem: flavor.riddleStem,
        correct: flavor.riddleCorrect,
        wrongs: flavor.riddleOthers,
      },
      {
        stem: flavor.factStem,
        correct: flavor.factCorrect,
        wrongs: flavor.factOthers,
      },
      {
        stem: flavor.sloganStem,
        correct: flavor.sloganCorrect,
        wrongs: flavor.sloganOthers,
      },
      {
        stem: flavor.trickStem,
        correct: flavor.trickCorrect,
        wrongs: flavor.trickOthers,
      },
    ];

    rows.forEach((row, index) => {
      questions.push(
        withChoices(
          flavor.subject,
          flavor.topic,
          DIFFICULTIES[index],
          row.stem,
          row.correct,
          row.wrongs,
          index % 4,
        ),
      );
    });
  }
  return questions;
}

export function buildFunQuestionBankFile(): FunQuestionBankFile {
  return {
    source: FUN_QUESTION_SOURCE,
    questions: buildFunQuestionTemplates(),
  };
}

export function interpolateFunText(text: string, grade: number): string {
  if (
    !FUN_QUESTION_GRADES.includes(grade as (typeof FUN_QUESTION_GRADES)[number])
  ) {
    throw new Error(`invalid grade ${grade}`);
  }
  const n1 = grade + 3;
  const n2 = 2;
  const vars: Array<[string, string]> = [
    [
      '{gradeLabel}',
      GRADE_LABELS_FA[grade as (typeof FUN_QUESTION_GRADES)[number]],
    ],
    ['{n1}', toFaDigits(n1)],
    ['{n2}', toFaDigits(n2)],
    ['{sum}', toFaDigits(n1 + n2)],
    ['{prod}', toFaDigits(n1 * n2)],
    ['{quad}', toFaDigits(n1 * 4)],
    ['{remain}', toFaDigits(n1 - n2)],
    ['{added}', toFaDigits(n1 - n2)],
    ['{grade}', toFaDigits(grade)],
  ];
  let result = text;
  for (const [token, value] of vars) {
    result = result.replaceAll(token, value);
  }
  return result;
}

export function expandFunQuestionBank(
  file: FunQuestionBankFile,
): ExpandedFunQuestion[] {
  const expanded: ExpandedFunQuestion[] = [];
  for (const grade of FUN_QUESTION_GRADES) {
    for (const question of file.questions) {
      expanded.push({
        ...question,
        grade,
        source: file.source,
        stem: interpolateFunText(question.stem, grade),
        choices: question.choices.map((choice) => ({
          key: choice.key,
          text: interpolateFunText(choice.text, grade),
        })),
      });
    }
  }
  return expanded;
}

export function assertFunQuestionBankCoverage(file: FunQuestionBankFile): void {
  if (file.source !== FUN_QUESTION_SOURCE) {
    throw new Error('fun question bank source is invalid');
  }
  if (!Array.isArray(file.questions) || file.questions.length === 0) {
    throw new Error('fun question bank is empty');
  }

  const bySubject = new Map<string, FunQuestionTemplate[]>();
  for (const question of file.questions) {
    if (question.type !== 'multiple_choice') {
      throw new Error(`question is not multiple choice: ${question.stem}`);
    }
    if (!isSubjectId(question.subject)) {
      throw new Error(`unknown subject ${question.subject}`);
    }
    if (!isQuestionDifficulty(question.difficulty)) {
      throw new Error(`invalid difficulty for ${question.subject}`);
    }
    if (!question.stem.includes('{gradeLabel}')) {
      throw new Error(`stem missing {gradeLabel}: ${question.stem}`);
    }
    const keys = question.choices.map((choice) => choice.key);
    if (
      !question.choices.some((choice) => choice.key === question.correctKey)
    ) {
      throw new Error(`correct key missing in ${question.subject}`);
    }
    if (new Set(keys).size !== question.choices.length) {
      throw new Error(`duplicate choice keys in ${question.subject}`);
    }
    const list = bySubject.get(question.subject) ?? [];
    list.push(question);
    bySubject.set(question.subject, list);
  }

  for (const id of SUBJECT_IDS) {
    const count = bySubject.get(id)?.length ?? 0;
    if (count < FUN_QUESTIONS_PER_SLOT) {
      throw new Error(
        `subject ${id} has ${count} fun questions; need ${FUN_QUESTIONS_PER_SLOT}`,
      );
    }
  }
}
