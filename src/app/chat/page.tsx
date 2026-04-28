import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ChatBox } from "@/components/ChatBox";

type ChatPageProps = {
  searchParams: Promise<{
    chatId?: string;
  }>;
};

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const { userId } = await auth();
  const params = await searchParams;

  if (!userId) {
    redirect("/");
  }

  const initialChatId = params.chatId ?? null;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-8">
      <ChatBox initialChatId={initialChatId} />
    </main>
  );
}
