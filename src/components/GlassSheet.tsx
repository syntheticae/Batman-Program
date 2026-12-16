import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface GlassSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function GlassSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: GlassSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] flex items-end justify-center overflow-hidden bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass-floating no-scrollbar w-full max-w-[440px] max-h-[86dvh] overflow-y-auto rounded-t-[28px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-white/25" />
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif-hero truncate text-[28px] leading-none text-white">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 truncate text-xs text-white/50">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="glass-circle h-9 w-9 shrink-0 text-white/80"
          >
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
