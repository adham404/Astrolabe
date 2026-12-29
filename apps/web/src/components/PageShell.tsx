import Link from "next/link";
import type { ReactNode } from "react";

/** Frame for ordinary pages around the globe view. */
export function PageShell({
  children,
  centered = false
}: Readonly<{ children: ReactNode; centered?: boolean }>) {
  return (
    <div className="sky min-h-dvh">
      <header className="relative px-6 py-5 md:px-10">
        <Link href="/" className="wordmark text-xl">
          Astrolabe
        </Link>
      </header>
      <main
        className={
          centered
            ? "relative flex flex-col items-center px-6 py-16 text-center"
            : "relative mx-auto max-w-2xl px-6 pt-10 pb-24"
        }
      >
        {children}
      </main>
    </div>
  );
}
