"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";

export function AccountControls() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button
            type="button"
            className="rounded-full border border-white/50 px-5 py-2 text-sm hover:bg-white/10"
          >
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </>
  );
}
