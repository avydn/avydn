-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('multiple_choice', 'essay');

-- CreateEnum
CREATE TYPE "QuestionDifficulty" AS ENUM ('easy', 'medium', 'hard', 'konkoor');

-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('draft', 'ready', 'archived');

-- CreateTable
CREATE TABLE "question_bank_items" (
    "id" UUID NOT NULL,
    "type" "QuestionType" NOT NULL,
    "difficulty" "QuestionDifficulty" NOT NULL,
    "grade" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "stem" TEXT NOT NULL,
    "choices_json" JSONB,
    "correct_key" TEXT,
    "essay_rubric" TEXT,
    "source" TEXT NOT NULL,
    "year" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_bank_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" UUID NOT NULL,
    "creator_user_id" UUID NOT NULL,
    "owner_student_id" UUID,
    "title" TEXT NOT NULL,
    "grade" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "topic" TEXT,
    "difficulty" "QuestionDifficulty",
    "status" "ExamStatus" NOT NULL DEFAULT 'ready',
    "question_count" INTEGER NOT NULL,
    "include_answer_key" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_questions" (
    "id" UUID NOT NULL,
    "exam_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "exam_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_creation_quotas" (
    "user_id" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "exams_created" INTEGER NOT NULL DEFAULT 0,
    "exams_limit" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_creation_quotas_pkey" PRIMARY KEY ("user_id","month")
);

-- CreateIndex
CREATE INDEX "question_bank_items_subject_grade_difficulty_idx" ON "question_bank_items"("subject", "grade", "difficulty");

-- CreateIndex
CREATE INDEX "question_bank_items_type_idx" ON "question_bank_items"("type");

-- CreateIndex
CREATE INDEX "question_bank_items_topic_idx" ON "question_bank_items"("topic");

-- CreateIndex
CREATE INDEX "question_bank_items_is_active_idx" ON "question_bank_items"("is_active");

-- CreateIndex
CREATE INDEX "exams_creator_user_id_created_at_idx" ON "exams"("creator_user_id", "created_at");

-- CreateIndex
CREATE INDEX "exams_owner_student_id_idx" ON "exams"("owner_student_id");

-- CreateIndex
CREATE INDEX "exams_subject_grade_idx" ON "exams"("subject", "grade");

-- CreateIndex
CREATE INDEX "exam_questions_exam_id_sort_order_idx" ON "exam_questions"("exam_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "exam_questions_exam_id_question_id_key" ON "exam_questions"("exam_id", "question_id");

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_creator_user_id_fkey" FOREIGN KEY ("creator_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_owner_student_id_fkey" FOREIGN KEY ("owner_student_id") REFERENCES "students"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_questions" ADD CONSTRAINT "exam_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "question_bank_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_creation_quotas" ADD CONSTRAINT "exam_creation_quotas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
