import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "./Icons";

/** 全屏浮层：K线图横屏查看 / 移动端友好 */
export function FullscreenOverlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全屏 K 线"
      className="fixed inset-0 z-50 flex flex-col bg-cream"
    >
      <div className="glass-bar flex items-center justify-between border-b px-4 py-3">
        <span className="text-sm font-semibold text-ink">全屏 K 线</span>
        <button
          onClick={onClose}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs font-medium text-ink transition hover:border-clay/50 hover:text-clay active:scale-[0.98]"
        >
          <IconClose size={14} />
          <span>退出全屏</span>
        </button>
      </div>
      <div className="min-h-0 flex-1 p-2 sm:p-4">{children}</div>
    </div>,
    document.body,
  );
}
