"use client";

import { Modal } from "@repo/ui";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { type KeyboardEvent, type ReactElement, useEffect, useMemo, useState } from "react";
import { MediaImage } from "@/components/media-image";
import { resolveMediaUrl } from "../../lib/media";

/** Interactive PDP image gallery with 170ms crossfade, keyboard arrow navigation, and full-size lightbox. */
export function ProductGallery({
  title,
  imageKeys,
  aficionadoScore,
  journalScore,
}: {
  title: string;
  imageKeys: string[];
  aficionadoScore: number;
  journalScore: number;
}): ReactElement {
  const uniqueKeys = useMemo(
    () => Array.from(new Set(imageKeys.filter((k) => k.trim() !== ""))),
    [imageKeys],
  );
  const firstKey = uniqueKeys[0] ?? "brand/cigar-wharf-logo.png";
  const [selectedKey, setSelectedKey] = useState(firstKey);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!uniqueKeys.includes(selectedKey)) {
      setSelectedKey(firstKey);
    }
  }, [firstKey, selectedKey, uniqueKeys]);

  const currentIndex = Math.max(0, uniqueKeys.indexOf(selectedKey));
  const canStep = uniqueKeys.length > 1;

  const stepImage = (delta: number): void => {
    if (!canStep) return;
    const nextIdx = (currentIndex + delta + uniqueKeys.length) % uniqueKeys.length;
    const nextKey = uniqueKeys[nextIdx];
    if (nextKey) {
      setSelectedKey(nextKey);
    }
  };

  useEffect(() => {
    if (!lightboxOpen || !canStep) {
      return;
    }
    const onWindowKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepImage(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepImage(1);
      }
    };
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  });

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepImage(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepImage(1);
    }
  };

  return (
    <div>
      <div className="group relative overflow-hidden rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-3 sm:p-6">
        {aficionadoScore > 0 || journalScore > 0 ? (
          <div className="pointer-events-none absolute right-2 top-2 z-10 flex flex-wrap items-end gap-1.5 md:right-4 md:top-4 md:flex-col md:gap-2">
            {aficionadoScore > 0 ? (
              <div className="rounded-lg bg-[#4e321b] flex items-center gap-1.5 px-2 py-1 text-center shadow-sm md:block md:px-3 md:py-1.5">
                <p className="text-xs font-semibold tracking-wide text-[#f2ddb0]">Aficionado</p>
                <p className="font-serif text-sm font-bold leading-tight text-white tabular-nums md:text-xl">
                  {aficionadoScore}
                </p>
              </div>
            ) : null}
            {journalScore > 0 ? (
              <div className="rounded-lg bg-[#a61d4c] flex items-center gap-1.5 px-2 py-1 text-center shadow-sm md:block md:px-3 md:py-1.5">
                <p className="text-xs font-semibold tracking-wide text-pink-100">Journal</p>
                <p className="font-serif text-sm font-bold leading-tight text-white tabular-nums md:text-xl">
                  {journalScore}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          onKeyDown={handleKeyDown}
          aria-label={`Zoom ${title}`}
          className="relative block w-full cursor-zoom-in focus-visible:outline-none"
        >
          <MediaImage
            sizes="(min-width: 768px) 460px, 100vw"
            loading="eager"
            key={selectedKey}
            src={resolveMediaUrl(selectedKey)}
            alt={title}
            width={800}
            height={800}
            className="kc-crossfade mx-auto aspect-square max-h-[34svh] sm:max-h-[460px] w-auto object-contain"
          />
          <span className="pointer-events-none absolute bottom-1 right-1 inline-flex items-center gap-1 rounded-full border border-[#e5e1d8] bg-white/90 px-2.5 py-1 text-xs font-medium text-[#0f2140] opacity-80 shadow-xs transition group-hover:opacity-100">
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {currentIndex + 1}/{Math.max(1, uniqueKeys.length)}
            </span>
          </span>
        </button>

        {canStep ? (
          <>
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => stepImage(-1)}
              className="kc-pressable absolute left-1 top-1/2 md:left-3 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#e2ddd2] bg-white/90 text-[#0f2140] shadow-xs transition hover:border-[#0f2140] hover:bg-white"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => stepImage(1)}
              className="kc-pressable absolute right-1 top-1/2 md:right-3 z-10 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#e2ddd2] bg-white/90 text-[#0f2140] shadow-xs transition hover:border-[#0f2140] hover:bg-white"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>

      {canStep ? (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {uniqueKeys.map((key, idx) => {
            const active = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                aria-label={`${title} ${idx + 1}`}
                aria-pressed={active}
                onClick={() => setSelectedKey(key)}
                onKeyDown={handleKeyDown}
                className={`h-16 w-16 cursor-pointer overflow-hidden rounded-lg border bg-[#faf8f4] p-1 transition ${
                  active
                    ? "border-[#0f2140] ring-2 ring-[#dcba83]"
                    : "border-[#e5e1d8] hover:border-[#0f2140]"
                }`}
              >
                <MediaImage
                  width={56}
                  height={56}
                  src={resolveMediaUrl(key)}
                  alt={`${title} thumbnail ${idx + 1}`}
                  className="h-full w-full object-contain"
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <Modal open={lightboxOpen} label={title} onClose={() => setLightboxOpen(false)}>
        <div className="kc-modal-surface relative w-full max-w-4xl overflow-hidden rounded-2xl border border-[#e5e1d8] bg-[#faf8f4] p-4 shadow-2xl sm:p-6">
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close lightbox"
            className="kc-pressable absolute right-4 top-4 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#e2ddd2] bg-white text-[#0f2140] shadow-xs hover:bg-[#dcba83]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <MediaImage
            width={1000}
            height={1000}
            sizes="(min-width: 1024px) 900px, 95vw"
            key={`zoom-${selectedKey}`}
            src={resolveMediaUrl(selectedKey)}
            alt={title}
            className="kc-crossfade mx-auto max-h-[75vh] w-auto object-contain"
          />
          {canStep ? (
            <div className="mt-4 flex items-center justify-center gap-3">
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => stepImage(-1)}
                className="kc-pressable inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#d6cfc2] bg-white text-[#0f2140] hover:border-[#0f2140]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs font-semibold text-[#0f2140] tabular-nums">
                {currentIndex + 1} / {uniqueKeys.length}
              </span>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => stepImage(1)}
                className="kc-pressable inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#d6cfc2] bg-white text-[#0f2140] hover:border-[#0f2140]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
