import { useEffect, useRef } from "react";
import { Bot, User, Wrench } from "lucide-react";
import type { ChatMessageItem } from "@/types/navigation";
import { cn } from "@/utils/format";

export function MessageList({
  messages,
  loading,
}: {
  messages: ChatMessageItem[];
  loading: boolean;
}) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="flex-1 space-y-3 overflow-y-auto pr-1">
      {messages.map((msg) => {
        const isUser = msg.role === "user";
        return (
          <div
            key={msg.id}
            className={cn(
              "flex gap-2",
              isUser ? "flex-row-reverse" : "flex-row"
            )}
          >
            <div
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                isUser
                  ? "border-sky-500/40 bg-sky-500/20 text-sky-300"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
              )}
            >
              {isUser ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
            </div>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap",
                isUser
                  ? "bg-sky-600/25 border border-sky-500/30 text-slate-100"
                  : "bg-slate-900/90 border border-slate-800 text-slate-200"
              )}
            >
              <p>{msg.content}</p>
              {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {msg.toolsUsed.map((tool, i) => {
                    const result = msg.toolResults?.find((item) => item.tool_name === tool);
                    return (
                    <span
                      key={`${tool}-${i}`}
                      title={result?.error ?? (result ? (result.success ? "Completed" : "Failed") : "")}
                      className={`inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] ${
                        result && !result.success ? "text-rose-300" : "text-sky-300"
                      }`}
                    >
                      <Wrench className="h-2.5 w-2.5" />
                      {tool}
                    </span>
                    );
                  })}
                </div>
              )}
              <span className="mt-1 block text-[10px] text-slate-500">{msg.timestamp}</span>
            </div>
          </div>
        );
      })}
      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-400 pl-9">
          <span className="h-2 w-2 rounded-full bg-sky-400 animate-ping" />
          Thinking & running navigation tools...
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
