-- CreateTable
CREATE TABLE "rank_benchmarks" (
    "id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "track" TEXT NOT NULL,
    "traz" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'seed',

    CONSTRAINT "rank_benchmarks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "rank_benchmarks_year_track_rank_idx" ON "rank_benchmarks"("year", "track", "rank");

-- CreateIndex
CREATE UNIQUE INDEX "rank_benchmarks_year_track_traz_key" ON "rank_benchmarks"("year", "track", "traz");
