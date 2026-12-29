import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/PageShell";
import { authEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  if (!authEnabled) {
    notFound();
  }
  return (
    <PageShell centered>
      <SignIn />
    </PageShell>
  );
}
