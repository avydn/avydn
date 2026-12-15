# EDU / Novis

پلتفرم هوشمند آموزشی **Novis (نوویس)** برای پایه‌های **اول تا دوازدهم** نظام آموزش و پرورش ایران.

## قابلیت‌های پیاده‌سازی‌شده

بک‌اند پروژه با NestJS، Fastify، PostgreSQL و Prisma پیاده‌سازی شده و API مستند Swagger در اختیار کلاینت قرار می‌دهد.

- ثبت‌نام و ورود دانش‌آموز و والد با ایمیل و گذرواژه
- صدور access token و refresh token، نوسازی نشست، خروج و ابطال refresh token
- درخواست بازیابی گذرواژه و تأیید ایمیل با توکن یک‌بارمصرف و ارسال ایمیل تراکنشی (درایور کنسول در توسعه، SMTP در پروداکشن)
- احراز هویت Bearer JWT برای مسیرهای محافظت‌شده
- مشاهده و ویرایش پروفایل کاربر و تکمیل فرایند آغاز به‌کار دانش‌آموز
- ثبت پایه، رشته، دروس، شماره تلفن و کد دعوت دانش‌آموز
- اتصال والد به فرزند با کد دعوت و مشاهده فهرست فرزندان متصل
- گفت‌وگو با معلم هوشمند برای دانش‌آموزان، شامل ایجاد، مشاهده، فهرست‌کردن و حذف گفت‌وگوها
- ارسال پیام به معلم هوشمند با راهنمایی سقراطی فارسی و اعمال سهمیهٔ روزانهٔ پرسش
- داشبورد پیشرفت دانش‌آموز، شامل امتیاز کلی و درسی، روند هفتگی، فعالیت‌ها، نقاط قوت و نیازمند تمرین و برنامهٔ مطالعه
- داشبورد والد برای فرزند متصل و گزارش‌های پیشرفت
- تولید و دریافت گزارش هفتگی پیشرفت در قالب PDF
- endpointهای سلامت سرویس و آمادگی اتصال پایگاه داده
- اعتبارسنجی ورودی‌ها، پاسخ‌های خطای ساخت‌یافته، ثبت لاگ
- محدودسازی نرخ درخواست: سقف سخت‌گیرانه روی ورود/ثبت‌نام و ارسال پیام معلم هوشمند؛ پاسخ `429 RATE_LIMIT`

## پوشش تحصیلی

- دوره ابتدایی: پایه‌های اول تا ششم
- متوسطه اول: پایه‌های هفتم تا نهم
- متوسطه دوم: پایه‌های دهم تا دوازدهم (با رشته‌های نظری)

کتب درسی رسمی سازمان پژوهش در کاتالوگ `frontend/src/lib/curriculum` تعریف شده‌اند.

## API

مسیرهای API با پیشوند `/api/v1` در دسترس‌اند؛ مسیرهای سلامت از این پیشوند مستثنا هستند. مستندات تعاملی Swagger پس از اجرای برنامه در `/docs` ارائه می‌شود.

| حوزه | مسیرهای اصلی |
|---|---|
| سلامت | `GET /health`، `GET /ready` |
| احراز هویت | `POST /api/v1/auth/register`، `/login`، `/refresh`، `/logout`، `/password/reset`، `/password/reset/confirm`، `/email/verify`، `/email/resend` |
| پروفایل | `GET/PATCH /api/v1/me`، `GET /api/v1/me/children`، `PATCH /api/v1/me/study-target` |
| پرداخت | `GET /api/v1/billing/plans`، `POST /api/v1/billing/checkout`، `GET /api/v1/billing/subscription`، `/quota`، `/receipt`، `GET /api/v1/billing/callback/zarinpal`، `POST /api/v1/billing/webhooks/zarinpal` (سندباکس فقط غیرپروداکشن) |
| معلم هوشمند | `GET/POST /api/v1/conversations`، `GET /api/v1/conversations/quota`، `GET/PATCH/DELETE /api/v1/conversations/:id`، `POST /api/v1/conversations/:id/messages`، `POST /api/v1/conversations/:id/attachments`، `GET /api/v1/conversations/:id/export` |
| دانش (RAG) | `POST /api/v1/knowledge/documents`، `/documents/text`، `GET /api/v1/knowledge/documents`، `GET/DELETE /api/v1/knowledge/documents/:id`، `POST /api/v1/knowledge/documents/:id/reindex`، `POST /api/v1/knowledge/search` |
| آزمون و بانک سؤال | `GET/POST /api/v1/exams`، `POST /api/v1/exams/generate`، `GET /api/v1/exams/quota`، `GET/PATCH/DELETE /api/v1/exams/:id`، `GET /api/v1/exams/:id/pdf`، تلاش‌ها (`POST /exams/:id/attempts`، ذخیره خودکار، `submit`، `result`، `analysis`، `analytics`) و `CRUD /api/v1/question-bank` |
| مطالعه، وظایف و برنامه | `GET/POST /api/v1/tasks`، `GET /api/v1/tasks/calendar`، `GET/PATCH/DELETE /api/v1/tasks/:id`، `POST/GET/PATCH/DELETE /api/v1/study/sessions`، `GET /api/v1/study/stats`، `POST /api/v1/study/plans/generate`، `GET/PATCH/DELETE /api/v1/study/plans/:id`، `POST /api/v1/study/plans/:id/apply` |
| پیام‌رسانی | `GET/POST /api/v1/messaging/threads`، `GET /api/v1/messaging/threads/:id`، `GET/POST /api/v1/messaging/threads/:id/messages`، `POST /api/v1/messaging/threads/:id/read` |
| تحلیل و گزارش | `GET /api/v1/dashboard/student`، `GET /api/v1/dashboard/parent/:studentId`، `/student/estimate`، `/desktop`، `GET/PUT /api/v1/dashboard/prefs`، `GET /api/v1/reports/weekly/:studentId`، `GET /api/v1/reports/report-card/:studentId` (+ `pdf`) |

بیشتر مسیرهای پروفایل، معلم هوشمند، تحلیل و گزارش به هدر `Authorization: Bearer <access-jwt>` نیاز دارند.

## Docker (development)

وب، API، PostgreSQL، Redis و RustFS (ذخیره‌ساز اشیای S3-compatible) داخل Docker اجرا می‌شوند. Nginx تنها پورت منتشرشده روی میزبان است و فرانت‌اند و بک‌اند با watch به‌روز می‌شوند.

```bash
cp .env.dev.example .env.dev
docker compose --env-file .env.dev -f docker-compose.dev.yml up --build
```

| مسیر | سرویس |
|---|---|
| http://localhost/ | وب (Next.js) |
| http://localhost/api/v1/... | API |
| http://localhost/docs | Swagger |
| http://localhost/health | سلامت API |
| http://localhost/novis/... | فایل‌های ذخیره‌شده (RustFS) |

اگر `HTTP_PORT` را در `.env.dev` عوض کردید، `CORS_ORIGIN`، `API_PUBLIC_URL`، `APP_PUBLIC_URL` و `MINIO_PUBLIC_PORT` را هم با همان پورت هم‌خوان کنید.

اجرای اختیاری روی میزبان (بدون Nginx): زیرساخت را با `backend/docker-compose.yml` بالا بیاورید و از `backend/.env.example` و `frontend/.env.example` استفاده کنید.

## Docker (production)

وب، API، PostgreSQL، Redis و RustFS را با هم اجرا می‌کند. Nginx تنها ورودی عمومی است:

- `http://localhost/` برای فرانت‌اند
- `http://localhost/api/v1/...` برای بک‌اند
- پورت‌های داخلی API، وب، PostgreSQL، Redis و RustFS روی میزبان منتشر نمی‌شوند.

```bash
cp .env.example .env
docker compose up --build
```

## CI/CD

مخزن روی GitHub میزبانی می‌شود. ورک‌فلو GitHub Actions (`.github/workflows/ci.yml`)
جاب‌های `backend`، `frontend`، `docker` و `integration` را عیناً از `.gitlab-ci.yml`
بازتاب می‌دهد؛ فایل GitLab و `ops/ci/README.md` مرجع رانر خودمیزبان سابق‌اند.
برای سخت‌گیری، همین چهار جاب را در branch protection به‌عنوان required check فعال کنید.
استقرار استیجینگ با همان ترتیب backup → up → migrate → seed → بررسی سلامت،
از چک‌اوت سرور با `sh ops/staging/deploy.sh` انجام می‌شود. استقرار پروداکشن
خودکار نیست. جزئیات: `ops/staging/README.md`.
