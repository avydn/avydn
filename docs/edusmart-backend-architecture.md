# معماری بک‌اند پلتفرم Novis

**نسخه:** ۱.۰  
**تاریخ:** مرداد ۱۴۰۵  
**وضعیت:** پیشنهاد معماری برای تأیید  
**مخاطبان:** تیم توسعه، Tech Lead، DevOps  
**هم‌راستا با:** `edusmart-mvp.md` · `edusmart-prd.md` · `edusmart-roadmap.md`

---

## ۱. خلاصه پیشنهاد

برای بک‌اند Novis پیشنهاد می‌شود:

| تصمیم | انتخاب |
|---|---|
| زبان اصلی | **TypeScript** (هم‌زبان با فرانت Next.js) |
| فریم‌ورک | **NestJS** روی **Fastify** |
| سبک معماری | **Modular Monolith → Microservices-lite → Microservices** |
| دیتابیس اصلی | **PostgreSQL** |
| کش / صف / Session | **Redis** + **BullMQ** |
| فایل و رسانه | **MinIO** (S3-compatible) |
| ORM | **Prisma** |
| قرارداد API | **OpenAPI / Swagger** + قراردادهای تایپ‌شده مشترک |
| استقرار اسکوپ ۱ | یک deployable واحد با ماژول‌های جدا |
| استقرار اسکوپ ۳+ | استخراج سرویس‌های پربار به سرویس مستقل |

### چرا میکروسرویس کامل از روز اول توصیه نمی‌شود؟

مستندات فعلی (MVP و Roadmap) صراحتاً مسیر **Monolith → Microservices-lite** را برای فاز ۱ تعریف کرده‌اند. تیم اسکوپ ۱ حدود ۳–۴ نفر است. میکروسرویس کامل در این مقیاس هزینه عملیاتی (شبکه، دیپلوی، مشاهده‌پذیری، تراکنش‌های توزیع‌شده) را بدون سود متناسب افزایش می‌دهد.

پیشنهاد ما: **Modular Monolith با مرزهای Bounded Context واضح** که از نظر کد شبیه میکروسرویس است، اما تا اسکوپ ۲/۳ به‌صورت یک فرآیند اجرا می‌شود. وقتی ترافیک، تیم یا نیاز مقیاس‌پذیری توجیه کرد، همان ماژول‌ها بدون بازنویسی به سرویس جدا تبدیل می‌شوند.

این همان «معماری میکروسرویس‌پسند» است — بدون پرداخت هزینه زودهنگام میکروسرویس.

---

## ۲. اهداف معماری

معماری باید این اهداف را از PRD پوشش دهد:

| هدف | معیار |
|---|---|
| عملکرد | میانگین پاسخ API زیر ۲۰۰ms؛ AI Tutor زیر ۳s با streaming |
| مقیاس | ۵۰۰ همزمان در اسکوپ ۱ → ۱۰٬۰۰۰ در اسکوپ ۳ |
| امنیت | JWT + Refresh، RBAC، TLS ۱.۳، AES-256 برای داده حساس |
| حریم خصوصی کودکان | داده زیر ۱۸ بدون رضایت ولی افشا نشود؛ سرور داخل ایران |
| قابلیت نگهداری | تست واحد بالای ۸۰٪ (هدف نهایی)، OpenAPI کامل، CI/CD |
| تکامل تدریجی | امکان استخراج سرویس بدون شکستن قرارداد API فرانت |

---

## ۳. رویکرد معماری: تکامل سه‌مرحله‌ای

```
اسکوپ ۱ (B2C)          اسکوپ ۲–۳ (معلم + مدرسه)       فاز ۲+ (مقیاس بالا)
─────────────────      ─────────────────────────      ──────────────────
Modular Monolith  →    Microservices-lite        →    Microservices کامل
یک repo / یک deploy    3–5 سرویس استخراج‌شده         سرویس per domain
ماژول‌های جدا در کد    API Gateway + صف رویداد       Event-Driven
PostgreSQL واحد        DB منطقی جدا / schema جدا     DB فیزیکی جدا در صورت نیاز
```

### ۳.۱ مرحله A — Modular Monolith (اسکوپ ۱)

- یک اپلیکیشن NestJS با ماژول‌های مستقل (`AuthModule`, `AiTutorModule`, …)
- هر ماژول فقط از طریق **Facade / Application Service** عمومی با ماژول دیگر حرف می‌زند
- دسترسی مستقیم به Repository ماژول دیگر ممنوع است
- یک PostgreSQL، schemaهای منطقی جدا (`auth`, `learning`, `billing`, …)
- صف داخلی BullMQ برای کار سنگین (PDF، OCR، گزارش هفتگی)

### ۳.۲ مرحله B — Microservices-lite (اسکوپ ۲–۳)

سرویس‌هایی که زودتر جدا می‌شوند (بار بالا یا مقیاس مستقل):

1. **ai-service** — چت، طرح‌درس، OCR، streaming
2. **notification-service** — SMS، Push، ایمیل
3. **billing-service** — اشتراک، زرین‌پال/آیدی‌پی، سهمیه روزانه
4. **messaging-service** — چت داخلی مدرسه (اسکوپ ۳)
5. **exam-service** — آزمون آنلاین (اسکوپ ۳)

سرویس‌های باقی‌مانده (`identity`, `school`, `analytics`, `workspace`) تا وقتی تیم کوچک است داخل core می‌مانند.

### ۳.۳ مرحله C — Microservices کامل (فاز ۲+)

- هر Bounded Context یک سرویس + دیتابیس اختصاصی (در صورت نیاز)
- ارتباط sync از طریق API Gateway و async از طریق Event Bus
- آماده برای کلاس آنلاین، مارکت‌پلیس، و بار چندمنطقه‌ای

---

## ۴. استک فنی پیشنهادی (TypeScript-first)

### ۴.۱ هسته

| لایه | فناوری | دلیل |
|---|---|---|
| Runtime | Node.js ۲۰ LTS | پایدار، اکوسیستم غنی |
| زبان | TypeScript ۵.x (strict) | یک زبان با فرانت؛ تایپ end-to-end |
| فریم‌ورک | NestJS ۱۰+ | ماژولار، DI، مناسب استخراج میکروسرویس |
| HTTP Adapter | Fastify | سریع‌تر از Express؛ مناسب latency پایین |
| اعتبارسنجی | Zod یا class-validator + DTO | قرارداد ورودی امن |
| مستندسازی API | `@nestjs/swagger` → OpenAPI ۳ | الزام PRD |

### ۴.۲ داده و ذخیره‌سازی

| نقش | فناوری | توضیح |
|---|---|---|
| دیتابیس اصلی | **PostgreSQL ۱۵+** | داده رابطه‌ای، RBAC، گزارشات، پرونده تحصیلی |
| ORM / Migration | **Prisma** | تایپ‌سیف، migration شفاف، مناسب تیم کوچک |
| کش | **Redis ۷+** | session، rate limit، کش پاسخ AI، سهمیه روزانه |
| صف کار | **BullMQ** (روی Redis) | PDF، OCR، گزارش هفتگی، SMS |
| جستجو (اختیاری اسکوپ ۲+) | **Meilisearch** یا Postgres FTS | جستجوی سوال/پیام فارسی |
| آبجکت استوریج | **MinIO** | عکس تکلیف، فایل پیام، PDF گزارش |
| Vector Store (AI) | **pgvector** روی PostgreSQL | RAG روی کتاب درسی؛ بدون سرویس جدا در اسکوپ ۱ |

### ۴.۳ هوش مصنوعی

| جزء | پیشنهاد TypeScript | جایگزین بعدی |
|---|---|---|
| Orchestration | **LangChain.js** یا Vercel AI SDK سبک | Python LangChain در فاز ۳ اگر fine-tune سنگین شد |
| LLM Provider | OpenAI GPT-4o / Claude (abstraction لایه) | Ollama + مدل متن‌باز به‌عنوان fallback تحریم |
| OCR فارسی | سرویس جدا با Google Vision یا Tesseract | قابل تعویض پشت interface |
| Streaming | SSE یا WebSocket از NestJS | الزام زمان پاسخ زیر ۳s |

**نکته:** در اسکوپ ۱ کل AI داخل ماژول TypeScript نگه داشته می‌شود تا تیم ۳–۴ نفره یک runtime مدیریت کند. فقط اگر نیاز به fine-tuning سنگین یا پردازش GPU شد، `ai-service` را با Python جدا می‌کنیم — پشت همان قرارداد HTTP/gRPC.

### ۴.۴ احراز هویت و امنیت

| مورد | انتخاب |
|---|---|
| Access Token | JWT کوتاه‌عمر (۱۵ دقیقه) |
| Refresh Token | HTTP-only Secure Cookie یا ذخیره hashed در Redis/DB |
| OAuth2 (اختیاری) | Google / Apple برای B2C |
| RBAC | نقش‌ها: `student`, `parent`, `teacher`, `school_admin`, `platform_admin` |
| ۲FA | اختیاری از اسکوپ ۲ |
| Rate Limit | Redis + throttler روی مسیرهای AI و Auth |
| رمزنگاری at-rest | AES-256 برای فیلدهای حساس (کد ملی، شماره تماس در صورت نیاز) |
| Transport | TLS ۱.۳ اجباری |

### ۴.۵ یکپارچه‌سازی‌های خارجی (از PRD)

| سرویس | کاربرد | لایه adapter |
|---|---|---|
| ZarinPal / IDPay | پرداخت اشتراک | `BillingModule` / `billing-service` |
| Kavenegar | OTP و SMS اولیاء | `NotificationModule` |
| FCM | Push وب/موبایل | `NotificationModule` |
| OpenAI / Claude | AI Tutor و Lesson Planner | `AiModule` با Provider Pattern |
| Sentry | خطا | مشترک همه سرویس‌ها |
| Grafana + Prometheus | متریک | از اسکوپ ۲ با DevOps |

### ۴.۶ زیرساخت و استقرار

| مورد | اسکوپ ۱ | اسکوپ ۳+ |
|---|---|---|
| میزبانی | سرور ابری ایرانی (VPS یا managed) | Multi-node / orchestration |
| Container | Docker Compose | Docker + Kubernetes یا Nomad |
| CI/CD | GitHub Actions | همان + محیط staging/prod جدا |
| Reverse Proxy | Nginx یا Caddy | API Gateway (Kong / Traefik) |
| لاگ | Pino + فایل/ Loki | ELK یا Loki متمرکز |
| Backup | pg_dump روزانه + MinIO versioning | PITR روی PostgreSQL |

---

## ۵. Bounded Contextها و ماژول‌ها

هر Context یک ماژول NestJS است. در آینده هر کدام کاندید سرویس مستقل‌اند.

```
┌─────────────────────────────────────────────────────────────┐
│                     API Gateway / Nginx                      │
│              (rate limit, TLS, routing, CORS)                │
└────────────────────────────┬────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│              Novis Backend (Modular Monolith)                │
│                                                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────────┐ │
│  │ Identity │ │ Profile  │ │ Billing  │ │ Notification   │ │
│  │ Auth/RBAC│ │ Student/ │ │ Plans/   │ │ SMS/Push/InApp │ │
│  │          │ │ Parent   │ │ Quota    │ │                │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────────────┘ │
│                                                              │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────────┐ │
│  │ AI Tutor │ │ Analytics│ │ Media    │ │ Content/RAG    │ │
│  │ Chat/OCR │ │ Dashboard│ │ MinIO    │ │ Curriculum     │ │
│  │ Stream   │ │ PDF      │ │          │ │ Embeddings     │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────────────┘ │
│                                                              │
│  ─── اسکوپ ۲ ───                                             │
│  ┌──────────┐ ┌──────────┐                                   │
│  │ Teacher  │ │ Exam     │                                   │
│  │ Lesson   │ │ Builder  │                                   │
│  └──────────┘ └──────────┘                                   │
│                                                              │
│  ─── اسکوپ ۳ ───                                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────────┐ │
│  │ School   │ │ Messaging│ │ Workspace│ │ Attendance     │ │
│  │ Admin    │ │ Chat     │ │ Tasks    │ │ Daily Report   │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────────────┘ │
└──────────────────────────────────────────────────────────────┘
          │              │               │
   ┌──────▼──────┐ ┌─────▼─────┐ ┌───────▼───────┐
   │ PostgreSQL  │ │   Redis   │ │     MinIO     │
   │ + pgvector  │ │ + BullMQ  │ │   (files)     │
   └─────────────┘ └───────────┘ └───────────────┘
```

### ۵.۱ Identity & Access

- ثبت‌نام / ورود / خروج / فراموشی رمز (OTP SMS)
- JWT + Refresh
- RBAC و Policyهای دسترسی ولی–فرزند، معلم–کلاس
- مدیریت نشست دستگاه‌ها («خروج از همه دستگاه‌ها»)

### ۵.۲ Profile & Family

- پروفایل دانش‌آموز، ولی، معلم
- پیوند ولی ↔ فرزند (با تأیید)
- ترجیحات اعلان و زبان/پایه تحصیلی

### ۵.۳ Billing & Subscription

- پلن رایگان: ۱۰ سوال AI در روز (`F-AI-008`)
- پلن دانش‌آموز / معلم / مدرسه
- درگاه زرین‌پال و آیدی‌پی
- Webhook پرداخت، فاکتور، تمدید، Churn hooks

### ۵.۴ AI Tutor

- چت سقراطی مطابق کتاب درسی
- تاریخچه مکالمه
- آپلود تصویر + OCR
- تشخیص مبحث و ارجاع به محتوا
- اعمال سهمیه از Billing
- streaming پاسخ

### ۵.۵ Analytics & Reports

- داشبورد radar / خطی / میله‌ای
- مقایسه ناشناس هم‌پایه
- گزارش هفتگی PDF برای اولیاء (صف Job)
- شناسایی نقاط ضعف مکرر

### ۵.۶ Media

- آپلود امن به MinIO
- محدودیت نوع/حجم فایل
- URL امضاشده موقت

### ۵.۷ Content / Curriculum (RAG)

- ساختار پایه → درس → فصل → مبحث
- ایندکس برداری کتاب‌های رسمی
- منبع حقیقت برای Promptها

### ۵.۸ Teacher (اسکوپ ۲)

- طرح‌درس‌ساز AI
- آرشیو و ویرایش
- KPI ابتدایی معلم

### ۵.۹ Exam (اسکوپ ۲–۳)

- ساخت آزمون، سطح سختی، خروجی Word/PDF
- برگزاری آنلاین، تایمر، تصحیح خودکار، ضدتقلب

### ۵.۱۰ School / Messaging / Workspace (اسکوپ ۳)

- ساختار مدرسه، حضور و غیاب، اطلاعیه
- پیام خصوصی و گروه کلاسی
- تسک، تقویم، پومودورو، گزارش روزانه SMS

---

## ۶. مدل داده سطح بالا (PostgreSQL)

### ۶.۱ اصول

- UUID به‌عنوان کلید اصلی
- Soft delete فقط جایی که الزام قانونی/آموزشی دارد
- `created_at` / `updated_at` همه‌جا
- جداسازی منطقی با schema یا prefix جدول
- داده حساس کودکان با دسترسی Policy-based

### ۶.۲ هسته اسکوپ ۱ (جداول کلیدی)

```
users
  id, phone, email, password_hash, role, status, locale, created_at

students
  user_id, grade, school_name_optional, birth_year

parents
  user_id

parent_student_links
  parent_id, student_id, relation, verified_at

subscriptions
  user_id, plan_code, status, starts_at, ends_at, provider

usage_quotas
  user_id, day, ai_questions_used, ai_questions_limit

conversations
  id, student_id, subject, title, last_message_at

messages
  id, conversation_id, role (user|assistant|system), content, meta_json

message_attachments
  id, message_id, object_key, mime, ocr_text

learning_events
  id, student_id, subject, topic, event_type, score, occurred_at

weakness_stats
  student_id, subject, topic, fail_count, last_seen_at

payments
  id, user_id, amount, provider, ref_id, status, raw_payload
```

### ۶.۳ اسکوپ ۲–۳ (افزودنی)

```
teachers, lesson_plans, question_bank, exams, exam_attempts
schools, classrooms, enrollments, attendance_records
chat_threads, chat_messages
tasks, calendar_events, study_goals
```

### ۶.۴ Redis — کلیدهای پیشنهادی

| کلید | کاربرد | TTL |
|---|---|---|
| `session:refresh:{jti}` | اعتبار Refresh Token | مطابق انقضای refresh |
| `quota:ai:{userId}:{yyyy-mm-dd}` | شمارنده سوال روزانه | تا پایان روز |
| `ratelimit:ai:{userId}` | محدودیت نرخ AI | دقیقه‌ای |
| `cache:rag:{topicHash}` | کش قطعه محتوا | ساعتی |
| `bull:*` | صف‌های BullMQ | — |

---

## ۷. قرارداد API و ارتباط با فرانت

فرانت فعلی (Next.js) روی mock است. بک‌اند باید قرارداد پایدار برای جایگزینی `mock-auth` / `mock-chat` / `mock-dashboard` فراهم کند.

### ۷.۱ سبک API

- REST برای CRUD و عملیات استاندارد
- **SSE** برای استریم پاسخ AI Tutor
- WebSocket فقط برای پیام‌رسان داخلی (اسکوپ ۳)
- نسخه‌بندی: `/api/v1/...`

### ۷.۲ گروه مسیرهای اسکوپ ۱

```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
POST   /api/v1/auth/otp/request
POST   /api/v1/auth/otp/verify
POST   /api/v1/auth/password/reset

GET    /api/v1/me
PATCH  /api/v1/me
GET    /api/v1/me/children          # برای ولی

GET    /api/v1/conversations
POST   /api/v1/conversations
GET    /api/v1/conversations/:id/messages
POST   /api/v1/conversations/:id/messages          # یا SSE stream
POST   /api/v1/conversations/:id/attachments

GET    /api/v1/dashboard/student
GET    /api/v1/dashboard/parent/:studentId
GET    /api/v1/reports/weekly/:studentId.pdf

GET    /api/v1/billing/plans
POST   /api/v1/billing/checkout
POST   /api/v1/billing/webhooks/zarinpal
GET    /api/v1/billing/quota

GET    /api/v1/notifications
PATCH  /api/v1/notifications/:id/read
```

### ۷.۳ اشتراک تایپ با فرانت

پیشنهاد monorepo:

```
/
  frontend/          # Next.js موجود
  backend/           # NestJS
  packages/
    api-types/       # DTO و Zod schemas مشترک
    eslint-config/
```

خروجی OpenAPI می‌تواند کلاینت تایپ‌شده برای فرانت تولید کند (اختیاری با `openapi-typescript`).

---

## ۸. الگوهای طراحی داخل بک‌اند

### ۸.۱ ساختار هر ماژول NestJS

```
modules/ai-tutor/
  ai-tutor.module.ts
  ai-tutor.controller.ts
  application/
    send-message.use-case.ts
    stream-reply.use-case.ts
  domain/
    conversation.ts
    prompt-policy.ts
  infrastructure/
    llm/
      llm.provider.ts          # interface
      openai.llm.provider.ts
      claude.llm.provider.ts
      ollama.llm.provider.ts   # fallback
    persistence/
      conversation.repository.ts
  dto/
```

### ۸.۲ قوانین مرزی ماژول

1. ماژول A نباید Prisma modelهای ماژول B را مستقیم import کند.
2. ارتباط بین‌ماژولی فقط از طریق Application Service عمومی یا Domain Event داخلی.
3. Providerهای خارجی پشت Interface تا تعویض LLM/SMS/Payment بدون تغییر دامنه ممکن باشد.
4. هیچ منطق کسب‌وکار داخل Controller نباشد.

### ۸.۳ رویدادهای دامنه (آماده‌سازی میکروسرویس)

حتی در Monolith، رویدادها را publish کنید (درون‌پردازشی، بعداً به Redis Streams / NATS):

| رویداد | مصرف‌کننده |
|---|---|
| `UserRegistered` | Notification (خوش‌آمد)، Analytics |
| `AiQuestionAsked` | Billing (quota)، Analytics (weakness) |
| `PaymentSucceeded` | Billing (activate plan)، Notification |
| `WeeklyReportReady` | Notification (ولی) |
| `AttendanceMarked` | Notification (اسکوپ ۳) |

### ۸.۴ Idempotency

Webhookهای پرداخت و Jobهای گزارش باید با `idempotency_key` اجرا شوند تا دوباره‌کاری باعث شارژ یا SMS تکراری نشود.

---

## ۹. امنیت، چندمستأجری و حریم خصوصی

### ۹.۱ RBAC خلاصه

| نقش | دسترسی نمونه |
|---|---|
| student | چت خودش، داشبورد خودش، میز کار |
| parent | فقط فرزندان لینک‌شده؛ گزارش و چت اولیاء |
| teacher | کلاس‌های تخصیص‌یافته، طرح‌درس، آزمون |
| school_admin | کل مدرسه خودش |
| platform_admin | عملیات پلتفرم، نه داده خام غیرضروری |

### ۹.۲ چندمستأجری مدارس (اسکوپ ۳)

- هر مدرسه یک `tenant_id`
- تمام کوئری‌های school-scoped فیلتر اجباری روی `tenant_id`
- در مرحله Microservices-lite می‌توان schema یا DB جدا per school بزرگ در نظر گرفت؛ برای Pilot ۵ مدرسه، یک DB با `tenant_id` کافی است

### ۹.۳ داده کودکان

- حداقل داده لازم
- لاگ دسترسی به پرونده حساس
- عدم فروش/اشتراک داده با شخص ثالث
- ذخیره روی سرور داخل ایران (الزام PRD)

---

## ۱۰. مشاهده‌پذیری و عملیات

| لایه | ابزار پیشنهادی |
|---|---|
| لاگ ساختاریافته | Pino (JSON) با `requestId` |
| خطا | Sentry (یا GlitchTip خودمیزبان) |
| متریک | Prometheus + Grafana (از اسکوپ ۲) |
| تریس | OpenTelemetry (اختیاری اسکوپ ۲) |
| سلامت | `/health` و `/ready` |
| هشدار | downtime، خطای ۵xx، صف BullMQ عقب‌افتاده، تمام شدن سهمیه LLM |

SLA هدف از PRD: Uptime بالای ۹۹.۵٪ (اسکوپ ۱) و ۹۹.۷٪ (اسکوپ ۳).

---

## ۱۱. استراتژی تست

| نوع | هدف اسکوپ ۱ | ابزار |
|---|---|---|
| Unit | منطق use-case و domain | Vitest / Jest |
| Integration | Repository + Redis + Queue | Testcontainers یا docker-compose test |
| Contract | OpenAPI با فرانت | Schemathesis / Dredd (اختیاری) |
| E2E API | مسیرهای اصلی: auth → chat → quota → pay | Supertest |
| Load | ۲× کاربران هدف قبل از لانچ | k6 |

پوشش هدف Gateهای PRD: ۶۰٪ → ۷۵٪ → ۸۵٪ در طول اسکوپ‌ها.

---

## ۱۲. ساختار ریپازیتوری پیشنهادی

```
Edu Smart/
  docs/
    edusmart-mvp.md
    edusmart-prd.md
    edusmart-roadmap.md
    edusmart-backend-architecture.md   ← این سند
  frontend/                            # Next.js موجود
  backend/
    apps/
      api/                             # Modular Monolith entry
      worker/                          # BullMQ consumers (می‌تواند همان api باشد)
    libs/
      database/                        # Prisma schema
      config/
      auth-common/
      messaging-contracts/             # event payloads
    docker-compose.yml                 # postgres, redis, minio
    Dockerfile
  packages/
    api-types/
```

در اسکوپ ۱ می‌توان ساده‌تر شروع کرد:

```
backend/
  src/
    modules/
    prisma/
    common/
  docker-compose.yml
```

و بعد به ساختار apps/libs مهاجرت کرد.

---

## ۱۳. نقشه استخراج میکروسرویس‌ها

ترتیب پیشنهادی جداسازی (فقط وقتی متریک یا تیم توجیه کرد):

| اولویت | سرویس | محرک جداسازی |
|---|---|---|
| ۱ | `ai-service` | CPU/latency بالا، نیاز scaling مستقل، streaming طولانی |
| ۲ | `notification-service` | وابستگی به SMS/Push، retry مستقل |
| ۳ | `billing-service` | حساسیت مالی و audit |
| ۴ | `messaging-service` | WebSocket و بار همزمانی |
| ۵ | `exam-service` | پیک ترافیکی زمان امتحان |

تا قبل از جداسازی، همان ماژول‌ها با مرز تمیز داخل Monolith زندگی می‌کنند؛ قرارداد HTTP عمومی از روز اول طوری طراحی می‌شود که فرانت با جابه‌جایی سرویس‌ها نشکند (مسیرها پشت Gateway ثابت می‌مانند).

---

## ۱۴. برنامه پیاده‌سازی بک‌اند هم‌راستا با Roadmap

### اسپرینت ۱–۲ (هفته ۱–۴)

- اسکلت NestJS + Prisma + PostgreSQL + Redis + MinIO
- CI پایه، Docker Compose
- Auth کامل (ثبت‌نام، JWT، Refresh، OTP SMS mock→Kavenegar)
- RBAC اولیه دانش‌آموز / ولی

### اسپرینت ۳–۴ (هفته ۵–۸)

- ماژول AI Tutor + streaming
- تاریخچه مکالمه
- Provider Pattern برای LLM
- اعمال سهمیه ۱۰ سوال/روز

### اسپرینت ۵–۶ (هفته ۹–۱۲)

- آپلود + OCR
- داشبورد دانش‌آموز و آنالیتیک پایه
- ماژول اولیاء + گزارش PDF در صف
- Billing + زرین‌پال/آیدی‌پی

### اسپرینت ۷–۸

- سخت‌سازی امنیت، لود تست، مانیتورینگ
- لانچ B2C

سپس طبق Roadmap: Teacher/Exam (اسکوپ ۲) و School/Messaging/Workspace (اسکوپ ۳) به‌صورت ماژول جدید روی همان هسته، با استخراج تدریجی سرویس‌های پربار.

---

## ۱۵. تصمیم‌هایی که آگاهانه رد شدند

| گزینه | دلیل رد برای شروع |
|---|---|
| میکروسرویس کامل از روز اول | تیم ۳–۴ نفره؛ سربار DevOps بیش از سود |
| Python FastAPI برای کل بک‌اند | دو زبان با فرانت TS؛ هزینه هماهنگی؛ AI با LangChain.js پوشش داده می‌شود |
| MongoDB به‌عنوان دیتابیس اصلی | داده آموزشی ذاتاً رابطه‌ای است (نقش، کلاس، پیوند خانوادگی، اشتراک) |
| GraphQL از ابتدا | REST + SSE ساده‌تر برای تیم و مستند OpenAPI؛ GraphQL بعداً در صورت نیاز BFF |
| Kafka از اسکوپ ۱ | BullMQ/Redis کافی است؛ Kafka از فاز ۲+ اگر حجم رویداد بالا رفت |

---

## ۱۶. جمع‌بندی تصمیم معماری

1. **TypeScript + NestJS** زبان و فریم‌ورک اصلی بک‌اند است.
2. **Modular Monolith میکروسرویس‌پسند** برای اسکوپ ۱؛ نه میکروسرویس پراکنده زودهنگام.
3. **PostgreSQL + Redis + MinIO + pgvector** ستون فقرات داده است.
4. **Provider Pattern** برای LLM، پرداخت، SMS و OCR تا وابستگی خارجی قابل تعویض بماند.
5. **مرز ماژول + Domain Events** مسیر مهاجرت به Microservices-lite در اسکوپ ۲–۳ را بدون بازنویسی باز می‌کند.
6. این پیشنهاد با بخش معماری MVP (Microservices-lite)، جدول تکامل Roadmap، و الزامات PRD هم‌خوان است و ترجیح TypeScript تیم را رعایت می‌کند.

---

## ۱۷. گام بعدی پیشنهادی

پس از تأیید این سند:

1. تثبیت ADRهای کوتاه برای NestJS، Prisma، و Modular Monolith
2. ایجاد اسکلت `backend/` با Docker Compose (Postgres، Redis، MinIO)
3. تعریف OpenAPI v1 برای مسیرهای Auth و Chat
4. اتصال فرانت به محیط dev و حذف تدریجی mockها طبق `docs/test.md`

**وضعیت:** آماده بررسی و تأیید توسط Tech Lead / مالک محصول.
