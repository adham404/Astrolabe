import Link from "next/link";

import { PageShell } from "@/components/PageShell";

export default function NotFound() {
  return (
    <PageShell centered>
      <h1 className="wordmark text-5xl">Nothing in this orbit</h1>
      <p className="mt-4 text-muted-foreground">This page does not exist.</p>
      <Link href="/" className="glass-pill mt-8">
        Back to the globe
      </Link>
    </PageShell>
  );
}
