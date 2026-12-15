-- Restore the HNSW index dropped by 20261208134803_messaging (#18).
-- HNSW index is not expressible in schema.prisma (Unsupported vector type);
-- prisma migrate dev dropped it once (20261208134803_messaging) because it
-- looked like drift. Never drop it again: if a future `migrate dev`
-- generates a DROP for this index, delete that line before committing
-- (see the warning on KnowledgeChunk in schema.prisma). The e2e suite
-- asserts this index exists after `migrate deploy`.
-- Without CONCURRENTLY, because Prisma runs migrations in a transaction.
-- Ops note: on a large knowledge_chunks table, pre-create the index with
-- CREATE INDEX CONCURRENTLY before deploy; this statement then no-ops.
CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw
  ON "knowledge_chunks" USING hnsw (embedding vector_cosine_ops);
