import { requirePermission } from "@/lib/auth";
import { ChatConsole } from "./ChatConsole";

export const metadata = { title: "Live chat" };

export default async function AdminChatPage({ searchParams }: { searchParams: Promise<{ thread?: string }> }) {
  await requirePermission("chat");
  const { thread } = await searchParams;
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow text-muted">Customer support</p>
        <h1 className="mt-2 text-5xl">Live <span className="italic text-maroon">chat</span></h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          The assistant answers common questions on its own. When you reply in a conversation, it stays quiet for 20 minutes so you can talk directly.
          Conversations marked <b>Waiting</b> asked for a person.
        </p>
      </div>
      <ChatConsole key={thread} initialThread={thread ?? null} />
    </div>
  );
}
