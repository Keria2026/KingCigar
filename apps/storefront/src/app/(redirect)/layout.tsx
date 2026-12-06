import type { ReactElement, ReactNode } from "react";
import "../globals.css";

/** Minimal pass-through root layout for redirecting "/" to "/zh". */
export default function RedirectLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="zh">
      <body>{children}</body>
    </html>
  );
}
