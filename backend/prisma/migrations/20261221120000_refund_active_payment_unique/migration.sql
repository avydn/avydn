-- Refund concurrency (avydn/avydn#242): at most one ACTIVE refund request per
-- payment. The status set mirrors ACTIVE_REFUND_STATUSES in
-- prisma-billing.repository.ts / in-memory-billing.repository.ts
-- (pending_review, approved, processing, refunded). A rejected/failed request
-- leaves the set, so the payer can request again.
--
-- Deploy note: this is a plain unique index (Prisma migrations run in a
-- transaction, so CONCURRENTLY is not possible). If an existing database
-- already holds duplicate active rows the migration fails safely with a
-- unique-violation and rolls back. Detect them first with:
--   SELECT payment_id, count(*) FROM refund_requests
--   WHERE status IN ('pending_review','approved','processing','refunded')
--   GROUP BY payment_id HAVING count(*) > 1;
-- Resolve manually (reject/complete the older rows) before deploying. No
-- destructive cleanup is done here.
CREATE UNIQUE INDEX "refund_requests_active_payment_unique"
    ON "refund_requests" ("payment_id")
    WHERE "status" IN ('pending_review', 'approved', 'processing', 'refunded');
