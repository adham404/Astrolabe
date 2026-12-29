import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageShell } from "@/components/PageShell";
import { authEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign up" };

export default function SignUpPage() {
  if (!authEnabled) {
    notFound();
  }
  return (
    <PageShell centered>
      <SignUp />
    </PageShell>
  );
}
