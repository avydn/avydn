-- CreateEnum
CREATE TYPE "QuestionVisibility" AS ENUM ('catalog', 'shared', 'private');

-- AlterTable
ALTER TABLE "question_bank_items"
ADD COLUMN "owner_user_id" UUID,
ADD COLUMN "visibility" "QuestionVisibility" NOT NULL DEFAULT 'catalog';

-- CreateIndex
CREATE INDEX "question_bank_items_owner_user_id_idx" ON "question_bank_items"("owner_user_id");

-- CreateIndex
CREATE INDEX "question_bank_items_visibility_idx" ON "question_bank_items"("visibility");

-- AddForeignKey
ALTER TABLE "question_bank_items"
ADD CONSTRAINT "question_bank_items_owner_user_id_fkey"
FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
