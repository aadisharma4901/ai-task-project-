"use client";

import { SignInButton, SignUpButton } from "@clerk/nextjs";

export function AuthButtons() {
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
      <SignInButton mode="modal">
        <button
          type="button"
          className="rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800"
        >
          Sign In
        </button>
      </SignInButton>
      <SignUpButton mode="modal">
        <button
          type="button"
          className="rounded-xl border border-zinc-300 px-4 py-3 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50"
        >
          Create Account
        </button>
      </SignUpButton>
    </div>
  );
}
