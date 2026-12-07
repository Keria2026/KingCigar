import { Button, type ButtonProps, Modal } from "@repo/ui";
import { X } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";

type AdminDialogSize = "md" | "lg" | "xl";

const AdminDialogCloseContext = createContext<(() => void) | null>(null);

/** Allows nested forms (e.g., ActionForm) to render a Cancel button wired to the enclosing centered AdminDialog. */
export function useAdminDialogClose(): (() => void) | null {
  return useContext(AdminDialogCloseContext);
}

export function AdminDialog({
  open,
  title,
  onClose,
  size = "md",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  size?: AdminDialogSize;
  children: ReactNode;
}) {
  return (
    <Modal open={open} label={title} onClose={onClose}>
      <div className="kc-modal-surface admin-dialog-surface text-left" data-size={size}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-stone-200 px-5 py-3.5 text-left sm:px-6">
          <h2 className="min-w-0 break-words text-lg font-semibold text-[#0f2140]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="ops-icon-button grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-600 transition hover:bg-stone-100 hover:text-[#0f2140]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <AdminDialogCloseContext.Provider value={onClose}>
          <div className="admin-dialog-body min-h-0 overflow-x-hidden overflow-y-auto overscroll-contain px-5 py-5 text-left sm:px-6">
            {children}
          </div>
        </AdminDialogCloseContext.Provider>
      </div>
    </Modal>
  );
}

export function ActionDialog({
  title,
  label = title,
  variant = "secondary",
  buttonSize = "sm",
  size = "md",
  disabled = false,
  buttonTitle,
  children,
}: {
  title: string;
  label?: ReactNode;
  variant?: ButtonProps["variant"];
  buttonSize?: ButtonProps["size"];
  size?: AdminDialogSize;
  disabled?: boolean;
  buttonTitle?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const close = () => setOpen(false);

  return (
    <>
      <Button
        variant={variant}
        size={buttonSize}
        disabled={disabled}
        title={buttonTitle}
        aria-haspopup="dialog"
        onClick={() => {
          setRevision((current) => current + 1);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      {revision > 0 && (
        <AdminDialog open={open} title={title} size={size} onClose={close}>
          <div key={revision}>{children(close)}</div>
        </AdminDialog>
      )}
    </>
  );
}
