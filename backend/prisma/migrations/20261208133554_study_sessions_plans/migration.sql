-- CreateEnum
CREATE TYPE "StudySessionSource" AS ENUM ('manual', 'timer', 'task', 'pomodoro');

-- CreateEnum
CREATE TYPE "StudyPlanStatus" AS ENUM ('draft', 'active', 'archived');

-- CreateEnum
CREATE TYPE "StudyPlanOrigin" AS ENUM ('agent', 'manual');

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "dashboard_prefs_json" JSONB,
ADD COLUMN     "weekly_study_target_minutes" INTEGER;

-- CreateTable
CREATE TABLE "study_sessions" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "topic" TEXT,
    "task_id" UUID,
    "started_at" TIMESTAMP(3) NOT NULL,
    "ended_at" TIMESTAMP(3),
    "duration_minutes" INTEGER NOT NULL,
    "focus_score" INTEGER,
    "source" "StudySessionSource" NOT NULL DEFAULT 'manual',
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plans" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "week_start" DATE NOT NULL,
    "status" "StudyPlanStatus" NOT NULL DEFAULT 'draft',
    "origin" "StudyPlanOrigin" NOT NULL DEFAULT 'agent',
    "rationale" TEXT,
    "model_meta" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "study_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_plan_items" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "subject" TEXT NOT NULL,
    "topic" TEXT,
    "title" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "kind" "TaskKind" NOT NULL DEFAULT 'study',
    "task_id" UUID,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "study_plan_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "study_sessions_student_id_started_at_idx" ON "study_sessions"("student_id", "started_at");

-- CreateIndex
CREATE INDEX "study_sessions_student_id_subject_idx" ON "study_sessions"("student_id", "subject");

-- CreateIndex
CREATE INDEX "study_sessions_task_id_idx" ON "study_sessions"("task_id");

-- CreateIndex
CREATE INDEX "study_plans_student_id_week_start_idx" ON "study_plans"("student_id", "week_start");

-- CreateIndex
CREATE INDEX "study_plans_student_id_status_idx" ON "study_plans"("student_id", "status");

-- CreateIndex
CREATE INDEX "study_plan_items_plan_id_day_sort_order_idx" ON "study_plan_items"("plan_id", "day", "sort_order");

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plans" ADD CONSTRAINT "study_plans_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_items" ADD CONSTRAINT "study_plan_items_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "study_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "study_plan_items" ADD CONSTRAINT "study_plan_items_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
