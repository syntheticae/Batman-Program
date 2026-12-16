import { useEffect, type ReactNode } from "react";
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-black/70 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="liquid-glass no-scrollbar w-full max-w-[440px] max-h-[88dvh] overflow-y-auto rounded-t-[28px] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif-hero text-[26px] leading-tight text-white">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 text-xs text-white/60">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="liquid-glass-subtle flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
