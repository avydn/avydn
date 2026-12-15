# مشخصات پیاده‌سازی — آزمون‌ساز هوشمند (Exam Builder)

**محصول:** Novis  
**منبع الزام:** `edusmart-prd.md` (F-EX-001…005)، `edusmart-mvp.md` §۳.۳، `edusmart-roadmap.md` اسپرینت ۱۱–۱۲، `edusmart-backend-architecture.md` §۵.۹ و §۶.۳  
**درخواست محصول:** ساخت آزمون برای دانش‌آموز، ولی، معلم و مدیر مدرسه؛ محدودیت ساخت برای دانش‌آموز و ولی؛ انتخاب از بانک سوال با انواع مختلف  
**وضعیت این سند:** قرارداد اجرایی برای اولین نسخهٔ آزمون‌ساز (بدون برگزاری آنلاین)

---

## ۱. محدوده نسخهٔ فعلی

### داخل محدوده (اسکوپ ۱.۲ — سازنده)

| شناسه | قابلیت |
|---|---|
| F-EX-001 | ساخت آزمون چندگزینه‌ای بر اساس پایه / درس / مبحث |
| F-EX-002 | پشتیبانی سوال تشریحی (+ راهنمای نمره‌دهی در بانک) |
| F-EX-003 | سطح دشواری: آسان، متوسط، دشوار، کنکوری |
| F-EX-005 | بانک سوال با منبع کنکور / نهایی / تألیفی (نمونهٔ seed؛ کل ۱۳۸۰–۱۴۰۴ بعداً) |
| — | مرور و فیلتر بانک سوال و انتخاب دستی سوالات |
| — | تولید خودکار آزمون با تعداد مشخص از بانک فیلترشده |
| — | آرشیو آزمون‌های ساخته‌شدهٔ کاربر |
| — | سهمیه ماهانهٔ ساخت برای دانش‌آموز و ولی |
| — | خروجی PDF سادهٔ آزمون (جایگزین اولیهٔ F-EX-004) |

### خارج از محدوده (عمداً بعداً)

| شناسه | دلیل |
|---|---|
| F-EX-006…008 | برگزاری آنلاین، تایمر، ضدتقلب، تصحیح خودکار — اسکوپ ۳ / اسپرینت ۱۷ |
| Word کامل | بعد از تثبیت PDF؛ در اسپرینت ۱۲ کامل‌تر می‌شود |
| کلاس واقعی / تخصیص به دانش‌آموزان مدرسه | نیاز به `schools` / `classrooms` |
| تولید سوال با LLM | نسخهٔ فعلی فقط از بانک؛ AI generation فاز بعد |

---

## ۲. نقش‌ها و دسترسی

| نقش | ساخت آزمون | سهمیه | مشاهده بانک | یادداشت |
|---|---|---|---|---|
| `student` | بله — برای خودش | محدود (ماهانه) | بله | فیلتر پیشنهادی بر اساس پایهٔ پروفایل |
| `parent` | بله — برای فرزند لینک‌شده | محدود (ماهانه، روی حساب ولی) | بله | `studentId` اجباری در create |
| `teacher` | بله — آرشیو شخصی معلم | نامحدود | بله | ثبت‌نام نقش معلم فعال می‌شود |
| `school_admin` | بله — آرشیو شخصی مدیر | نامحدود | بله | ثبت‌نام نقش مدیر فعال می‌شود |
| `platform_admin` | بله | نامحدود | بله | مسیر محصولی جدا لازم نیست |

پروفایل معلم / مدیر در این نسخه فقط با `fullName` کامل محسوب می‌شود (بدون onboarding پایه/رشته). جداول `teachers` / `schools` هنوز ساخته نمی‌شوند.

---

## ۳. سهمیه ساخت آزمون (دانش‌آموز و ولی)

الگوی مشابه سهمیه چت (`usage_quotas` روزانه)، ولی **ماهانه** و فقط برای نقش‌های محدود:

| وضعیت entitlement | سقف ساخت آزمون / ماه تقویم تهران |
|---|---|
| پلن رایگان (`free`) | ۳ |
| پلن دانش‌آموز پرداخت‌شده | ۲۰ |
| `teacher` / `school_admin` / `platform_admin` | بدون سقف |

- شمارش روی `creatorUserId` است (ولی سهمیهٔ خودش را مصرف می‌کند، نه فرزند).
- ماه = `YYYY-MM` با تقویم `Asia/Tehran`.
- خطای تمام شدن سهمیه: کد `EXAM_QUOTA` → HTTP ۴۲۹.
- ولی بدون اشتراک فعال فرزند همچنان سقف رایگان دارد (۳/ماه).

جدول: `exam_creation_quotas` با کلید مرکب `(user_id, month)`.

---

## ۴. مدل داده

### ۴.۱ `question_bank_items`

| فیلد | نوع | توضیح |
|---|---|---|
| `id` | UUID | PK |
| `type` | enum | `multiple_choice` \| `essay` |
| `difficulty` | enum | `easy` \| `medium` \| `hard` \| `konkoor` |
| `grade` | Int 1–12 | پایه |
| `subject` | String | شناسه درس (همان curriculum) |
| `topic` | String | مبحث / فصل کوتاه |
| `stem` | Text | صورت سوال |
| `choices_json` | Json? | برای تست: آرایهٔ `{ key, text }` |
| `correct_key` | String? | کلید جواب صحیح (فقط تست؛ در PDF معلم) |
| `essay_rubric` | Text? | راهنمای نمره‌دهی تشریحی |
| `source` | String | مثلاً `konkoor-1402`، `final-1401`، `authored` |
| `year` | Int? | سال شمسی منبع |
| `is_active` | Boolean | پیش‌فرض true |
| `created_at` / `updated_at` | DateTime | |

ایندکس: `(subject, grade, difficulty)`, `(type)`, `(topic)`.

### ۴.۲ `exams`

| فیلد | نوع | توضیح |
|---|---|---|
| `id` | UUID | PK |
| `creator_user_id` | UUID | FK → users |
| `owner_student_id` | UUID? | برای دانش‌آموز/ولی؛ null برای معلم/مدیر |
| `title` | String | عنوان |
| `grade` | Int | پایهٔ آزمون |
| `subject` | String | درس |
| `topic` | String? | مبحث اختیاری |
| `difficulty` | enum? | اگر ساخت فیلتری یک سطح باشد |
| `status` | enum | `draft` \| `ready` \| `archived` |
| `question_count` | Int | denormalized |
| `created_at` / `updated_at` | DateTime | |

### ۴.۳ `exam_questions`

| فیلد | نوع |
|---|---|
| `id` | UUID |
| `exam_id` | UUID |
| `question_id` | UUID |
| `sort_order` | Int |
| `points` | Int پیش‌فرض ۱ |

`@@unique([exam_id, question_id])`

### ۴.۴ `exam_creation_quotas`

| فیلد | نوع |
|---|---|
| `user_id` | UUID |
| `month` | String (`YYYY-MM`) |
| `exams_created` | Int |
| `exams_limit` | Int |
| `updated_at` | DateTime |

`@@id([user_id, month])`

---

## ۵. قرارداد API (`/api/v1`)

همهٔ مسیرها با Bearer JWT.

### بانک سوال

```
GET /question-bank
  ?grade=&subject=&topic=&difficulty=&type=&q=&page=&pageSize=
→ { items: QuestionBankItem[], total, page, pageSize }

GET /question-bank/topics?grade=&subject=
→ { topics: string[] }
```

پاسخ آیتم بانک **برای دانش‌آموز/ولی** فیلد `correctKey` را برنمی‌گرداند (جلوگیری از لو رفتن جواب هنگام تمرین ساخت). معلم/مدیر کلید را می‌بینند.

### آزمون‌ها

```
GET    /exams                      # آرشیو سازنده (+ studentId برای ولی)
GET    /exams/quota                # { month, used, limit, unlimited }
POST   /exams                      # ساخت با لیست questionIds
POST   /exams/generate             # انتخاب تصادفی از فیلتر بانک
GET    /exams/:id                  # جزئیات + سوالات
PATCH  /exams/:id                  # عنوان / وضعیت / ترتیب
DELETE /exams/:id
GET    /exams/:id/pdf              # application/pdf
```

### بدنهٔ `POST /exams`

```json
{
  "title": "آزمون فصل ۳ ریاضی",
  "grade": 9,
  "subject": "math",
  "topic": "معادله درجه دو",
  "difficulty": "medium",
  "questionIds": ["…", "…"],
  "studentId": "…",
  "includeAnswerKey": false
}
```

قوانین:

- حداقل ۱ و حداکثر ۵۰ سوال در یک آزمون
- همهٔ `questionIds` باید در بانک فعال باشند
- دانش‌آموز: `ownerStudentId = self`؛ `studentId` اگر بیاید باید خودش باشد
- ولی: `studentId` الزامی و لینک‌شده
- معلم/مدیر: `ownerStudentId = null`

### بدنهٔ `POST /exams/generate`

```json
{
  "title": "آزمون ۲۰ سوالی فصل ۳",
  "grade": 9,
  "subject": "math",
  "topic": "معادله درجه دو",
  "difficulty": "medium",
  "types": ["multiple_choice"],
  "count": 20,
  "studentId": "…"
}
```

اگر تعداد موجود در بانک کمتر از `count` باشد → `VALIDATION`.

---

## ۶. ماژول بک‌اند

مسیر: `backend/src/modules/exam/` با الگوی Workspace:

```
exam/
  exam.module.ts
  exam.controller.ts
  question-bank.controller.ts
  exam.exception-filter.ts
  application/
    exam.facade.ts
    list-question-bank.use-case.ts
    list-topics.use-case.ts
    create-exam.use-case.ts
    generate-exam.use-case.ts
    list-exams.use-case.ts
    get-exam.use-case.ts
    update-exam.use-case.ts
    delete-exam.use-case.ts
    get-exam-quota.use-case.ts
    export-exam-pdf.use-case.ts
    resolve-exam-owner.ts
    consume-exam-quota.ts
  domain/
    exam.ts
    question.ts
    exam.errors.ts
    exam-quota.ts
  dto/
  infrastructure/persistence/
  testing/
```

وابستگی‌ها: `ProfileModule` (لینک ولی)، `BillingModule` (تشخیص پلن برای سقف دانش‌آموز/ولی).

ثبت در `AppModule`.

---

## ۷. Seed بانک سوال

فایل: `backend/prisma/seed-question-bank.ts` + اسکریپت `prisma:seed:questions`.

حداقل پوشش نمونه:

- دروس: `math`, `science`, `physics`, `persian`
- پایه‌ها: ۷، ۸، ۹، ۱۰، ۱۱، ۱۲
- انواع: چندگزینه‌ای و تشریحی
- سطوح: هر چهار سطح دشواری
- منابع نمونه: `authored`, `final-1402`, `konkoor-1402`

حدود ۴۰–۶۰ سوال برای تست جریان UI کافی است؛ گسترش کنکور ۱۳۸۰–۱۴۰۴ کار محتوایی جداست.

---

## ۸. هویت و فرانت — نقش معلم / مدیر

1. `RegisterDto` و `IdentityFacade.register` نقش‌های `teacher` و `school_admin` را بپذیرند (بدون shell دانش‌آموز/ولی).
2. فرانت: `UserRole` گسترش یابد؛ `RoleToggle` چهار گزینه؛ `mapApiProfileToUser` نقش را درست نگاشت کند.
3. `AuthGuard` / تکمیل پروفایل: معلم و مدیر بلافاصله `completed = true`.
4. ناوبری `AppShell`: لینک «آزمون‌ساز» برای همهٔ نقش‌های واردشده با پروفایل کامل.

---

## ۹. UI فرانت

مسیرها:

- `/exams` — لیست آرشیو + سهمیه + دکمه ساخت
- `/exams/new` — ویزارد ساخت
- `/exams/[id]` — جزئیات / دانلود PDF

ویزارد ساخت (دو حالت):

1. **تولید خودکار:** پایه، درس، مبحث، سطح، نوع(ها)، تعداد → `POST /exams/generate`
2. **انتخاب از بانک:** فیلترها → لیست سوالات بانک → چک‌باکس → `POST /exams`

ولی: انتخاب فرزند (مشابه تسک‌ها).  
نمایش صورت سوال؛ برای دانش‌آموز/ولی بدون کلید جواب در UI لیست بانک.

طراحی: همان `DashboardPage` / `DashboardPanel` / teal design system.

---

## ۱۰. تست و پذیرش

### بک‌اند

- واحد: اعتبارسنجی domain، سهمیه (رایگان ۳، پرداخت‌شده ۲۰، معلم نامحدود)
- HTTP: لیست بانک، generate، create، ممنوعیت ولی بدون لینک، ۴۲۹ سهمیه

### پذیرش دستی

1. دانش‌آموز رایگان حداکثر ۳ آزمون در ماه بسازد؛ چهارمی ۴۲۹ بدهد.
2. فیلتر بانک بر اساس درس/سطح کار کند و انواع مختلف دیده شوند.
3. معلم بدون سقف بسازد و PDF بگیرد.
4. ولی فقط برای فرزند لینک‌شده بسازد.

---

## ۱۱. ترتیب اجرا

1. Prisma enums/models + migration + seed
2. Domain + repositories + use-cases + controllers + tests
3. گسترش ثبت‌نام نقش‌ها
4. فرانت API + صفحات + ناوبری
5. Verify build / تست / مرورگر

### دستورهای محلی پس از pull

```bash
cd backend
# اگر src/generated/prisma قدیمی قفل شده باشد، کلاینت در src/generated/prisma-client تولید می‌شود
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed:questions
npm test -- --testPathPattern=modules/exam
```

```bash
cd frontend
npm run dev
# مسیرها: /exams · /exams/new · /exams/:id
```

---

## ۱۲. تصمیم‌های صریح (جایی که PRD عدد نداده)

| موضوع | تصمیم نسخهٔ ۱ |
|---|---|
| سهمیه دانش‌آموز/ولی | ۳ رایگان / ۲۰ پولی در ماه تهران |
| سقف سوال در یک آزمون | ۵۰ |
| کلید جواب برای دانش‌آموز/ولی در API بانک | مخفی |
| Word | بعداً؛ الان PDF با PDFKit |
| تولید سوال AI | خارج از محدوده |
| آزمون آنلاین | خارج از محدوده |
