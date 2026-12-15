-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "archived_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "conversations_student_id_archived_at_idx" ON "conversations"("student_id", "archived_at");
