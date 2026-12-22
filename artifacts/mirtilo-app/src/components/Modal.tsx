import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Only the top-most open modal reacts to Escape.
const openModals: symbol[] = [];

type ModalProps = {
  children: ReactNode;
  /** Omit to make the modal non-dismissible (e.g. the mandatory checklist). */
  onClose?: () => void;
  /** Classes for the dialog card. */
  className?: string;
  /** Classes for the backdrop (alignment, padding, z-index overrides). */
  overlayClassName?: string;
  /** Close when the backdrop is clicked. Off by default to protect form input. */
  dismissOnBackdrop?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
};

/**
 * Shared modal shell: backdrop, dialog semantics, Escape-to-close and an
 * entrance animation. Exposes role="dialog" + data-state="open", which the
 * weighing page checks to pause the global barcode-scanner listener.
 */
export function Modal({
  children,
  onClose,
  className,
  overlayClassName,
  dismissOnBackdrop = false,
  ...aria
}: ModalProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const token = Symbol("modal");
    openModals.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (openModals[openModals.length - 1] !== token) return;
      onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const i = openModals.indexOf(token);
      if (i !== -1) openModals.splice(i, 1);
    };
  }, []);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in-0 duration-150",
        overlayClassName,
      )}
      onClick={dismissOnBackdrop ? onClose : undefined}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-state="open"
        className={cn(
          "bg-card w-full max-w-md rounded-2xl shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200",
          className,
        )}
        onClick={e => e.stopPropagation()}
        {...aria}
      >
        {children}
      </div>
    </div>
  );
}
