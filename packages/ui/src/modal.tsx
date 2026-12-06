"use client";

import { type ReactNode, useEffect, useRef } from "react";

export function Modal({
  open,
  label,
  onClose,
  children,
  placement = "center",
}: {
  open: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
  placement?: "center" | "end";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="kc-modal"
      data-placement={placement}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
