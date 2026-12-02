"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { toast } from "@/lib/feedback/toast";
import { Plus, Send, Bot, Download } from "lucide-react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  tokensIn?: number | null;
  tokensOut?: number | null;
  createdAt: string;
}

interface AiStatus {
  configured: boolean;
  defaultModel: string;
  allowedModels: string[];
  rateLimit: {
    enabled: boolean;
    persistent: boolean;
    limit: number;
    windowMs: number;
  };
}

const MODELS = [
  { id: "openrouter/auto", label: "Auto (OpenRouter)" },
  { id: "openrouter/free", label: "Free tier" },
  { id: "openai/gpt-4.1", label: "GPT-4.1" },
  { id: "openai/gpt-4o", label: "GPT-4o" },
  { id: "google/gemini-2.0-flash", label: "Gemini 2.0 Flash" },
  { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet" },
];

async function streamResponse(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  assistantTempId: string,
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>
) {
  const decoder = new TextDecoder();
  let assistantContent = "";
  let done = false;

  while (!done) {
    const { value, done: readerDone } = await reader.read();
    done = readerDone;
    if (value) {
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split("\n\n");
      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === "delta" && data.content) {
              assistantContent += data.content;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantTempId ? { ...m, content: assistantContent } : m))
              );
            } else if (data.type === "done" && data.result) {
              const finalMsg: Message = {
                id: data.result.requestId || assistantTempId,
                role: "assistant",
                content: data.result.text,
                tokensIn: data.result.usage?.promptTokens,
                tokensOut: data.result.usage?.completionTokens,
                createdAt: new Date().toISOString(),
              };
              setMessages((prev) => prev.map((m) => (m.id === assistantTempId ? finalMsg : m)));
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }
  }
}

/**
 * Client-side AI Playground.
 *
 * Chat history lives in React state only — there is no server persistence in
 * this template. Every AI request goes through `POST /api/ai/chat`, which is
 * backed by the shared OpenRouter service (server-side only).
 *
 * The Playground displays whether OpenRouter is configured. When it is not,
 * a clear setup message is shown and no request is attempted.
 */
export function PlaygroundClient() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [model, setModel] = useState("openrouter/auto");
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(512);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function handleExport() {
    const data = {
      model,
      temperature,
      maxTokens,
      systemPrompt,
      messages,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    let cancelled = false;
    async function fetchStatus() {
      try {
        const res = await fetch("/api/ai/status");
        if (!res.ok) return;
        const data = (await res.json()) as AiStatus;
        if (!cancelled) setStatus(data);
      } catch {
        // Ignore — status stays null, treated as not configured
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    }
    fetchStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const configured = status?.configured ?? false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || streaming || !configured) return;

    const userContent = input;
    setInput("");

    const tempId = `temp-${Date.now()}`;
    const userMsg: Message = { id: tempId, role: "user", content: userContent, createdAt: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setStreaming(true);

    let res: Response;
    try {
      res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: systemPrompt
            ? [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }]
            : [{ role: "user", content: userContent }],
          temperature,
          maxTokens: Number(maxTokens),
          stream: true,
        }),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setStreaming(false);
      return;
    }

    if (!res.ok) {
      const err = await res.json();
      toast.error(err.error?.message || `HTTP ${res.status}`);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setStreaming(false);
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) {
      toast.error("No response stream");
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setStreaming(false);
      return;
    }

    const assistantTempId = `temp-${Date.now() + 1}`;
    setMessages((prev) => [...prev, { id: assistantTempId, role: "assistant", content: "", createdAt: new Date().toISOString() }]);

    try {
      await streamResponse(reader, assistantTempId, setMessages);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      setMessages((prev) => prev.filter((m) => m.id !== tempId && m.id !== assistantTempId));
    } finally {
      setStreaming(false);
    }
  }

  if (statusLoading) {
    return (
      <main className="h-screen bg-background flex items-center justify-center">
        <Spinner label="Checking AI configuration..." />
      </main>
    );
  }

  if (!configured) {
    return (
      <main className="h-screen bg-background flex items-center justify-center">
        <div className="max-w-md px-6 text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-warning/10 text-warning mx-auto mb-6">
            <span className="text-2xl">⚠️</span>
          </div>
          <h2 className="text-xl font-semibold text-foreground mb-3">OpenRouter not configured</h2>
          <p className="text-muted-foreground mb-6">
            The AI Playground requires a server-side OpenRouter API key. To enable it:
          </p>
          <div className="bg-surface-secondary border border-border rounded-lg p-4 mb-6 text-left">
            <p className="text-xs font-medium text-muted-foreground mb-3">Create a `.env` file with:</p>
            <pre className="text-sm font-mono bg-background p-3 rounded overflow-x-auto whitespace-pre break-all">
OPENROUTER_API_KEY=sk-your-key
OPENROUTER_DEFAULT_MODEL=openrouter/auto
OPENROUTER_ALLOWED_MODELS=openrouter/auto
AI_API_ENABLED=true
RATE_LIMIT_PERSISTENT=true
            </pre>
          </div>
          <p className="text-sm text-muted-foreground">
            Never expose <code className="font-mono">OPENROUTER_API_KEY</code> to the browser — it must
            remain server-side only.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="h-screen bg-background flex">
      <aside className="w-80 border-r border-border bg-surface flex flex-col">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold">Chats</h2>
          <Button variant="ghost" size="icon" onClick={() => {}}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <div className="text-xs text-muted-foreground px-2 py-2">
            Chat history is held in client state only. Refresh clears it.
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10">
          <div className="mx-auto max-w-4xl px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  disabled={streaming}
                  className="text-sm border border-border rounded px-2 py-1 bg-background w-48"
                >
                  {MODELS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                <Badge variant={status?.allowedModels.includes(model) ? "neutral" : "danger"} className="text-[10px] ml-2">
                  {status?.allowedModels.includes(model) ? "Allowed" : "Not allowed"}
                </Badge>
                <ThemeToggle />
              </div>
              <div className="mt-2 space-y-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Temperature</label>
                  <Input
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value) || 0.7)}
                    placeholder="0.7"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Max Tokens</label>
                  <Input
                    type="number"
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Math.max(1, Math.min(4096, Number(e.target.value) || 512)))}
                    placeholder="512"
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">System Prompt</label>
                  <Textarea
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    placeholder="Optional system instruction..."
                    rows={3}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col overflow-hidden">
          <ScrollArea className="flex-1 p-4 space-y-6">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                <Bot className="h-12 w-12 mb-4 opacity-50" />
                <h3 className="text-lg font-medium mb-2">Start a conversation</h3>
                <p className="text-sm">Select a model and type a message below</p>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                    <div className={`flex-1 max-w-[85%] ${msg.role === "user" ? "text-right" : ""}`}>
                      <div className={`inline-block px-4 py-2 rounded-2xl text-sm ${msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        {msg.content || (streaming && msg.role === "assistant" && <span className="flex items-center gap-1.5"><Spinner className="h-4 w-4" /> Streaming&hellip;</span>)}
                      </div>
                      {(msg.tokensIn || msg.tokensOut) && (
                        <div className="mt-1 flex gap-2 justify-end text-xs text-muted-foreground">
                          {msg.tokensIn && <Badge variant="neutral" className="text-[10px]">In: {msg.tokensIn}</Badge>}
                          {msg.tokensOut && <Badge variant="neutral" className="text-[10px]">Out: {msg.tokensOut}</Badge>}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </ScrollArea>

          <div className="border-t border-border p-4 bg-background/50">
            <form onSubmit={handleSubmit} className="mx-auto max-w-4xl">
              <div className="flex gap-2">
                <Textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={streaming ? "Streaming&hellip;" : "Type a message&hellip;"}
                  disabled={streaming}
                  className="flex-1 min-h-[60px] max-h-[200px] resize-none"
                  rows={1}
                />
                <Button type="button" variant="outline" onClick={handleExport} disabled={messages.length === 0} className="self-end mb-1">
                  <Download className="h-4 w-4" />
                </Button>
                <Button type="submit" disabled={streaming || !input.trim() || !configured} className="self-end mb-1">
                  {streaming ? <Spinner className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground text-center mt-2">
                Powered by OpenRouter &bull; {MODELS.find((m) => m.id === model)?.label} &bull; Streaming via POST /api/ai/chat
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
