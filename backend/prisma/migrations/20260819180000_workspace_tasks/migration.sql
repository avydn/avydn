-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('urgent', 'important', 'normal');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('todo', 'in_progress', 'done');

-- CreateEnum
CREATE TYPE "TaskKind" AS ENUM ('study', 'homework', 'exam');

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "created_by_user_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "subject" TEXT NOT NULL,
    "due_date" DATE NOT NULL,
    "estimated_minutes" INTEGER NOT NULL,
    "priority" "TaskPriority" NOT NULL DEFAULT 'normal',
    "status" "TaskStatus" NOT NULL DEFAULT 'todo',
    "kind" "TaskKind" NOT NULL DEFAULT 'study',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tasks_student_id_due_date_idx" ON "tasks"("student_id", "due_date");

-- CreateIndex
CREATE INDEX "tasks_student_id_status_idx" ON "tasks"("student_id", "status");

-- CreateIndex
CREATE INDEX "tasks_created_by_user_id_idx" ON "tasks"("created_by_user_id");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
