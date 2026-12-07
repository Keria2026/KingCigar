"use client";

import {
  type ChangeEvent,
  type DragEvent,
  type ReactElement,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";

export interface FileDropzoneProps {
  accept?: string;
  disabled?: boolean;
  busy?: boolean;
  title: string;
  subtitle?: string;
  busyLabel?: string;
  icon?: ReactNode;
  onFileSelect: (file: File) => void | Promise<void>;
  className?: string;
}

/**
 * Accessible Kibo-UI inspired drag-and-drop file dropzone with tactile surface feedback.
 * Supports keyboard activation, click browsing, and directory-safe drag depth tracking.
 */
export function FileDropzone({
  accept,
  disabled = false,
  busy = false,
  title,
  subtitle,
  busyLabel = "Uploading…",
  icon,
  onFileSelect,
  className,
}: FileDropzoneProps): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const inactive = disabled || busy;

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file && !inactive) {
      void onFileSelect(file);
    }
  };

  const handleDragEnter = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    if (inactive) return;
    dragDepthRef.current += 1;
    setDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    if (!inactive && event.dataTransfer) {
      event.dataTransfer.dropEffect = "copy";
    }
  };

  const handleDragLeave = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setDragging(false);
    if (inactive) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void onFileSelect(file);
    }
  };

  return (
    <div className={cn("relative", className)}>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={inactive}
        onChange={handleInputChange}
        className="sr-only"
      />
      <button
        type="button"
        disabled={inactive}
        aria-controls={inputId}
        onClick={() => inputRef.current?.click()}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#806037] disabled:cursor-not-allowed disabled:opacity-60",
          dragging
            ? "border-[#a88346] bg-[#fdfaf3] ring-2 ring-[#dcba83]/50"
            : "border-[#cfc8ba] bg-white hover:border-[#806037] hover:bg-[#faf8f4]",
        )}
      >
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e5dfd2] bg-[#f8f7f4] text-[#0f2140]"
        >
          {icon ?? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
            >
              <title>Upload</title>
              <path d="M12 16V4" />
              <path d="m7 9 5-5 5 5" />
              <path d="M20 16v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3" />
            </svg>
          )}
        </span>
        <span className="text-xs font-semibold text-[#0f2140]">{busy ? busyLabel : title}</span>
        {subtitle ? <span className="text-[11px] text-slate-500">{subtitle}</span> : null}
      </button>
    </div>
  );
}
