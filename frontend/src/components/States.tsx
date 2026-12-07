import type { ReactNode } from "react";
import { IconAlert } from "./Icons";

// 加载 / 错误 / 空状态占位（feedback.md / writing.md）
export function Loading({ label = "加载中…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center justify-center gap-3 py-14 text-muted">
      <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-line border-t-clay" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
    >
      <IconAlert size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <span className="font-medium">加载失败：</span>
        <span className="break-words">{msg}</span>
      </div>
    </div>
  );
}

export function Empty({ label = "暂无数据", action }: { label?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-14 text-center">
      <p className="max-w-md text-sm text-muted">{label}</p>
      {action}
    </div>
  );
}
