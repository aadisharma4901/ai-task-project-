import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { AuthButtons } from "@/components/AuthButtons";

export default async function HomePage() {
  const { userId } = await auth();

  if (userId) {
    redirect("/chat");
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col items-center justify-center px-6 py-12">
      <div className="w-full rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-zinc-900">
          AI Legal &amp; Startup Assistant
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          Sign in to save details, keep separate chats per user, and
          continue your RAG workspace across devices.
        </p>

        <AuthButtons />
      </div>
    </main>
  );
}
