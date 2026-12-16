"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { downloadReportCardPdf } from "@/lib/api/reports";

export function ReportPdfButton({
  studentId,
  period,
}: {
  studentId: string;
  period: { from?: string; to?: string };
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await downloadReportCardPdf(studentId, period);
          } catch (err) {
            setError(err instanceof Error ? err.message : "دانلود ناموفق بود. دوباره تلاش کنید.");
          } finally {
            setBusy(false);
          }
        }}
        className="btn-secondary btn-compact disabled:opacity-60"
      >
        <Download className="h-4 w-4" aria-hidden />
        {busy ? "در حال تهیه…" : "دانلود PDF"}
      </button>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
