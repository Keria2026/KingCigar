"use client";

import { type ReactElement, useState } from "react";
import { resolveMediaUrl } from "../../lib/media";

/** Interactive PDP image gallery with crisp box/cigar frame and optional thumbnail switcher. */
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
  const uniqueKeys = Array.from(new Set(imageKeys.filter((k) => k.trim() !== "")));
  const [selectedKey, setSelectedKey] = useState(uniqueKeys[0] ?? "brand/king-cigar-emblem.svg");

  return (
    <div>
      <div className="relative overflow-hidden rounded-[4px] border border-[#e5e1d8] bg-[#faf8f4] p-6">
        <div className="absolute right-4 top-4 z-10 flex flex-col items-end gap-2">
          {aficionadoScore > 0 ? (
            <div className="rounded bg-[#4e321b] px-3 py-1.5 text-center shadow-sm">
              <p className="text-[9px] font-bold uppercase tracking-widest text-[#dcba83]">
                Cigar Aficionado
              </p>
              <p className="font-serif text-xl font-bold leading-none text-white">
                {aficionadoScore}
              </p>
            </div>
          ) : null}
          {journalScore > 0 ? (
            <div className="rounded bg-[#a61d4c] px-3 py-1.5 text-center shadow-sm">
              <p className="text-[9px] font-bold uppercase tracking-widest text-pink-100">
                Cigar Journal
              </p>
              <p className="font-serif text-xl font-bold leading-none text-white">{journalScore}</p>
            </div>
          ) : null}
        </div>

        <img
          src={resolveMediaUrl(selectedKey)}
          alt={title}
          width={800}
          height={800}
          className="mx-auto aspect-square max-h-[460px] w-auto object-contain"
        />
      </div>

      {uniqueKeys.length > 1 ? (
        <div className="mt-3 flex flex-wrap gap-2.5">
          {uniqueKeys.map((key) => {
            const active = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedKey(key)}
                className={`h-16 w-16 overflow-hidden rounded border bg-[#faf8f4] p-1 transition ${
                  active
                    ? "border-[#0f2140] ring-2 ring-[#dcba83]"
                    : "border-[#e5e1d8] hover:border-[#0f2140]"
                }`}
              >
                <img
                  src={resolveMediaUrl(key)}
                  alt={title}
                  className="h-full w-full object-contain"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
