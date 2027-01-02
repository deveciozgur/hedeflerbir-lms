"use client";

import { useEffect, useState } from "react";
import { FileX2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { previewOf } from "../domain/file-policy";

type PreviewState = "checking" | "ready" | "missing" | "failed";

const MESSAGES = {
  missing: "Dosya sunucuda bulunamadı. Katılımcıdan dosyayı yeniden yüklemesini isteyebilirsin.",
  failed: "Önizleme yüklenemedi. Sayfayı yenile ya da dosyayı indir.",
} as const;

/** Inline preview for PDFs and images; other file types only offer the download button. */
export function SubmissionPreview({ submissionId, fileName }: { submissionId: string; fileName: string | null }) {
  const preview = previewOf(fileName);
  // Keyed: switching to another submission starts over instead of showing the previous one's result.
  return preview ? <PreviewFrame key={submissionId} submissionId={submissionId} fileName={fileName} kind={preview.kind} /> : null;
}

function PreviewFrame({ submissionId, fileName, kind }: { submissionId: string; fileName: string | null; kind: "pdf" | "image" }) {
  const src = `/api/files/submissions/${submissionId}?inline=1`;
  const [state, setState] = useState<PreviewState>("checking");

  // A frame can't report a failed load, so ask first: otherwise a missing file shows as the raw error response.
  useEffect(() => {
    const controller = new AbortController();
    // R2 answers with a redirect to another origin; following it here would need CORS, and it means the record is fine.
    fetch(src, { method: "HEAD", redirect: "manual", signal: controller.signal })
      .then((response) => setState(response.ok || response.type === "opaqueredirect" ? "ready" : response.status === 404 ? "missing" : "failed"))
      .catch(() => {
        if (!controller.signal.aborted) setState("failed");
      });
    return () => controller.abort();
  }, [src]);

  if (state === "checking") return <Skeleton className="h-[28rem] w-full rounded-lg" />;
  if (state !== "ready") {
    return (
      <p role="status" className="flex items-center gap-3 rounded-lg border border-dashed border-border-strong p-5 text-sm text-muted-foreground">
        <FileX2 className="size-5 shrink-0" aria-hidden /> {MESSAGES[state]}
      </p>
    );
  }
  return kind === "pdf" ? (
    <iframe src={src} title={`${fileName} önizleme`} className="h-[28rem] w-full rounded-lg border bg-white" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element -- authenticated per-user file; next/image can't optimize it
    <img src={src} alt={`${fileName} önizlemesi`} onError={() => setState("failed")} className="max-h-[28rem] w-full rounded-lg border object-contain" />
  );
}
