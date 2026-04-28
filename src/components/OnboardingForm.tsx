"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import type { Role } from "@/lib/pdf";

type ProfileRecord = {
  id: string;
  user_id: string;
  role: Role;
  experience: string;
  purpose: string;
  created_at: string;
};

type ChatRecord = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
};

const EXPERIENCE_OPTIONS = ["Beginner", "Intermediate", "Advanced"] as const;

const ROLE_COPY: Record<
  Role,
  {
    heading: string;
    backgroundQuestion: string;
    backgroundPlaceholder: string;
    purposeQuestion: string;
    purposePlaceholder: string;
  }
> = {
  lawyer: {
    heading: "Lawyer Setup",
    backgroundQuestion: "What is your legal background?",
    backgroundPlaceholder:
      "Example: law student, litigation associate, legal intern, compliance counsel...",
    purposeQuestion: "What legal help do you want from this app?",
    purposePlaceholder:
      "Example: understand IPC sections, research constitutional issues, prepare for client questions...",
  },
  founder: {
    heading: "Founder Setup",
    backgroundQuestion: "What is your startup or business background?",
    backgroundPlaceholder:
      "Example: founder, operator, startup intern, finance lead, business student...",
    purposeQuestion: "What business help do you want from this app?",
    purposePlaceholder:
      "Example: learn GST, company registration, founder compliance, startup operations...",
  },
};

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") {
      return message;
    }
  }

  return "Unknown error";
}

export function OnboardingForm() {
  const router = useRouter();
  const { isLoaded, user } = useUser();
  const [role, setRole] = useState<Role>("lawyer");
  const [background, setBackground] = useState("");
  const supabase = getSupabaseBrowserClient();
  const [experience, setExperience] = useState<(typeof EXPERIENCE_OPTIONS)[number]>("Beginner");
  const [purpose, setPurpose] = useState("");
  const [status, setStatus] = useState("Loading...");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const roleCopy = useMemo(() => ROLE_COPY[role], [role]);

  useEffect(() => {
    async function loadProfile() {
      if (!isLoaded || !user?.id) return;

      try {
        const supabase = getSupabaseBrowserClient();

        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle();

        if (error) throw error;

        if (data) {
          router.replace("/chat");
          return;
        }

        setStatus("Ready");
      } catch (error) {
        console.error("[onboarding] load profile failed", error);
        setStatus(`Error: ${getErrorMessage(error)}`);
      }
    }

    loadProfile();
  }, [isLoaded, user?.id, router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    if (!user?.id || !background.trim() || !purpose.trim()) {
      return;
    }

    setIsSubmitting(true);
    setStatus("Saving profile...");

    try {
      const supabase = getSupabaseBrowserClient();
      const purposeValue = [
        `Role: ${role}`,
        `Background: ${background.trim()}`,
        `Purpose: ${purpose.trim()}`,
      ].join("\n");

      const { error: profileError } = await supabase.from("profiles").insert({
        user_id: user.id,
        role,
        experience,
        purpose: purposeValue,
      });

      if (profileError) {
        throw profileError;
      }

      const { data: chatData, error: chatError } = await supabase
        .from("chats")
        .insert({
          user_id: user.id,
          title: role === "lawyer" ? "Lawyer Chat" : "Founder Chat",
        })
        .select("id,user_id,title,created_at")
        .single<ChatRecord>();

      if (chatError) {
        throw chatError;
      }

      router.replace(`/chat?chatId=${chatData.id}`);
    } catch (error) {
      console.error("[onboarding] save failed", error);
      setStatus(`Failed to save onboarding: ${getErrorMessage(error)}`);
      setIsSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-zinc-900">Onboarding</h1>
        <p className="mt-2 text-sm text-zinc-600">
          Choose your role first, then answer a few quick questions so we can
          set up the right workspace.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <span className="mb-2 block text-sm font-medium text-zinc-900">
              Which role fits you best?
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["lawyer", "founder"] as Role[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setRole(option)}
                  className={`rounded-xl border px-4 py-4 text-left transition ${
                    role === option
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50"
                  }`}
                >
                  <div className="font-medium">
                    {option === "lawyer" ? "Lawyer" : "Founder"}
                  </div>
                  <div className="mt-1 text-sm opacity-75">
                    {option === "lawyer"
                      ? "Legal research, sections, and constitutional help."
                      : "Startup, GST, company, and business help."}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
            <div className="text-sm font-semibold text-zinc-900">
              {roleCopy.heading}
            </div>
            <div className="mt-1 text-sm text-zinc-600">
              Your follow-up questions change based on the selected role.
            </div>
          </div>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-900">
              {roleCopy.backgroundQuestion}
            </span>
            <textarea
              value={background}
              onChange={(event) => setBackground(event.target.value)}
              className="min-h-24 w-full rounded-xl border border-zinc-300 px-4 py-3 text-sm outline-none transition focus:border-zinc-500"
              placeholder={roleCopy.backgroundPlaceholder}
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-900">
              Experience level
            </span>
            <select
              value={experience}
              onChange={(event) =>
                setExperience(event.target.value as (typeof EXPERIENCE_OPTIONS)[number])
              }
              className="w-full rounded-xl border border-zinc-300 px-4 py-3 text-sm outline-none transition focus:border-zinc-500"
            >
              {EXPERIENCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-zinc-900">
              {roleCopy.purposeQuestion}
            </span>
            <textarea
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
              className="min-h-24 w-full rounded-xl border border-zinc-300 px-4 py-3 text-sm outline-none transition focus:border-zinc-500"
              placeholder={roleCopy.purposePlaceholder}
            />
          </label>

          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-zinc-500">{status}</p>
            <button
              type="submit"
              disabled={isSubmitting || status === "Loading..."}
              className="rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400"
            >
              {isSubmitting ? "Saving..." : "Continue"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
