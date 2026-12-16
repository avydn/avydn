# معماری فنی پلتفرم Novis (وضعیت پیاده‌سازی‌شده)

**محصول:** Novis (نوویس) — پلتفرم هوشمند آموزشی پایه‌های اول تا دوازدهم  
**مخاطبان:** تیم توسعه، Tech Lead، DevOps، مالک محصول  
**وضعیت سند:** معماری as-built اسکوپ ۱ (B2C دانش‌آموز و ولی)  
**تاریخ:** مرداد ۱۴۰۵  
**هم‌راستا با:** `edusmart-mvp.md` · `edusmart-prd.md` · `edusmart-roadmap.md` · `edusmart-backend-architecture.md`

> این سند **وضعیت واقعی کد** را توصیف می‌کند، نه فقط پیشنهاد هدف. سند `edusmart-backend-architecture.md` پیشنهاد تکاملی (Modular Monolith → Microservices-lite) است؛ اینجا مشخص می‌شود چه چیزی امروز ساخته شده، چگونه به هم وصل است، و چه بخش‌هایی هنوز فقط در زیرساخت آماده‌اند.

---

## ۱. خلاصه اجرایی

Novis امروز یک **مونولیت ماژولار (Modular Monolith)** است:

| لایه | فناوری واقعی |
|---|---|
| وب | Next.js ۱۶ + React ۱۹ + TypeScript + Tailwind ۴ |
| API | NestJS ۱۱ روی Fastify، پیشوند `/api/v1` |
| دیتابیس | PostgreSQL ۱۶ (ایمیج `pgvector/pgvector:pg16`) + Prisma ۷ |
| احراز هویت | JWT access (۱۵ دقیقه) + JWT refresh (۷ روز) |
| هوش مصنوعی | Provider سازگار با OpenAI Chat Completions |
| استقرار محلی | Docker Compose برای Postgres / Redis / RustFS؛ API و وب روی میزبان یا کانتینر |

نقش‌های فعال محصول در اسکوپ ۱: **دانش‌آموز** و **ولی**. نقش‌های `teacher`، `school_admin` و `platform_admin` در اسکیما وجود دارند ولی مسیر محصولی ندارند.

قابلیت‌های زنده:

- ثبت‌نام / ورود / نوسازی نشست / خروج / درخواست بازیابی رمز (بدون ارسال ایمیل)
- پروفایل و onboarding دانش‌آموز (پایه، رشته، دروس، کد دعوت)
- پیوند ولی ↔ فرزند با کد `NOVIS-XXXX`
- معلم هوشمند سقراطی با سهمیه روزانه از پلن (رایگان ۱۰ / دانش‌آموز ۵۰)، آپلود عکس تکلیف، OCR فارسی، استریم SSE
- پلن B2C ماهانه/سالانه با checkout زرین‌پال (یا درگاه جعلی در توسعه)
- داشبورد پیشرفت دانش‌آموز و ولی (امتیاز از سیگنال گفتگو، نه آزمون جدا)
- گزارش هفتگی PDF با فونت فارسی
- آزمون عملی: تلاش، ذخیره خودکار پاسخ، نمرهدهی خودکار (غیرتشریحی)، نتیجه و تحلیل معلم/دانشآموز (فاز ۲)

---

## ۲. زمینه سیستم

```mermaid
flowchart TB
  subgraph Users["کاربران"]
    S[دانش‌آموز]
    P[ولی]
  end

  subgraph Client["کلاینت"]
    WEB["Next.js PWA<br/>localhost:3000"]
  end

  subgraph Backend["Novis API — NestJS + Fastify<br/>localhost:3001"]
    ID[Identity]
    PR[Profile]
    MED[Media]
    BILL[Billing]
    AI[AI Tutor]
    AN[Analytics]
    H[Health]
  end

  PG[(PostgreSQL 16)]
  LLM["LLM سازگار با OpenAI<br/>مثلاً GapGPT / OpenAI"]
  RD[(Redis 7 — آماده‌سازی)]
  MN[(RustFS — باکت novis)]

  S --> WEB
  P --> WEB
  WEB -->|"JSON همان مبدأ / SSE به API"| Backend
  ID --> PG
  PR --> PG
  BILL --> PG
  AI --> PG
  AI --> LLM
  AI --> MED
  MED --> MN
  AN --> PG
  H --> PG
  Backend -.-> RD
```

مرورگر هرگز مستقیم به Postgres یا LLM وصل نمی‌شود. JSON روزمره از طریق بازنویسی Next به Nest می‌رود؛ استریم چت با `fetch` به origin API (`NEXT_PUBLIC_API_STREAM_URL`) می‌زند تا rewrite توکن‌ها را بافر نکند. عکس تکلیف از URL امضاشدهٔ RustFS خوانده می‌شود.

---

## ۳. استک فنی (as-built)

### ۳.۱ هسته

| نقش | انتخاب | محل |
|---|---|---|
| Runtime | Node.js ≥ ۲۲.۱۲ (بک‌اند)، ≥ ۲۰.۹ (فرانت) | `package.json` هر پکیج |
| زبان | TypeScript ۵.x strict | کل ریپو |
| وب | Next.js ۱۶.۳، App Router، `output: standalone` | `frontend/` |
| UI | React ۱۹، Tailwind ۴، Framer Motion، Lucide | `frontend/src/components` |
| حالت کلاینت | Zustand (auth store) | `frontend/src/stores/auth-store.ts` |
| HTTP کلاینت | Axios برای JSON؛ `fetch` + SSE برای پیام چت | `frontend/src/lib/api/client.ts`، `chat.ts` |
| API | NestJS ۱۱ + Fastify | `backend/src/main.ts` |
| اعتبارسنجی ورودی | class-validator + ValidationPipe سراسری | whitelist + forbidNonWhitelisted |
| اعتبارسنجی env | Zod | `backend/src/common/config/env.validation.ts` |
| مستند API | Swagger / OpenAPI در `/docs` | Bearer JWT |
| لاگ | Pino (`nestjs-pino`)، redact هدر Authorization | سطح از `LOG_LEVEL` |
| محدودسازی نرخ | `@nestjs/throttler` + `ThrottlerBehindProxyGuard` سراسری؛ Auth ۱۰/دقیقه، چت ۲۰/دقیقه، بقیه ۱۲۰/دقیقه؛ `trustProxy` برای Nginx |
| آپلود فایل | `@fastify/multipart` سقف ۵ MiB؛ jpeg/png/webp | `backend/src/common/http/register-multipart.ts` |

### ۳.۲ داده و جانبی

| نقش | وضعیت |
|---|---|
| PostgreSQL ۱۶ + pgvector | **در حال استفاده** — منبع حقیقت |
| Prisma ۷ + `@prisma/adapter-pg` | **در حال استفاده** — migration در `backend/prisma/migrations` |
| Redis ۷ | کانتینر و env آماده؛ **کد اپ هنوز به Redis وصل نیست** |
| RustFS | باکت `novis`؛ **MediaModule** با URL امضاشده و آپلود jpeg/png/webp تا ۵ MiB |
| BullMQ / ioredis | در `package.json` هستند؛ **worker / صف در src نیست** (OCR هم‌زمان در HTTP) |
| Refresh session | **PostgreSQL** `refresh_sessions` — چرخش jti، خانواده نشست، grace ۱۰ ثانیه؛ Redis هنوز به اپ وصل نیست |

### ۳.۳ هوش مصنوعی

| جزء | پیاده‌سازی |
|---|---|
| قرارداد | `LlmProvider.complete` و `stream` |
| آداپتر | `OpenAiCompatibleLlmProvider` → `POST {baseUrl}/chat/completions` با `stream: true` |
| تنظیم | `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`, `LLM_TIMEOUT_MS` |
| رفتار بدون کلید | خطای دامنه `LLM_UNAVAILABLE` → HTTP ۵۰۳ |
| استریم | SSE روی `POST /conversations/:id/messages` با `Accept: text/event-stream` |
| OCR | `OcrProvider` — Tesseract.js پیش‌فرض محلی؛ Google Vision با `GOOGLE_VISION_API_KEY` |
| RAG / pgvector | ایمیج آماده است؛ **ایندکس کتاب درسی در DB نیست** — کاتالوگ در فرانت و prompt سیاست دامنه است |

---

## ۴. ساختار ریپازیتوری

ریپو یک workspace ساده است (نه monorepo با `packages/api-types`؛ تایپ‌ها در هر سمت جدا تکرار شده‌اند).

```
EDU/
  docs/                          # محصول، PRD، پیشنهاد معماری، این سند
  design-system/edusmart/        # مشخصات صفحات UI
  docker-compose.yml             # استک کامل: postgres + redis + minio + api + web
  docker-compose.dev.yml         # فقط infra؛ API و وب روی میزبان
  backend/
    src/
      main.ts                    # bootstrap Fastify، CORS، prefix، Swagger
      app.module.ts              # ترکیب ماژول‌ها
      common/                    # config، AuthGuard، CurrentUser
      prisma/                    # PrismaService سراسری
      generated/prisma/          # کلاینت تولیدشده Prisma
      modules/
        health/
        identity/
        profile/
        media/
        billing/
        ai-tutor/
        analytics/
    prisma/schema.prisma
    prisma/migrations/
    Dockerfile
    docker-entrypoint.sh         # فقط node dist/main.js — بدون مایگریشن (#26)
  frontend/
    src/
      app/                       # صفحات App Router
      components/
      contexts/
      stores/
      lib/api|auth|billing|chat|dashboard|curriculum
    Dockerfile
```

### ۴.۱ صفحات فرانت

| مسیر | گارد | محتوا |
|---|---|---|
| `/` | عمومی | لندینگ |
| `/login` `/register` `/forgot-password` | `guestOnly` | فرم‌های هویت |
| `/profile` | `requireAuth` | onboarding / ویرایش پروفایل |
| `/home` | `requireAuth` + `requireProfile` | داشبورد دانش‌آموز یا ولی |
| `/chat` | احراز هویت دانش‌آموز | گفتگوی جدید |
| `/chat/[conversationId]` | احراز هویت دانش‌آموز | نخ گفتگو |
| `/billing` | `requireAuth` + `requireProfile` | پلن‌ها، اشتراک، checkout زرین‌پال |
| `/billing/result` | `requireAuth` | بازگشت از درگاه |

اگر پروفایل کامل نباشد، `AuthGuard` کاربر را به `/profile` می‌فرستد.

---

## ۵. استقرار و شبکه

### ۵.۱ توسعه روی میزبان

```mermaid
flowchart LR
  BROWSER["مرورگر :3000"] --> NEXT["next dev"]
  NEXT -->|"rewrite /api/v1"| NEST["nest start:dev :3001"]
  NEST --> PG[(postgres :5432)]
  NEST --> LLM[LLM HTTP]
  COMPOSE["docker-compose.dev.yml"] --> PG
  COMPOSE --> RD[(redis :6379)]
  COMPOSE --> MN[(minio :9000 / :9001)]
```

فرانت `NEXT_PUBLIC_API_URL=/api/v1` دارد؛ Axios به همان origin می‌زند و Next به `API_PROXY_TARGET` (پیش‌فرض `http://localhost:3001`) پروکسی می‌کند. استریم چت به `NEXT_PUBLIC_API_STREAM_URL` (پیش‌فرض `http://localhost:3001/api/v1`) می‌رود. CORS روی API برای `http://localhost:3000` و `127.0.0.1:3000` باز است.

### ۵.۲ استک کامل Docker

```mermaid
flowchart TB
  U[کاربر] --> WEB["novis-web :3000"]
  WEB -->|"API_PROXY_TARGET=http://api:3001"| API["novis-api :3001"]
  API --> PG[(novis-postgres)]
  API --> RD[(novis-redis)]
  API --> MN[(novis-minio)]
  INIT[minio-init] --> MN
  API -->|"healthcheck GET /health"| API
  WEB -->|"healthcheck GET /"| WEB
```

ورود API: `docker-entrypoint.sh` فقط `node dist/main.js` را اجرا می‌کند و هیچ مایگریشنی انجام نمی‌دهد (#26)؛ مایگریشن اسکیما فقط از مسیر صریح سرویس one-shot کامپوز به نام `migrate` (که `api` با `service_completed_successfully` منتظرش می‌ماند) یا گام مایگریت اسکریپت استقرار استیجینگ — بعد از بک‌آپ — اجرا می‌شود، پس ری‌استارت کانتینر هرگز اسکیما را تغییر نمی‌دهد. کاربر غیر root (`nestjs` / `nextjs`). ایمیج‌ها multi-stage روی `node:22-alpine` هستند.

پورت‌های پیش‌فرض:

| سرویس | پورت |
|---|---|
| وب | ۳۰۰۰ |
| API | ۳۰۰۱ |
| Swagger | ۳۰۰۱ `/docs` |
| Postgres | ۵۴۳۲ |
| Redis | ۶۳۷۹ |
| RustFS API / Console | ۹۰۰۰ / ۹۰۰۱ |

---

## ۶. معماری بک‌اند: لایه‌ها و قوانین مرزی

هر دامنه کسب‌وکار یک ماژول Nest است با لایه‌های یکسان:

```
modules/<name>/
  <name>.module.ts
  <name>.controller.ts          # HTTP فقط: گارد، DTO، serialize
  <name>.exception-filter.ts    # DomainError → { statusCode, code, message }
  application/
    <name>.facade.ts            # تنها ورودی بین‌ماژولی
    *.use-case.ts
  domain/                       # قوانین خالص، بدون Nest/Prisma
    infrastructure/
    persistence/                # interface + Prisma adapter
    llm/                        # فقط ai-tutor
    ocr/                        # فقط ai-tutor
    payment/                    # فقط billing
  dto/
  testing/                      # in-memory برای تست واحد
```

قوانین مرزی (در کد رعایت شده، با یک استثنای Identity):

1. Controller منطق کسب‌وکار ندارد؛ به Facade یا Use Case همان ماژول می‌سپارد.
2. ماژول دیگر **Repository** را import نمی‌کند؛ فقط **Facade** عمومی.
3. Provider خارجی پشت Symbol/Interface است (`CONVERSATION_REPOSITORY`, `LLM_PROVIDER`, `OCR_PROVIDER`, `OBJECT_STORAGE`, `PAYMENT_GATEWAY`, `PROFILE_REPOSITORY`).
4. PrismaModule سراسری است، اما Analytics جدول اختصاصی ندارد و از Facadeهای Profile و AI Tutor می‌خواند.
5. **استثنا:** `IdentityFacade` برای ساخت کاربر و بررسی ایمیل مستقیماً `PrismaService` را صدا می‌زند (ثبت‌نام باید ردیف `students`/`parents` بسازد). پروفایل پس از صدور توکن از `ProfileFacade` خوانده می‌شود.

```mermaid
flowchart TB
  CTRL[Controller] --> FAC[Facade]
  FAC --> UC[Use Cases]
  UC --> DOM[Domain policies]
  UC --> REPO["Repository interface"]
  REPO --> PRISMA[Prisma adapter]
  PRISMA --> DB[(PostgreSQL)]
  UC --> EXT[LLM / OCR / RustFS / درگاه پرداخت / PDFKit]
```

---

## ۷. نقشه ماژول‌ها و وابستگی‌ها

```mermaid
flowchart TB
  APP[AppModule]
  APP --> CFG[ConfigModule + Zod]
  APP --> JWT[JwtModule سراسری]
  APP --> LOG[LoggerModule Pino]
  APP --> THR[ThrottlerModule]
  APP --> PRISMA[PrismaModule سراسری]
  APP --> H[HealthModule]
  APP --> I[IdentityModule]
  APP --> P[ProfileModule]
  APP --> M[MediaModule]
  APP --> B[BillingModule]
  APP --> A[AiTutorModule]
  APP --> N[AnalyticsModule]

  I -->|imports ProfileFacade| P
  B -->|imports ProfileFacade| P
  A -->|imports ProfileFacade| P
  A -->|imports BillingFacade| B
  A -->|imports MediaFacade| M
  N -->|imports ProfileFacade| P
  N -->|imports AiTutorFacade| A

  I --> TOK[TokenService]
  TOK --> RTS[PrismaRefreshTokenStore]
  RTS --> PG[(PostgreSQL refresh_sessions)]
  A --> LLM[OpenAiCompatibleLlmProvider]
  A --> OCR[OcrProvider]
  M --> S3[RustFS S3]
  B --> PAY[PaymentGateway]
```

`IdentityModule` فقط `TokenService` را export می‌کند (برای استفاده‌های بعدی). `AuthGuard` در هر ماژول محافظت‌شده به‌صورت provider محلی ثبت شده و کاربر را از JWT (و در `development`/`test` از UUID خام) بارگذاری می‌کند.

### ۷.۱ Health

- مسیر بدون پیشوند API: `GET /health` (liveness) و `GET /ready` (یک `SELECT 1` روی Postgres).
- Healthcheck داکر API همان `/health` است.

### ۷.۲ Identity

**مسئولیت:** ثبت‌نام دانش‌آموز/ولی، ورود، چرخش refresh، خروج، درخواست بازیابی رمز.

| مسیر | توضیح |
|---|---|
| `POST /api/v1/auth/register` | ایمیل یکتا، رمز ≥ ۸، نقش `student` یا `parent`، وضعیت `active`، ساخت پوسته `students` یا `parents` |
| `POST /api/v1/auth/login` | bcrypt؛ حساب `suspended`/`inactive` ممنوع |
| `POST /api/v1/auth/refresh` | verify refresh JWT → بارگذاری کاربر → چرخش jti (یا grace) → صدور جفت جدید |
| `POST /api/v1/auth/logout` | verify refresh JWT و ابطال کل خانواده در `refresh_sessions` |
| `POST /api/v1/auth/password/reset` | اگر ایمیل وجود داشته باشد `{ ok: true }`؛ ایمیلی ارسال نمی‌شود |

توکن‌ها:

| توکن | ادعاها | عمر پیش‌فرض |
|---|---|---|
| Access | `sub`, `role`, `email`, `typ: "access"` | ۱۵ دقیقه |
| Refresh | `sub`, `jti`, `fam`, `typ: "refresh"` | ۷ روز |

رمز عبور با bcrypt (۱۰ round) در `users.password_hash`. نشست refresh در Postgres (`refresh_sessions`) است: چرخش jti در همان `fam`، پذیرش مجدد تا ۱۰ ثانیه پس از چرخش (تب‌های هم‌زمان)، و ابطال کل خانواده در صورت reuse بعد از grace.

کدهای خطا: `INVALID_CREDENTIALS` ۴۰۱، `EMAIL_TAKEN` ۴۰۹، `WEAK_PASSWORD`/`VALIDATION` ۴۰۰، `NOT_FOUND` ۴۰۴، `INACTIVE_ACCOUNT` ۴۰۳، `UNAUTHORIZED` ۴۰۱.

### ۷.۳ Profile

**مسئولیت:** نمای کاربر، تکمیل onboarding، فهرست فرزندان، اسنپ‌شات دانش‌آموز برای آنالیتیک، همگروه هم‌پایه، الزام پیوند ولی–فرزند.

Facade عمومی (`ProfileFacade`):

| متد | مصرف‌کننده |
|---|---|
| `getProfile` | HTTP `/me`، Identity پس از login، AI Tutor برای پایه/رشته در prompt |
| `updateProfile` | HTTP `PATCH /me` |
| `listChildren` | HTTP `/me/children` |
| `studentSnapshot` | Analytics |
| `listCohortStudentIds` | Analytics (میانگین هم‌پایه ناشناس) |
| `requireLinkedChild` | Analytics داشبورد ولی و PDF |

قوانین دامنه:

- پایه ۱–۱۲؛ رشته اجباری برای ۱۰–۱۲: `math-physics`، `experimental`، `humanities`، `islamic`
- حداقل یک درس تمرکز
- موبایل ایران: `09xxxxxxxxx` و یکتا
- کد دعوت دانش‌آموز: `NOVIS-` + ۴ کاراکتر از الفبای بدون ابهام؛ هنگام تکمیل پروفایل دانش‌آموز تخصیص می‌یابد
- ولی با `childInviteCode` به دانش‌آموز وصل می‌شود؛ رکورد `parent_student_links` با `relation=parent`

تکمیل پروفایل:

- دانش‌آموز: `profile_completed_at` روی `students`
- ولی: `completed` وقتی حداقل یک فرزند لینک شده باشد

### ۷.۴ AI Tutor

**مسئولیت:** گفتگو، سهمیه روزانه از پلن، آپلود عکس تکلیف، OCR، استریم SSE. فقط نقش `student`. سیگنال پیشرفت برای Analytics.

| مسیر | عمل |
|---|---|
| `GET /conversations` | خلاصه نخ‌ها |
| `POST /conversations` | شروع؛ اختیاری `firstMessage` (مصرف سهمیه؛ بدون استریم) |
| `GET /conversations/quota` | `{ date, used, limit, planCode }` روز تهران؛ سقف از پلن زنده |
| `GET /conversations/:id` | نخ کامل مالک + پیوست‌ها با URL امضاشده (~۱۵ دقیقه) |
| `POST /conversations/:id/attachments` | یک فایل jpeg/png/webp تا ۵ MiB؛ پاسخ `{ id, mime, sizeBytes, signedUrl }` |
| `POST /conversations/:id/messages` | نوبت user+assistant؛ JSON یا SSE (`Accept: text/event-stream`)؛ سهمیه بعد از اولین توکن |
| `DELETE /conversations/:id` | حذف مالک |

سیاست prompt (`prompt-policy.ts`): معلم سقراطی فارسی، مرجع کتاب درسی رسمی، بدون لو دادن جواب نهایی، حداکثر ۲۰ پیام تاریخچه به LLM. متن OCR عکس تکلیف به همان نوبت user تزریق می‌شود.

سهمیه: کلید مرکب `(user_id, day)` روی `usage_quotas`؛ روز = تاریخ تقویم `Asia/Tehran` به‌صورت `DATE` UTC. سقف از پلن زندهٔ `BillingFacade` (رایگان ۱۰، پلن دانش‌آموز ۵۰). شمارندهٔ `used` حفظ می‌شود؛ ارتقا همان روز سقف را بالا می‌برد. خطای `DAILY_LIMIT` → ۴۲۹. در استریم، سهمیه بعد از اولین توکن موفق کم می‌شود؛ قطع اتصال پس از توکن، پیام ناقص را ذخیره می‌کند.

سیگنال پیشرفت (بدون جدول جدا):

- `listProgressConversations(studentId)` — شمارش پیام user/assistant per درس
- `listQuestionEvents(studentIds, since)` — هر پیام user به‌عنوان «پرسش» از حدود ۴۸ روز قبل

### ۷.۵ Analytics

**مسئولیت:** مونتاژ داشبورد از پروفایل + سیگنال گفتگو؛ PDF هفتگی. جدول اختصاصی ندارد.

| مسیر | نقش |
|---|---|
| `GET /dashboard/student` | فقط دانش‌آموز برای خودش |
| `GET /dashboard/parent/:studentId` | ولی فقط اگر لینک تأییدشده باشد |
| `GET /reports/weekly/:studentId` | دانش‌آموز برای خودش یا ولی لینک‌شده؛ `application/pdf` |

امتیاز (`progress-score.ts`) پروکسی مشارکت است نه نمره آزمون:

- پایه ۴۵ اگر درسی پرسش نداشته باشد
- `40 + 12·log2(1+questions) + 3·activeDays − 1.5·recency` سپس clamp ۱۸–۹۶
- میانگین هم‌پایه فقط اگر اندازه cohort ≥ ۲؛ وگرنه ۵۸
- تسلط مبحث از عمق پاسخ دستیار در گفتگوها
- تقویم و streak بر اساس `Asia/Tehran`

PDF با PDFKit و فونت `NotoNaskhArabic-Regular.ttf` (asset ماژول analytics که nest-cli کپی می‌کند).

### ۷.۶ Billing

**مسئولیت:** پلن B2C دانش‌آموز، checkout، تکمیل پرداخت، اشتراک زنده. سقف سهمیه چت از `BillingFacade.getEntitlement` خوانده می‌شود.

پلن‌ها:

| کد | مبلغ | دوره | سقف روزانه |
|---|---|---|---|
| `free` | ۰ | — | ۱۰ |
| `student_monthly` | ۷۰۰٬۰۰۰ تومان | ۳۰ روز | ۵۰ |
| `student_yearly` | ۵٬۰۰۰٬۰۰۰ تومان | ۳۶۵ روز | ۵۰ |

| مسیر | احراز | عمل |
|---|---|---|
| `GET /billing/plans` | Bearer | فهرست پلن‌های قابل خرید |
| `POST /billing/checkout` | Bearer | شروع پرداخت؛ ولی می‌تواند `studentId` فرزند لینک‌شده بدهد |
| `GET /billing/subscription` | Bearer | اشتراک زندهٔ ذینفع |
| `GET /billing/quota` | Bearer | سقف روزانه از پلن |
| `POST /billing/sandbox/complete` | Bearer | فقط development/test — تکمیل درگاه جعلی |
| `GET /billing/callback/zarinpal` | خیر | بازگشت مرورگر؛ verify سپس redirect به `/billing/result` |
| `POST /billing/webhooks/zarinpal` | خیر | تکمیل idempotent روی `authority` |

`PAYMENT_PROVIDER=fake|zarinpal`. تکمیل پرداخت یک مسیر است: وضعیت `paid` روی همان `authority` تکرارپذیر است.

### ۷.۷ Media

**مسئولیت:** ذخیره شیء روی RustFS (S3-compatible)؛ AI Tutor مستقیم S3 صدا نمی‌زند.

`MediaFacade`: `putObject`, `getObject`, `getSignedGetUrl` (~۱۵ دقیقه), `deleteObject`. کلاینت داخلی با `MINIO_ENDPOINT` (در Docker: `storage`) و URL مرورگر با `MINIO_PUBLIC_ENDPOINT` (پیش‌فرض `localhost:9000`) و `forcePathStyle: true`. در `test`، `InMemoryObjectStorage`. کلید عکس تکلیف: `homework/{userId}/{conversationId}/{attachmentId}.{ext}`.

---

## ۸. ارتباط بین‌ماژولی (جزئی)

```mermaid
sequenceDiagram
  participant C as Controller
  participant AN as AnalyticsFacade
  participant AP as AssembleProgress
  participant PF as ProfileFacade
  participant AF as AiTutorFacade
  participant DB as PostgreSQL

  C->>AN: getStudentDashboard / getParentDashboard
  AN->>AP: execute(studentId)
  AP->>PF: studentSnapshot(studentId)
  PF->>DB: students + users
  AP->>PF: listCohortStudentIds(grade, track, exclude)
  PF->>DB: students هم‌پایه
  AP->>AF: listProgressConversations(studentId)
  AF->>DB: conversations + message counts
  AP->>AF: listQuestionEvents([student], since)
  AP->>AF: listQuestionEvents(cohortIds, since)
  AP-->>AN: ProgressDashboard
```

ولی قبل از مونتاژ باید از `requireLinkedChild` عبور کند؛ خطای Profile به `AnalyticsDomainError` نگاشت می‌شود تا فیلتر analytics پاسخ HTTP بسازد.

معلم هوشمند برای prompt، پایه و رشته را از `ProfileFacade.getProfile` می‌گیرد — نه با JOIN مستقیم به جدول پروفایل در use case ارسال پیام.

---

## ۹. جریان‌های محصول

### ۹.۱ ثبت‌نام تا داشبورد

```mermaid
sequenceDiagram
  participant U as مرورگر
  participant FE as Next.js
  participant API as Nest API
  participant DB as Postgres

  U->>FE: POST /api/v1/auth/register
  FE->>API: register email/password/fullName/role
  API->>DB: INSERT users + students|parents
  API-->>FE: accessToken, refreshToken, expiresAt, user
  FE->>FE: localStorage novis.auth.session
  alt پروفایل ناقص
    FE->>U: /profile
    U->>API: PATCH /api/v1/me
    API->>DB: grade/track/subjects یا parent_student_links
  end
  FE->>U: /home
  FE->>API: GET /dashboard/student یا /dashboard/parent/:id
```

نشست کلاینت: `localStorage` کلید `novis.auth.session` شامل access، refresh، `expiresAt` و user. کوکی `novis_session=1` فقط پرچم UX است، نه محل توکن.

Axios روی ۴۰۱ (غیر از login/register/refresh/logout/password) یک‌بار `POST /auth/refresh` می‌زند (قفل بین‌تب + coalescing داخل تب) و درخواست اصلی را تکرار می‌کند. پس از پاسخ، `patchSessionUser` از `localStorage` تازه می‌خواند تا توکن چرخیده‌شده بازنویسی نشود. اگر refresh شکست بخورد ولی تب دیگر توکن را عوض کرده باشد، همان نشست استفاده می‌شود؛ وگرنه نشست پاک می‌شود.

`AuthGuard` سمت سرور: `Authorization: Bearer <access JWT>`. در development/test اگر توکن UUID معتبر کاربر فعال باشد هم پذیرفته می‌شود (ابزار محلی).

### ۹.۲ پیوند ولی و فرزند

```mermaid
flowchart LR
  ST[دانش‌آموز تکمیل پروفایل] --> CODE["invite_code = NOVIS-XXXX"]
  PAR[ولی PATCH /me با childInviteCode] --> FIND[findStudentIdByInviteCode]
  FIND --> LINK["INSERT parent_student_links"]
  LINK --> DASH[داشبورد ولی و PDF]
```

یکتایی لینک: `@@unique([parentId, studentId])`. فهرست فرزندان از همین جدول است.

### ۹.۳ ارسال پیام به معلم هوشمند

```mermaid
sequenceDiagram
  participant ST as دانش‌آموز
  participant API as SendMessageUseCase
  participant OCR as OcrProvider
  participant Q as usage_quotas
  participant LLM as LlmProvider
  participant DB as conversations/messages

  ST->>API: POST .../messages SSE { content, attachmentIds? }
  API->>API: assertStudent, طول ≤ 8000، متن خالی فقط با پیوست
  API->>DB: findByIdForStudent
  API->>Q: getUsage روز تهران از سقف BillingFacade
  alt used >= limit
    API-->>ST: 429 DAILY_LIMIT
  else
    opt پیوست
      API->>OCR: recognize bytes
      OCR-->>API: ocr_text یا failed
    end
    API->>LLM: stream system socratic + history + OCR
    LLM-->>ST: event token
    Note over API: سهمیه بعد از اولین توکن
    API->>DB: appendTurn user+assistant حتی اگر abort بعد از توکن
    API-->>ST: event done
  end
```

ایجاد گفتگو همیشه یک پیام خوش‌آمد دستیار می‌گذارد و سهمیه نمی‌خورد. اگر `firstMessage` باشد همان مسیر LLM و سهمیه اجرا می‌شود (JSON، نه SSE) تا ریمونت مسیر فرانت استریم در پرواز را قطع نکند. گفتگوی جدید با عکس: `POST /conversations` بدون متن، بعد آپلود، بعد `POST .../messages`.

Timeout Axios برای JSON چت ۹۰ ثانیه است. استریم با `fetch` به `NEXT_PUBLIC_API_STREAM_URL` (پیش‌فرض منتشرشدهٔ API روی `:3001`) می‌رود تا rewrite نکست توکن را بافر نکند. رویدادها: `ocr` / `token` / `done` / `error`.

### ۹.۴ گزارش PDF

دانش‌آموز فقط `studentId === authUser.id`. ولی باید لینک داشته باشد. بقیه نقش‌ها ۴۰۳. بدنه PDF از همان `ProgressDashboard` ساخته می‌شود؛ نام فایل از `weeklyReport.fileName` می‌آید.

---

## ۱۰. پایگاه داده

منبع حقیقت: `backend/prisma/schema.prisma` — schema `public`، کلیدها UUID، زمان‌ها `created_at` / `updated_at`.

### ۱۰.۱ مهاجرت‌ها

| مهاجرت | محتوا |
|---|---|
| `20260806190000_init` | `users` + enum نقش و وضعیت |
| `20260806194900_profile_family` | نام، اعلان‌ها، `students`, `parents`, `parent_student_links` |
| `20260815080000_ai_tutor` | `conversations`, `messages`, `usage_quotas` |
| `20260816120000_refresh_sessions` | `refresh_sessions` (jti، family، انقضا، consume) |
| `20260817090000_billing` | `subscriptions`, `payments` |
| `20260817100000_message_attachments` | `message_attachments` + enum `OcrStatus` |

Analytics از همین جداول مشتق می‌شود؛ جدول `learning_events` / `weakness_stats` پیشنهادی معماری هنوز ساخته نشده.

### ۱۰.۲ مدل موجودیت–رابطه

```mermaid
erDiagram
  users ||--o| students : "1:1 role=student"
  users ||--o| parents : "1:1 role=parent"
  users ||--o{ usage_quotas : "quota per day"
  users ||--o{ refresh_sessions : "refresh family"
  parents ||--o{ parent_student_links : "children"
  students ||--o{ parent_student_links : "parents"
  students ||--o{ conversations : "owns"
  conversations ||--o{ messages : "thread"
  conversations ||--o{ message_attachments : "uploads"
  messages ||--o{ message_attachments : "linked"
  users ||--o{ subscriptions : "plans"
  users ||--o{ payments : "payer/beneficiary"
  subscriptions ||--o{ payments : "optional link"

  users {
    uuid id PK
    text email UK
    text phone UK
    text password_hash
    text full_name
    enum role
    enum status
    text locale
    bool notify_email
    bool notify_sms
    bool notify_push
    timestamp created_at
    timestamp updated_at
  }

  students {
    uuid user_id PK_FK
    int grade
    text track
    text[] subjects
    text invite_code UK
    text school_name
    int birth_year
    timestamp profile_completed_at
  }

  parents {
    uuid user_id PK_FK
  }

  parent_student_links {
    uuid id PK
    uuid parent_id FK
    uuid student_id FK
    enum relation
    timestamp verified_at
  }

  conversations {
    uuid id PK
    uuid student_id FK
    text subject
    text title
    timestamp last_message_at
  }

  messages {
    uuid id PK
    uuid conversation_id FK
    enum role
    text content
    jsonb meta_json
    timestamp created_at
  }

  message_attachments {
    uuid id PK
    uuid conversation_id FK
    uuid message_id FK
    text object_key
    text mime
    int size_bytes
    text ocr_text
    enum ocr_status
    timestamp created_at
  }

  usage_quotas {
    uuid user_id PK_FK
    date day PK
    int ai_questions_used
    int ai_questions_limit
  }

  subscriptions {
    uuid id PK
    uuid user_id FK
    text plan_code
    enum status
    timestamp starts_at
    timestamp ends_at
    text provider
  }

  payments {
    uuid id PK
    uuid payer_user_id FK
    uuid beneficiary_user_id FK
    uuid subscription_id FK
    text plan_code
    int amount_toman
    text authority UK
    text ref_id
    enum status
  }

  refresh_sessions {
    uuid jti PK
    uuid family_id
    uuid user_id FK
    timestamp expires_at
    timestamp consumed_at
    text replaced_by_jti
  }
```

### ۱۰.۳ ایندکس‌ها و قیود

| جدول | قیود مهم |
|---|---|
| `users` | unique email، unique phone |
| `students` | PK = `user_id`، unique `invite_code`، FK cascade از `users` |
| `parent_student_links` | unique `(parent_id, student_id)`، ایندکس `student_id` |
| `conversations` | ایندکس `(student_id, last_message_at)` |
| `messages` | ایندکس `(conversation_id, created_at)` |
| `message_attachments` | ایندکس `(conversation_id, message_id)`؛ `message_id` تا ارسال پیام nullable |
| `usage_quotas` | PK مرکب `(user_id, day)` |
| `subscriptions` | ایندکس `(user_id, status)` و `(user_id, ends_at)` |
| `payments` | unique `authority`؛ ایندکس payer / beneficiary |
| `refresh_sessions` | PK `jti`، ایندکس `user_id` / `family_id` / `expires_at`، FK cascade از `users` |

حذف کاربر به‌صورت cascade پوسته نقش، لینک خانواده، گفتگوها، پیوست‌ها، سهمیه، اشتراک، پرداخت و نشست‌های refresh را پاک می‌کند.

### ۱۰.۴ Enumها

```
UserRole:            student | parent | teacher | school_admin | platform_admin
UserStatus:          active | inactive | suspended | pending
FamilyRelation:      parent | guardian | other
MessageRole:         user | assistant | system
OcrStatus:           pending | ok | failed
SubscriptionStatus:  active | canceled | expired | pending
PaymentStatus:       pending | paid | failed
```

ثبت‌نام فعلی فقط `student`/`parent` و وضعیت `active` می‌سازد. `pending` در اسکیما هست ولی مسیر ثبت‌نام از آن استفاده نمی‌کند.

### ۱۰.۵ مالکیت داده به تفکیک ماژول

| ماژول | جداول |
|---|---|
| Identity | می‌نویسد `users` و `refresh_sessions` (+ ایجاد پوسته student/parent هنگام register) |
| Profile | `users` (نام/تلفن/اعلان)، `students`, `parents`, `parent_student_links` |
| Media | هیچ جدول — اشیاء در RustFS؛ متادیتا در `message_attachments` |
| Billing | `subscriptions`, `payments` |
| AI Tutor | `conversations`, `messages`, `message_attachments`, `usage_quotas` |
| Analytics | هیچ — فقط خواندن از طریق Facade |
| Health | `SELECT 1` |

### ۱۰.۶ Redis و RustFS

- Redis: AOF روشن در Compose؛ **کد اپ هنوز وصل نیست**. نشست refresh در Postgres است. مناسب آینده برای rate limit / کش.
- RustFS: باکت `novis`؛ **MediaModule** آپلود jpeg/png/webp تا ۵ MiB و URL امضاشده برای مرورگر. `MINIO_ENDPOINT` برای اتصال API و `MINIO_PUBLIC_ENDPOINT` برای امضای URL مرورگر (هاست داخلی Docker در مرورگر کار نمی‌کند).

---

## ۱۱. معماری فرانت

```mermaid
flowchart TB
  subgraph AppRouter
    L["/"]
    AUTH["/login /register /forgot-password"]
    PROF["/profile"]
    HOME["/home"]
    CHAT["/chat /chat/:id"]
    BILL["/billing /billing/result"]
  end

  subgraph State
    Z[Zustand auth-store]
    LS[localStorage session]
  end

  subgraph APIClient
    AX[Axios api]
    FT[fetch SSE]
    A1[auth.ts]
    A2[profile.ts]
    A3[chat.ts]
    A4[dashboard.ts]
    A5[billing.ts]
  end

  HOME --> HD[HomeDashboard]
  HD --> SD[StudentDashboard]
  HD --> PH[ParentHome]
  CHAT --> CW[ChatWorkspace]
  PROF --> PW[ProfileWorkspace]
  BILL --> BW[BillingWorkspace]

  Z --> LS
  AX --> LS
  A1 --> AX
  A2 --> AX
  A3 --> AX
  A3 --> FT
  A4 --> AX
  A5 --> AX
  Z --> A1
  Z --> A2
```

### ۱۱.۱ کاتالوگ تحصیلی

منبع دروس/پایه/کتاب: `frontend/src/lib/curriculum` (grades، subjects، textbooks). بک‌اند فهرست درس را در `ai-tutor/domain/subjects.ts` تکرار کرده است. همگام‌سازی دستی است — بسته `api-types` مشترک هنوز وجود ندارد.

### ۱۱.۲ نقش در UI

`HomeDashboard` اگر `user.role === "student"` داشبورد دانش‌آموز را نشان می‌دهد، وگرنه `ParentHome`. نقش‌های دیگر در تایپ فرانت مدل نشده‌اند (`UserRole = "student" | "parent"`).

### ۱۱.۳ پروکسی API

```ts
// frontend/next.config.ts
source: "/api/v1/:path*"
destination: `${API_PROXY_TARGET}/api/v1/:path*`
```

در Docker، `NEXT_PUBLIC_API_URL=/api/v1` و `API_PROXY_TARGET=http://api:3001`. استریم چت از مرورگر به `NEXT_PUBLIC_API_STREAM_URL=http://localhost:3001/api/v1` می‌رود. JSON همان مبدأ وب را می‌بیند.

---

## ۱۲. قرارداد API

پیشوند سراسری: `api/v1` (قابل تنظیم با `API_PREFIX`). استثنا: `health` و `ready`.

سبک: REST JSON، آپلود multipart، گزارش هفتگی PDF باینری، و SSE روی `POST /conversations/:id/messages`.

پاسخ خطای دامنه:

```json
{
  "statusCode": 401,
  "code": "INVALID_CREDENTIALS",
  "message": "Invalid email or password"
}
```

ValidationPipe خطاهای استاندارد Nest (`statusCode`, `message[]`) برمی‌گرداند.

### ۱۲.۱ کاتالوگ مسیرها

| روش | مسیر | احراز | نقش |
|---|---|---|---|
| GET | `/health` | خیر | — |
| GET | `/ready` | خیر | — |
| POST | `/api/v1/auth/register` | خیر | student/parent در بدنه |
| POST | `/api/v1/auth/login` | خیر | — |
| POST | `/api/v1/auth/refresh` | خیر | refresh در بدنه |
| POST | `/api/v1/auth/logout` | خیر | refresh اختیاری |
| POST | `/api/v1/auth/password/reset` | خیر | — |
| GET | `/api/v1/me` | Bearer | همه کاربران فعال |
| PATCH | `/api/v1/me` | Bearer | دانش‌آموز/ولی (سایر نقش‌ها فقط فیلد پایه) |
| GET | `/api/v1/me/children` | Bearer | ولی |
| GET/POST | `/api/v1/conversations` | Bearer | دانش‌آموز |
| GET | `/api/v1/conversations/quota` | Bearer | دانش‌آموز |
| GET/DELETE | `/api/v1/conversations/:id` | Bearer | مالک دانش‌آموز |
| POST | `/api/v1/conversations/:id/attachments` | Bearer | مالک دانش‌آموز |
| POST | `/api/v1/conversations/:id/messages` | Bearer | مالک دانش‌آموز؛ JSON یا SSE |
| GET | `/api/v1/billing/plans` | Bearer | دانش‌آموز/ولی |
| POST | `/api/v1/billing/checkout` | Bearer | دانش‌آموز/ولی |
| GET | `/api/v1/billing/subscription` | Bearer | دانش‌آموز/ولی |
| GET | `/api/v1/billing/quota` | Bearer | دانش‌آموز/ولی |
| POST | `/api/v1/billing/sandbox/complete` | Bearer | فقط development/test |
| GET | `/api/v1/billing/callback/zarinpal` | خیر | بازگشت درگاه |
| POST | `/api/v1/billing/webhooks/zarinpal` | خیر | webhook |
| GET | `/api/v1/dashboard/student` | Bearer | دانش‌آموز |
| GET | `/api/v1/dashboard/parent/:studentId` | Bearer | ولی لینک‌شده | 
| GET | `/api/v1/dashboard/desktop` | Bearer | دانشآموز (aggregate، هر بخش جداگانه) |
| GET/PUT | `/api/v1/dashboard/prefs` | Bearer | دانشآموز |
| POST/GET | `/api/v1/study/sessions` | Bearer | دانشآموز (فقط جلسات خودش) |
| PATCH/DELETE | `/api/v1/study/sessions/:id` | Bearer | دانشآموز (مالک) |
| GET | `/api/v1/study/stats?range=week\|month` | Bearer | دانشآموز |
| PATCH | `/api/v1/me/study-target` | Bearer | دانشآموز (۶۰–۱۰۰۸۰ دقیقه) |
| GET | `/api/v1/reports/weekly/:studentId` | Bearer | دانش‌آموز خودش یا ولی لینک‌شده |

| GET | `/api/v1/exams/available` | Bearer | دانشآموز (آزمونهای آماده قابل شرکت، بدون کلید) |
| POST | `/api/v1/exams/:id/attempts` | Bearer | دانشآموز (تلاش ناتمام یا تلاش جدید ۲۰۱) |
| GET/PATCH | `/api/v1/exams/attempts/:attemptId` | Bearer | صاحب تلاش / ولی لینکشده (PATCH فقط دانشآموز، ۶۰/دقیقه) |
| POST | `/api/v1/exams/attempts/:attemptId/submit` | Bearer | دانشآموز (idempotent) |
| GET | `/api/v1/exams/attempts/:attemptId/result` | Bearer | صاحب تلاش / ولی لینکشده (پس از ارسال) |
| GET | `/api/v1/exams/:id/attempts` | Bearer | سازنده آزمون / کادر |
| GET | `/api/v1/exams/:id/analysis` | Bearer | سازنده آزمون |
| GET | `/api/v1/exams/analytics?studentId&from&to` | Bearer | دانشآموز / ولی لینکشده |

Swagger: `http://localhost:3001/docs` با `addBearerAuth()`.

---

## ۱۳. امنیت و حریم خصوصی

| کنترل | وضعیت |
|---|---|
| TLS | در Compose محلی خیر؛ الزام تولید طبق PRD |
| Access JWT | امضای جدا از refresh؛ `typ` باید `access` باشد؛ الگوریتم `HS256` |
| Refresh rotation | چرخش jti در خانواده؛ grace ۱۰ ثانیه؛ reuse بعد از grace کل `fam` را باطل می‌کند |
| بارگذاری کاربر در گارد | وضعیت `suspended`/`inactive` رد می‌شود |
| RBAC محصولی | دانش‌آموز فقط داده خودش؛ ولی فقط فرزند لینک‌شده |
| CORS | لیست origin از env، `credentials: true` |
| ValidationPipe | فیلد اضافه ممنوع |
| لاگ | `authorization` و `cookie` redact |
| Rate limit | Guard سراسری؛ Auth ۱۰/۶۰s، پیام چت ۲۰/۶۰s، پیش‌فرض ۱۲۰/۶۰s؛ سلامت و webhook پرداخت بدون سقف |
| داده کودک | حداقل فیلد؛ بدون فروش داده؛ سرور هدف داخل ایران (عملیاتی، نه در کد) |
| توکن در کلاینت | localStorage — XSS به نشست دسترسی دارد؛ کوکی HttpOnly برای access هنوز نیست |
| UUID Bearer | فقط development/test |

رمزنگاری فیلد حساس (AES-256 روی کد ملی و مشابه) پیاده نشده؛ کد ملی در اسکیما نیست.

---

## ۱۴. پیکربندی محیط

بک‌اند بدون `DATABASE_URL`، `JWT_*_SECRET` (≥ ۱۶ کاراکتر) و `MINIO_ROOT_PASSWORD` بالا نمی‌آید. `LLM_API_KEY` اختیاری است؛ خالی بودن فقط چت را ۵۰۳ می‌کند.

| متغیر | نقش |
|---|---|
| `PORT` / `API_PREFIX` / `CORS_ORIGIN` | شبکه API |
| `DATABASE_URL` | Postgres |
| `REDIS_*` | رزرو |
| `MINIO_*` / `MINIO_PUBLIC_*` | اتصال API و URL امضاشدهٔ مرورگر |
| `OCR_PROVIDER` / `GOOGLE_VISION_API_KEY` | Tesseract محلی یا Google Vision |
| `PAYMENT_PROVIDER` / `ZARINPAL_*` / `API_PUBLIC_URL` / `APP_PUBLIC_URL` | بیلینگ |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` / TTL | هویت |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` / `LLM_TIMEOUT_MS` | معلم هوشمند |
| `LOG_LEVEL` / `NODE_ENV` | عملیات |

فرانت: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_API_STREAM_URL`, `API_PROXY_TARGET`.

---

## ۱۵. مشاهده‌پذیری و عملیات

| مورد | امروز |
|---|---|
| لاگ درخواست | Pino JSON؛ در non-prod `pino-pretty` |
| requestId | autoLogging Pino |
| Sentry / Prometheus / OTel | نیست |
| سلامت | `/health`, `/ready` + HEALTHCHECK داکر |
| Swagger | `/docs` |

---

## ۱۶. تست

Jest روی `backend/src/**/*.spec.ts` و e2e با `test/app.e2e-spec.ts`.

GitHub Actions روی PR و `main`: lint و build هر دو سمت؛ تست واحد بک‌اند با پوشش؛ Postgres pgvector ۱۶ + `migrate deploy` + e2e؛ اعتبار Compose/Nginx و build ایمیج‌های Docker.

الگوی غالب واحد: Use Case + in-memory repository / Fake LLM؛ بدون Postgres در واحد. e2e AppModule واقعی را با migrate بالا می‌آورد.

| حوزه | نمونه |
|---|---|
| Identity/Auth | `auth.guard.spec.ts`، TokenService، refresh store، IdentityFacade.refresh |
| Profile | policies، invite-code، use-cases، controller، unique error mapper |
| AI Tutor | prompt-policy، use-cases (آپلود/OCR/SSE)، controller HTTP |
| Media | file-rules (جادوی بایت و سقف ۵ MiB) |
| Billing | plans، checkout، webhook idempotent، sandbox |
| Analytics | progress-score، build-progress، use-cases، dashboard controller |
| E2E | سلامت و مسیرهای اصلی اپ |

فرانت اسکریپت تست واحد جدا ندارد؛ `npm run lint` با eslint-config-next.

---

## ۱۷. فاصله با سند پیشنهاد معماری

| پیشنهاد `edusmart-backend-architecture.md` | وضعیت کد |
|---|---|
| Modular Monolith + Facade | پیاده شده |
| PostgreSQL + Prisma | پیاده شده |
| JWT + refresh | پیاده شده؛ store در Postgres (`refresh_sessions`) |
| AI Tutor + سهمیه از پلن | پیاده شده؛ رایگان ۱۰ / پلن دانش‌آموز ۵۰؛ استریم SSE |
| داشبورد + PDF | پیاده شده از سیگنال چت |
| Redis session / quota cache | فقط کانتینر |
| RustFS آپلود | پیاده شده — MediaModule + پیوست گفتگو |
| BullMQ گزارش/OCR | وابستگی نصب شده، بدون worker (OCR در همان HTTP) |
| Billing / ZarinPal | پیاده شده؛ درگاه `fake` در توسعه |
| OTP SMS / Kavenegar | نیست |
| RAG + pgvector | ایمیج هست، ایندکس محتوا نیست |
| OpenAPI مشترک با فرانت | Swagger هست؛ پکیج تایپ مشترک نیست |
| Event bus دامنه | نیست — فراخوانی همزمان Facade |
| Throttler روی AI/Auth | پیاده شده؛ ۴۲۹ با `RATE_LIMIT` |

این فاصله‌ها مسیر اسکوپ ۱ باقی‌مانده (بازیابی رمز واقعی، Sentry، Redis session) را نشان می‌دهند، نه نقص مدل ماژولار فعلی.

---

## ۱۸. توالی استخراج سرویس (آینده)

مرزهای فعلی طوری هستند که بدون شکستن فرانت قابل استخراج‌اند، به‌شرط ثابت ماندن مسیرهای `/api/v1`:

| اولویت | کاندید | محرک |
|---|---|---|
| ۱ | `ai-service` | latency LLM، استریم، GPU |
| ۲ | نشست روی Redis | بیش از یک اینستنس API |
| ۳ | `notification-service` | SMS/Push واقعی |
| ۴ | `billing-service` | اشتراک و درگاه |
| ۵ | Media + RustFS | آپلود تکلیف |

تا آن زمان یک فرآیند Nest، یک Postgres، و Facade به‌جای شبکه داخلی کافی است.

---

## ۱۹. تصمیم‌های معماری تثبیت‌شده در کد

1. **یک زبان (TypeScript)** برای وب و API.
2. **Modular Monolith** با Facade؛ Analytics خواننده خالص است.
3. **Postgres تنها منبع حقیقت** برای هویت، خانواده، گفتگو، پیوست، سهمیه و اشتراک؛ باینری عکس در RustFS.
4. **امتیاز پیشرفت = تابع مشارکت در معلم هوشمند** تا وقتی آزمون جدا وجود ندارد.
5. **روز تقویمی تهران** برای سهمیه و نمودار هفتگی.
6. **LLM پشت interface** تا تعویض base URL/مدل بدون تغییر دامنه ممکن باشد.
7. **کد دعوت دانش‌آموز** به‌جای جستجوی ایمیل برای پیوند خانواده.
8. **پروکسی همسان‌مبدأ** تا مرورگر CORS پیچیده برای JSON روزمره نبیند (CORS روی API همچنان برای origin وب تنظیم شده).

---

## ۲۰. نقشه سریع فایل‌های کلیدی

| موضوع | فایل |
|---|---|
| محدودسازی نرخ | `backend/src/common/http/throttler-behind-proxy.guard.ts` |
| Bootstrap HTTP | `backend/src/main.ts` |
| اسکیما DB | `backend/prisma/schema.prisma` |
| گارد JWT | `backend/src/common/auth/auth.guard.ts` |
| هویت | `backend/src/modules/identity/application/identity.facade.ts` |
| توکن و refresh | `backend/src/modules/identity/infrastructure/token.service.ts` |
| پروفایل عمومی | `backend/src/modules/profile/application/profile.facade.ts` |
| بیلینگ | `backend/src/modules/billing/application/billing.facade.ts` |
| رسانه | `backend/src/modules/media/application/media.facade.ts` |
| چت / SSE / OCR | `backend/src/modules/ai-tutor/application/send-message.use-case.ts` |
| آپلود تکلیف | `backend/src/modules/ai-tutor/application/upload-attachment.use-case.ts` |
| مونتاژ پیشرفت | `backend/src/modules/analytics/application/assemble-progress.use-case.ts` |
| کلاینت HTTP | `frontend/src/lib/api/client.ts` |
| کلاینت چت SSE | `frontend/src/lib/api/chat.ts` |
| نشست | `frontend/src/stores/auth-store.ts` |
| Compose کامل | `docker-compose.yml` |

---


## ۲۱. پنل دانشآموز (فازهای ۰ تا ۷)

همه فازهای نقشه docs/roadmap/student-panel/ پیادهمسازی شدهاند. وضعیت as-built:

| قابلیت | ماژول / مسیر | منبع واقعی |
|---|---|---|
| دسکتاپ ویجتی | analytics → /dashboard/desktop, /dashboard/prefs | application/get-desktop.use-case.ts, frontend/src/components/desktop/ |
| جلسات و آمار مطالعه | workspace → /study/* | domain/study-session.ts, domain/study-stats.ts |
| آزمون، نمره و تحلیل | exam → /exams/*/attempts, /exams/analysis | application/*attempt*.use-case.ts |
| معلم RAG و عامل ابزاری | knowledge + ai-tutor | AgentRunner, createTutorTools, SearchKnowledgeUseCase |
| برنامهریز هوشمند | analytics + workspace → /study/plans/* | application/planner/generate-study-plan.use-case.ts |
| پیامرسان دمو | messaging → /messaging/* | application/messaging.use-cases.ts, domain/thread.ts |
| تخمین رتبه و کارنامه | analytics → /dashboard/student/estimate, /reports/report-card/* | domain/rank-estimate.ts, infrastructure/report-card.pdf.ts |
| تاریخچه گفتگو | ai-tutor → /conversations?q&page&archived, PATCH /conversations/:id | application/list-conversations.use-case.ts, update-conversation.use-case.ts |

نکات معماری جدید:

- AgentRunner با AGENT_MAX_STEPS / AGENT_TIMEOUT_MS محدود است؛ ابزارها فقط از allowlist مشخص اجرا میشوند. خطای ابزار بهصورت پیام امن به مدل برمیگردد و محتوایی لاگ نمیشود.
- جستجوی برداری از pgvector با $queryRaw پارامتره استفاده میکند؛ نبود کلید embeddingRetrieval را بدون خطای بوت خاموش میکند (RAG_ENABLED, EMBEDDING_*).
- پیامرسان در production replyخودکار ندارد (MESSAGING_DEMO_AUTOREPLY فقط غیر production). حساب پشتیبانی از MESSAGING_SUPPORT_USER_ID یا نخستین platform_admin گرفته میشود.
- تخمین رتبه همیشه official:false و دارای disclaimer صریح است؛ با کمتر از ۳ آزمون یا ۵ روز مطالعه enabled:false برگردانده میشود (RANK_ESTIMATION_ENABLED).
- GET /conversations بدون پارامتر صفحهمبندی همان آرایه قدیمی را میدهد؛ با q/page/pageSize/archived شکل items/total/page/pageSize برگردانده میشود.
- PDF کارنامه از همان فونت NotoNaskhArabic-Regular.ttf و RTL helper هفتگی استفاده میکند.

---
**نگهداری این سند:** با هر ماژول جدید، جدول جدید، یا اتصال واقعی Redis/RustFS/Billing همین فایل را به‌روز کنید تا از سند پیشنهاد (`edusmart-backend-architecture.md`) جدا و قابل اتکا بماند.
