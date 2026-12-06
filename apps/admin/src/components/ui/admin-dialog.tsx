import { Button, type ButtonProps, Modal } from "@repo/ui";
import { X } from "lucide-react";
import { type ReactNode, useState } from "react";

export function AdminDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal open={open} label={title} onClose={onClose}>
      <div className="kc-modal-surface admin-dialog-surface">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 px-5 py-3 sm:px-6">
          <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="ops-icon-button grid size-10 shrink-0 place-items-center rounded-md text-slate-600 hover:bg-stone-100 hover:text-[#0f2140]"
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="admin-dialog-body min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {children}
        </div>
      </div>
    </Modal>
  );
}

export function ActionDialog({
  title,
  label = title,
  variant = "secondary",
  children,
}: {
  title: string;
  label?: ReactNode;
  variant?: ButtonProps["variant"];
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant={variant}
        aria-haspopup="dialog"
        onClick={() => {
          setRevision((current) => current + 1);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      {revision > 0 && (
        <AdminDialog open={open} title={title} onClose={close}>
          <div key={revision}>{children(close)}</div>
        </AdminDialog>
      )}
    </>
  );
}
