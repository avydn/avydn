-- One in_progress attempt per (exam, student) (#240): the start use case is
-- check-then-insert, so without this index two parallel starts could both
-- pass the pre-check and create duplicate active attempts.
-- This partial unique index is not expressible in schema.prisma, so
-- `prisma migrate dev` may treat it as drift and generate a DROP INDEX:
-- never commit that line (see the warning on ExamAttempt in schema.prisma).
-- Deploy note: if the target database already holds duplicate in_progress
-- rows for the same (exam_id, student_id), this statement fails. Resolve them
-- first (submit or close the older attempt) instead of dropping the index.
CREATE UNIQUE INDEX "exam_attempts_active_unique"
  ON "exam_attempts" ("exam_id", "student_id")
  WHERE "status" = 'in_progress';
