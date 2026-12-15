-- Async OCR on BullMQ/Redis queue (avydn/avydn#7): trackable job status on
-- the attachment row (pending=queued, processing, ok=done, failed) plus
-- attempt/error bookkeeping. Sanitized error codes only, no file contents.

-- AlterEnum
ALTER TYPE "OcrStatus" ADD VALUE 'processing';

-- AlterTable
ALTER TABLE "message_attachments"
    ADD COLUMN "ocr_attempts" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "ocr_error_code" TEXT,
    ADD COLUMN "ocr_job_id" TEXT,
    ADD COLUMN "ocr_started_at" TIMESTAMP(3),
    ADD COLUMN "ocr_finished_at" TIMESTAMP(3),
    ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "message_attachments_ocr_job_id_key" ON "message_attachments"("ocr_job_id");

-- CreateIndex
CREATE INDEX "message_attachments_ocr_status_idx" ON "message_attachments"("ocr_status");
