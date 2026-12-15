# 02 — Data model

All changes are additive. Apply migrations in phase order. Never edit generated Prisma output.

Workflow per phase:

```bash
cd backend
npx prisma migrate dev --name <phase_name>
npx prisma generate
npx prisma validate
```

For staging later: backup first (`sh ops/postgres/backup.sh`), then `npx prisma migrate deploy` per `novis-staging`. Do not run remote migrations from a local checkout.

## 1. Study sessions and plans (phase 0/1/4)

```prisma
enum StudySessionSource {
  manual
  timer
  task
  pomodoro
}

model StudySession {
  id              String             @id @default(uuid()) @db.Uuid
  studentId       String             @map("student_id") @db.Uuid
  subject         String
  topic           String?
  taskId          String?            @map("task_id") @db.Uuid
  startedAt       DateTime           @map("started_at")
  endedAt         DateTime?          @map("ended_at")
  durationMinutes Int                @map("duration_minutes")
  focusScore      Int?               @map("focus_score") // 1..5
  source          StudySessionSource @default(manual)
  note            String?
  createdAt       DateTime           @default(now()) @map("created_at")
  updatedAt       DateTime           @updatedAt @map("updated_at")

  student Student @relation(fields: [studentId], references: [userId], onDelete: Cascade)
  task    Task?   @relation(fields: [taskId], references: [id], onDelete: SetNull)

  @@index([studentId, startedAt])
  @@index([studentId, subject])
  @@index([taskId])
  @@map("study_sessions")
}

enum StudyPlanStatus {
  draft
  active
  archived
}

enum StudyPlanOrigin {
  agent
  manual
}

model StudyPlan {
  id          String          @id @default(uuid()) @db.Uuid
  studentId   String          @map("student_id") @db.Uuid
  title       String
  weekStart   DateTime        @map("week_start") @db.Date
  status      StudyPlanStatus @default(draft)
  origin      StudyPlanOrigin @default(agent)
  rationale   String?
  modelMeta   Json?           @map("model_meta")
  createdAt   DateTime        @default(now()) @map("created_at")
  updatedAt   DateTime        @updatedAt @map("updated_at")

  student Student         @relation(fields: [studentId], references: [userId], onDelete: Cascade)
  items   StudyPlanItem[]

  @@index([studentId, weekStart])
  @@index([studentId, status])
  @@map("study_plans")
}

model StudyPlanItem {
  id              String   @id @default(uuid()) @db.Uuid
  planId          String   @map("plan_id") @db.Uuid
  day             DateTime @db.Date
  subject         String
  topic           String?
  title           String
  durationMinutes Int      @map("duration_minutes")
  kind            TaskKind @default(study)
  taskId          String?  @map("task_id") @db.Uuid
  sortOrder       Int      @default(0) @map("sort_order")

  plan StudyPlan @relation(fields: [planId], references: [id], onDelete: Cascade)
  task Task?     @relation(fields: [taskId], references: [id], onDelete: SetNull)

  @@index([planId, day, sortOrder])
  @@map("study_plan_items")
}
```

Relation additions (add these fields to the **existing** models; the blocks below are excerpts, not full replacements):

```prisma
model Student {
  // ... existing fields ...
  dashboardPrefsJson       Json? @map("dashboard_prefs_json")
  weeklyStudyTargetMinutes Int?  @map("weekly_study_target_minutes")
  studySessions            StudySession[]
  studyPlans               StudyPlan[]
  examAttempts             ExamAttempt[]
}

model Task {
  // ... existing fields ...
  studySessions StudySession[]
  planItems     StudyPlanItem[]
}

model User {
  // ... existing fields ...
  threadParticipants ThreadParticipant[]
  directMessages     DirectMessage[]
}
```

`dashboardPrefsJson` shape (validated server-side, never trusted blindly):

```json
{
  "version": 1,
  "widgets": [
    { "id": "greeting", "visible": true, "order": 0 },
    { "id": "studyToday", "visible": true, "order": 1 }
  ]
}
```

Allowed ids: `greeting`, `studyToday`, `todayTasks`, `activePlan`, `weakTopics`, `nextExam`, `lastExamScore`, `rankEstimate`, `weeklyTrend`, `tutorQuickAsk`, `messagesUnread`. Unknown ids are dropped; missing ids are appended with defaults.

## 2. Exam attempts (phase 0/2)

```prisma
enum ExamAccess {
  owner
  cohort
  public
}

model Exam {
  // ... existing fields ...
  access          ExamAccess @default(owner)
  durationMinutes Int?       @map("duration_minutes")
  attempts        ExamAttempt[]
}

enum ExamAttemptStatus {
  in_progress
  submitted
  graded
}

model ExamAttempt {
  id              String            @id @default(uuid()) @db.Uuid
  examId          String            @map("exam_id") @db.Uuid
  studentId       String            @map("student_id") @db.Uuid
  status          ExamAttemptStatus @default(in_progress)
  startedAt       DateTime          @map("started_at")
  submittedAt     DateTime?         @map("submitted_at")
  gradedAt        DateTime?         @map("graded_at")
  durationSeconds Int?              @map("duration_seconds")
  score           Decimal?          @db.Decimal(6, 2)
  maxScore        Int               @map("max_score")
  correctCount    Int               @default(0) @map("correct_count")
  wrongCount      Int               @default(0) @map("wrong_count")
  blankCount      Int               @default(0) @map("blank_count")
  createdAt       DateTime          @default(now()) @map("created_at")
  updatedAt       DateTime          @updatedAt @map("updated_at")

  exam    Exam         @relation(fields: [examId], references: [id], onDelete: Cascade)
  student Student      @relation(fields: [studentId], references: [userId], onDelete: Cascade)
  answers ExamAnswer[]

  @@index([studentId, startedAt])
  @@index([examId, studentId])
  @@index([examId, status])
  @@map("exam_attempts")
}

enum ExamGrader {
  auto
  llm
  teacher
  parent
}

model ExamAnswer {
  id             String      @id @default(uuid()) @db.Uuid
  attemptId      String      @map("attempt_id") @db.Uuid
  examQuestionId String      @map("exam_question_id") @db.Uuid
  selectedKey    String?     @map("selected_key")
  essayText      String?     @map("essay_text")
  isCorrect      Boolean?    @map("is_correct")
  awardedPoints  Decimal?    @db.Decimal(6, 2) @map("awarded_points")
  grader         ExamGrader?
  gradedAt       DateTime?   @map("graded_at")
  updatedAt      DateTime    @updatedAt @map("updated_at")

  attempt      ExamAttempt  @relation(fields: [attemptId], references: [id], onDelete: Cascade)
  examQuestion ExamQuestion @relation(fields: [examQuestionId], references: [id], onDelete: Cascade)

  @@unique([attemptId, examQuestionId])
  @@index([examQuestionId])
  @@map("exam_answers")
}

model ExamQuestion {
  // ... existing fields ...
  answers ExamAnswer[]
}
```

Notes:

- `score`/`awardedPoints` are `Decimal(6,2)`; read them as strings in Prisma and convert in the domain with a fixed precision rule (2 decimals) to keep unit tests deterministic.
- `maxScore` is denormalized at attempt start from the exam's question points.
- Only one `in_progress` attempt per `(examId, studentId)`; enforce in the use case plus a partial unique index in raw SQL if needed.

## 3. Knowledge / RAG (phase 0/3)

```prisma
enum KnowledgeSourceType {
  textbook
  question_bank
  note
  past_exam
}

enum KnowledgeDocStatus {
  pending
  processing
  ready
  failed
}

model KnowledgeDocument {
  id              String              @id @default(uuid()) @db.Uuid
  title           String
  subject         String
  grade           Int?
  track           String?
  sourceType      KnowledgeSourceType @default(textbook)
  sourceId        String?             @map("source_id") @db.Uuid
  objectKey       String?             @map("object_key")
  mime            String?
  contentHash     String?             @unique @map("content_hash")
  status          KnowledgeDocStatus  @default(pending)
  chunkCount      Int                 @default(0) @map("chunk_count")
  errorMessage    String?             @map("error_message")
  createdByUserId String?             @map("created_by_user_id") @db.Uuid
  createdAt       DateTime            @default(now()) @map("created_at")
  updatedAt       DateTime            @updatedAt @map("updated_at")

  chunks KnowledgeChunk[]

  @@index([subject, grade, status])
  @@index([sourceType])
  @@index([createdByUserId])
  @@map("knowledge_documents")
}

model KnowledgeChunk {
  id           String  @id @default(uuid()) @db.Uuid
  documentId   String  @map("document_id") @db.Uuid
  chunkIndex   Int     @map("chunk_index")
  content      String
  tokenCount   Int     @map("token_count")
  embedding    Unsupported("vector(1536)")?
  metadataJson Json?   @map("metadata_json")

  document KnowledgeDocument @relation(fields: [documentId], references: [id], onDelete: Cascade)

  @@unique([documentId, chunkIndex])
  @@index([documentId])
  @@map("knowledge_chunks")
}
```

Raw SQL migration is required (Prisma cannot declare the extension or HNSW index):

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw
  ON knowledge_chunks
  USING hnsw (embedding vector_cosine_ops);
```

Prisma migration file: create the tables with `prisma migrate dev --create-only`, then prepend the extension statement before table creation and append the index after. Never use `migrate reset` on shared databases.

Search query (parameterized, no string interpolation):

```sql
SELECT c.id,
       c.content,
       c.metadata_json,
       d.id AS document_id,
       d.title,
       d.subject,
       d.grade,
       1 - (c.embedding <=> $1::vector) AS score
FROM knowledge_chunks c
JOIN knowledge_documents d ON d.id = c.document_id
WHERE d.status = 'ready'
  AND ($2::text IS NULL OR d.subject = $2)
  AND ($3::int  IS NULL OR d.grade = $3)
  AND c.embedding IS NOT NULL
ORDER BY c.embedding <=> $1::vector
LIMIT $4;
```

If `EMBEDDING_DIMENSIONS` changes, add a new migration that drops/recreates the column and index, then call the reindex endpoint. Document this in the model comment.

## 4. Messaging (phase 0/5)

```prisma
enum ThreadParticipantRole {
  student
  support
  teacher
}

model MessageThread {
  id              String    @id @default(uuid()) @db.Uuid
  subject         String    @default("پشتیبانی Novis")
  createdByUserId String    @map("created_by_user_id") @db.Uuid
  lastMessageAt   DateTime  @map("last_message_at")
  createdAt       DateTime  @default(now()) @map("created_at")
  updatedAt       DateTime  @updatedAt @map("updated_at")

  participants ThreadParticipant[]
  messages     DirectMessage[]

  @@index([lastMessageAt])
  @@map("message_threads")
}

model ThreadParticipant {
  threadId   String                 @map("thread_id") @db.Uuid
  userId     String                 @map("user_id") @db.Uuid
  role       ThreadParticipantRole
  lastReadAt DateTime?              @map("last_read_at")
  joinedAt   DateTime               @default(now()) @map("joined_at")

  thread MessageThread @relation(fields: [threadId], references: [id], onDelete: Cascade)
  user   User          @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([threadId, userId])
  @@index([userId])
  @@map("thread_participants")
}

model DirectMessage {
  id        String   @id @default(uuid()) @db.Uuid
  threadId  String   @map("thread_id") @db.Uuid
  senderId  String   @map("sender_id") @db.Uuid
  content   String
  createdAt DateTime @default(now()) @map("created_at")

  thread MessageThread @relation(fields: [threadId], references: [id], onDelete: Cascade)
  sender User          @relation(fields: [senderId], references: [id], onDelete: Cascade)

  @@index([threadId, createdAt])
  @@map("direct_messages")
}
```

Naming note: `Message` already belongs to tutor chat. Do not reuse it for messenger.

## 5. Chat history (phase 0/7)

```prisma
model Conversation {
  // ... existing fields ...
  archivedAt DateTime? @map("archived_at")
  @@index([studentId, archivedAt])
}
```

## 6. Rank benchmark (phase 0/6)

```prisma
model RankBenchmark {
  id     String @id @default(uuid()) @db.Uuid
  year   Int
  track  String
  traz   Int
  rank   Int
  source String @default("seed")

  @@unique([year, track, traz])
  @@index([year, track, rank])
  @@map("rank_benchmarks")
}
```

Seed: `backend/prisma/seed-rank-benchmarks.ts`, idempotent upsert by `(year, track, traz)`, `source="illustrative"` unless a verified dataset is provided. Add npm script `prisma:seed:rank` mirroring `prisma:seed:questions`.

## Migration order

| Order | Migration | Contents |
|---|---|---|
| 1 | `<date>_study_sessions_plans` | enums, `study_sessions`, `study_plans`, `study_plan_items`, Student columns/relations, Task relations |
| 2 | `<date>_exam_attempts` | `exam_access`, `exam_attempt_status`, `exam_grader`, Exam columns, `exam_attempts`, `exam_answers` |
| 3 | `<date>_knowledge_rag` | enums, documents, chunks, `CREATE EXTENSION`, HNSW index |
| 4 | `<date>_messaging` | enums, threads, participants, direct messages, User relations |
| 5 | `<date>_conversation_archive` | `conversations.archived_at` + index |
| 6 | `<date>_rank_benchmarks` | table + indexes |

Splitting is intentional: a failure in the vector migration does not block study/messaging deploys. Keep each migration small and reviewable.

## Backfill and compatibility

- Existing `Exam` rows get `access=owner` and `durationMinutes=null` by default — safe.
- Existing `Conversation` rows get `archivedAt=null` — safe.
- Existing `Student` rows get `dashboardPrefsJson=null`; the API serves defaults.
- No data migration is required for study/messaging/rank; they start empty.
- Seed only demo content in non-production. Question bank seeding stays as-is.

## Rollback

- Each phase can be disabled with its feature flag without reverting the schema.
- Dropping tables is a separate, reviewed migration; never combine with feature removal.
- If a migration must be rolled back on staging, restore from the pre-deploy backup rather than editing migration history.
