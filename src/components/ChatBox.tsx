"use client";
import { FormEvent, Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { UserButton, useUser } from "@clerk/nextjs";
import { extractPdfChunksForRole, type Role } from "@/lib/pdf";
import {
  buildLocalFormattedAnswer,
  formatSourcePreview,
  hasRelevantRetrievedChunks,
  isQuestionAllowedForRole,
  retrieveRelevantChunks,
  parseFormattedAnswer,
  type FormattedAnswer,
} from "@/lib/rag";
import { getSupabaseBrowserClient } from "@/lib/supabase";

type ChatRecord = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
};

type MessageRecord = {
  id: string;
  chat_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

type ProfileRecord = {
  id: string;
  user_id: string;
  role: Role;
  experience: string;
  purpose: string;
  created_at: string;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  text?: string;
  mainAnswer?: string;
  keyPoints?: string[];
  sources?: string[];
  content: string;
};

type ChatBoxProps = {
  initialChatId?: string | null;
};

const GEMINI_MODEL = "gemini-2.0-flash-elite";
const SECTION_DISPLAY_REGEX =
  /(\*\*[^*]+\*\*|\b(?:Section|SECTION|Article|ARTICLE)\s+\d+[A-Za-z0-9-]*\b)/g;

function createGeminiClient() {
  const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY;
  if (!apiKey) return null;
}

function renderHighlightedText(text: string) {
  const parts = text.split(SECTION_DISPLAY_REGEX).filter(Boolean);

  return parts.map((part, index) => {
    const boldMatch = part.match(/^\*\*(.+)\*\*$/);
    if (boldMatch) {
      return <strong key={`${part}-${index}`}>{boldMatch[1]}</strong>;
    }

    if (/\b(?:Section|SECTION|Article|ARTICLE)\s+\d+[A-Za-z0-9-]*\b/.test(part)) {
      return <strong key={`${part}-${index}`}>{part}</strong>;
    }

    return <Fragment key={`${part}-${index}`}>{part}</Fragment>;
  });
}

function toUiMessage(message: MessageRecord): Message {
  if (message.role === "user") {
    return {
      id: message.id,
      role: "user",
      text: message.content,
      content: message.content,
    };
  }

  const parsed = parseFormattedAnswer(message.content, []);
  return {
    id: message.id,
    role: "assistant",
    mainAnswer: parsed.mainAnswer,
    keyPoints: parsed.keyPoints,
    sources: parsed.sources,
    content: message.content,
  };
}

function buildAssistantMessage(answer: FormattedAnswer) {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    mainAnswer: answer.mainAnswer,
    keyPoints: answer.keyPoints,
    sources: answer.sources,
    content: answer.mainAnswer,
  };
}

function getTitleFromQuestion(question: string) {
  return question.trim().slice(0, 48) || "New Chat";
}

export function ChatBox({ initialChatId }: ChatBoxProps) {
  const router = useRouter();
  const { isLoaded, user } = useUser();
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [chatList, setChatList] = useState<ChatRecord[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(initialChatId ?? null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chunks, setChunks] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("Loading workspace...");
  const [isBooting, setIsBooting] = useState(true);
  const [isPreparingDocs, setIsPreparingDocs] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (isLoaded && !user?.id) {
      router.replace("/");
    }
  }, [isLoaded, router, user?.id]);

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
          setProfile(data);
        } else {
          // No profile yet - redirect to onboarding
          router.replace("/onboarding");
        }
      } catch (error) {
        console.error("loadProfile error:", error);
      }
    }

    loadProfile();
  }, [isLoaded, user?.id, router]);

  useEffect(() => {
    async function loadWorkspace() {
   if (!user?.id) return;

   setIsBooting(true);
   setStatus("Loading workspace...");

   try {
     const supabase = getSupabaseBrowserClient();

     const { data, error } = await supabase
       .from("chats")
       .select("*")
       .eq("user_id", user.id)
       .order("created_at", { ascending: false });

     // ✅ HANDLE ERROR PROPERLY
     if (error) {
       throw new Error(error.message || "Supabase error");
     }

     // ✅ SAFE DATA
     if (!data) {
       setChatList([]);
       setStatus("No chats found");
       return;
     }

     setChatList(data);
     setStatus("Ready");
   } catch (err: any) {
     console.error("loadWorkspace error:", err?.message || err);

     setStatus(
       err?.message
         ? `Failed: ${err.message}`
         : "Failed to load workspace"
     );
   } finally {
     setIsBooting(false);
   }
}

    loadWorkspace();
  }, [initialChatId, isLoaded, router, user?.id]);

  useEffect(() => {
    async function prepareDocs() {
  if (!profile?.role) return;

  setIsPreparingDocs(true);
  setStatus("Loading documents...");

  try {
    const role: Role = profile?.role ?? "lawyer"; // ✅ FIX
    const data = await extractPdfChunksForRole(role);
    setChunks(data);
    setStatus("Ready");
  } catch (error) {
    console.error(error);
    setStatus("Failed to load documents");
  } finally {
    setIsPreparingDocs(false);
  }
}

    prepareDocs();
  }, [profile?.role]);

  useEffect(() => {
    async function loadMessages() {
      if (!user?.id || !currentChatId || chatList.length === 0) {
        return;
      }

      if (!chatList.some((chat) => chat.id === currentChatId)) {
        return;
      }

      setIsLoadingMessages(true);
      setStatus("Loading messages...");

      try {
        const supabase = getSupabaseBrowserClient();
        const { data, error } = await supabase
          .from("messages")
          .select("id,chat_id,role,content,created_at")
          .eq("chat_id", currentChatId)
          .order("created_at", { ascending: true })
          .returns<MessageRecord[]>();

        if (error) {
          throw error;
        }

        setMessages((data ?? []).map(toUiMessage));
        setStatus("Ready");
      } catch (error) {
        console.error(error);
        setStatus("Failed to load messages");
      } finally {
        setIsLoadingMessages(false);
      }
    }

    loadMessages();
  }, [chatList, currentChatId, user?.id]);

  async function createChat() {
    if (!user?.id || !profile?.role) {
      return null;
    }

    const supabase = getSupabaseBrowserClient();
  const chatRole: Role = profile?.role ?? "lawyer";
  const { data, error } = await supabase
    .from("chats")
    .insert({
      user_id: user.id,
      title: chatRole === "lawyer" ? "Lawyer Chat" : "Founder Chat",
    })
      .select("id,user_id,title,created_at")
      .single<ChatRecord>();

    if (error) {
      throw error;
    }

    setChatList((currentChats) => [data, ...currentChats]);
    setCurrentChatId(data.id);
    setMessages([]);
    router.replace(`/chat?chatId=${data.id}`);

    return data;
  }

  async function saveMessage(chatId: string, role: "user" | "assistant", content: string) {
    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase.from("messages").insert({
      chat_id: chatId,
      role,
      content,
    });

    if (error) {
      throw error;
    }
  }

  async function maybeRenameChat(chatId: string, nextTitle: string) {
    const targetChat = chatList.find((chat) => chat.id === chatId);
    if (!targetChat) {
      return;
    }

    const currentTitle = targetChat.title.trim().toLowerCase();
    const defaultTitles = ["lawyer chat", "founder chat", "new chat"];

    if (!defaultTitles.includes(currentTitle)) {
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const { error } = await supabase
      .from("chats")
      .update({ title: nextTitle })
      .eq("id", chatId)
      .eq("user_id", user?.id ?? "");

    if (error) {
      throw error;
    }

    setChatList((currentChats) =>
      currentChats.map((chat) =>
        chat.id === chatId ? { ...chat, title: nextTitle } : chat,
      ),
    );
  }

async function handleSubmit(event: FormEvent) {
  event.preventDefault();

  if (!user?.id || isSending) return;

  const question = input.trim();
  if (!question) return;

  const role: Role = profile?.role ?? "lawyer";

  let activeChatId = currentChatId;

  if (!activeChatId) {
    const newChat = await createChat();
    activeChatId = newChat?.id ?? null;
  }

  if (!activeChatId) return;

  const userMessage: Message = {
    id: crypto.randomUUID(),
    role: "user",
    text: question,
    content: question,
  };

  setMessages((prev) => [...prev, userMessage]);
  setInput("");
  setIsSending(true);

  try {
     await saveMessage(activeChatId, "user", question);
     await maybeRenameChat(activeChatId, getTitleFromQuestion(question));

     // ✅ Actually check if question is allowed for this role
     if (!isQuestionAllowedForRole(role, question)) {
       const outOfScope = buildAssistantMessage({
         mainAnswer: "This question is outside your selected role.",
         keyPoints: [],
         sources: [],
       }) as Message;

       setMessages((prev) => [...prev, outOfScope]);
       await saveMessage(activeChatId, "assistant", outOfScope.content);
       setStatus("Ready");
       return;
     }

     setStatus("Searching...");

     const topChunks = retrieveRelevantChunks(chunks, question);

    setStatus("Answering...");

      const answer = buildLocalFormattedAnswer(role, question, topChunks);

    const assistantMessage = buildAssistantMessage(answer) as Message;

    setMessages((prev) => [...prev, assistantMessage]);

    await saveMessage(activeChatId, "assistant", assistantMessage.content);

    setStatus("Ready");
  } catch (error) {
    console.error(error);
    setStatus("Failed to send message");
  } finally {
    setIsSending(false);
  }
}

  if (isBooting || !user?.id) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-zinc-600">{status}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[78vh] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <aside className="flex w-72 flex-col border-r border-zinc-200 bg-zinc-50">
        <div className="border-b border-zinc-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-zinc-900">
                {profile?.role === "lawyer" ? "Lawyer Workspace" : "Founder Workspace"}
              </div>
              <div className="text-xs text-zinc-500">{profile?.experience}</div>
            </div>
            <UserButton />
          </div>

          <button
            type="button"
            onClick={() => void createChat()}
            className="mt-4 w-full rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {chatList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-3 text-sm text-zinc-500">
              No chats yet.
            </div>
          ) : (
            <div className="space-y-2">
              {chatList.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    setCurrentChatId(chat.id);
                    router.replace(`/chat?chatId=${chat.id}`);
                  }}
                  className={`w-full rounded-xl border px-3 py-3 text-left text-sm transition ${
                    chat.id === currentChatId
                      ? "border-zinc-900 bg-zinc-900 text-white"
                      : "border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-100"
                  }`}
                >
                  <div className="truncate font-medium">{chat.title}</div>
                  <div className="mt-1 text-xs opacity-70">
                    {new Date(chat.created_at).toLocaleDateString()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium text-zinc-700">
          {status}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {isLoadingMessages ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-600">
              Loading chat messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-sm text-zinc-600">
              Start a new conversation. Your messages are saved only to your
              account.
            </div>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`rounded-2xl border p-4 ${
                  message.role === "user"
                    ? "ml-auto max-w-[85%] border-zinc-900 bg-zinc-900 text-white"
                    : "max-w-[95%] border-zinc-200 bg-zinc-50 text-zinc-900"
                }`}
              >
                <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] opacity-70">
                  {message.role === "user" ? "You" : "AI"}
                </div>

                {message.role === "user" ? (
                  <p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p>
                ) : (
                  <div className="space-y-4 text-sm leading-6">
                    <div>
                      <div className="font-semibold text-zinc-900">Main Answer:</div>
                      <p className="mt-1 whitespace-pre-wrap text-zinc-800">
                        {renderHighlightedText(message.mainAnswer ?? "")}
                      </p>
                    </div>

                    {message.keyPoints && message.keyPoints.length > 0 ? (
                      <div>
                        <div className="font-semibold text-zinc-900">Key Points:</div>
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-zinc-800">
                          {message.keyPoints.map((point, index) => (
                            <li key={`${message.id}-point-${index}`}>
                              {renderHighlightedText(point)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {message.sources && message.sources.length > 0 ? (
                      <div>
                        <div className="font-semibold text-zinc-900">Sources:</div>
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-zinc-700">
                          {message.sources.map((source, index) => (
                            <li key={`${message.id}-source-${index}`}>
                              {renderHighlightedText(source)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="border-t border-zinc-200 bg-white p-3">
          <div className="flex gap-2">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              className="flex-1 rounded-xl border border-zinc-300 px-4 py-3 text-sm outline-none transition focus:border-zinc-500"
              placeholder={
                profile?.role === "lawyer"
                  ? "Ask a legal question from your saved workspace..."
                  : "Ask a startup, GST, or business question..."
              }
              disabled={isSending}
            />
            <button
              type="submit"
              disabled={isSending}  
              className="rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-400"
            >
              {isSending ? "Working..." : "Send"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

