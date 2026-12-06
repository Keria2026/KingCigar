"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { captureReferral } from "./session";

export function StoreNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    captureReferral(search);
  }, [search]);

  return (
    <main className="flex-1">
      <div key={pathname} className="kc-page-enter">
        {children}
      </div>
    </main>
  );
}
