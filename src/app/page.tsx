"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { toast } from "@/lib/feedback/toast";

interface Message {
  role: "user" | "assistant";
  content: string;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [currentModel, setCurrentModel] = useState("auto");

  const models = [
    { id: "auto", label: "Auto (OpenRouter)" },
    { id: "openrouter/free", label: "Free tier" },
  ];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || streaming) return;

    const userMessage: Message = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    const userInput = input;
    setInput("");
    setStreaming(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: currentModel,
          messages: [{ role: "user", content: userInput }],
          stream: true,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || `HTTP ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response stream");

      const decoder = new TextDecoder();
      let assistantContent = "";
      let done = false;

      const assistantIndex = messages.length;
      setMessages((prev) => [...prev, { role: "assistant" as const, content: "" }]);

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
                  setMessages((prev) => {
                    const copy = [...prev];
                    copy[assistantIndex] = {
                      role: "assistant" as const,
                      content: assistantContent,
                    };
                    return copy;
                  });
                }
              } catch {
                // Ignore parse errors
              }
            }
          }
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setStreaming(false);
    }
  }

return (
  <div className="min-h-screen bg-background font-sans antialiased">
      <header className="border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div className="mx-auto max-w-6xl px-4 py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-primary-foreground text-xl font-bold">M</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">MosiTemplate</h1>
              <p className="text-sm text-muted-foreground">Next.js 16 SaaS starter with OpenRouter AI</p>
            </div>
          </div>
          <div className="flex items-center gap-4"><ThemeToggle /></div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <section className="mb-16">
          <div className="mb-8">
            <h2 className="text-3xl font-bold tracking-tight mb-2">Everything you need to ship</h2>
            <p className="text-muted-foreground text-lg">Production-ready primitives, layouts, and AI integration.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono">UI</span>
                  15+ Primitives
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  {["Button","Input","Textarea","Label","Select","Checkbox","Switch","Card","Badge","Avatar","Skeleton","Spinner","Progress","Separator","Dialog","Dropdown","Tabs","Popover"].map((name) => (
                    <Badge key={name} variant="neutral" className="text-xs">{name}</Badge>
                  ))}
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-green-500/10 text-green-500 flex items-center justify-center text-xs font-mono">L</span>
                  Layout System
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" className="text-xs">AppShell</Badge>
                  <Badge variant="neutral" className="text-xs">Sidebar</Badge>
                  <Badge variant="neutral" className="text-xs">Header</Badge>
                  <Badge variant="neutral" className="text-xs">PageHeader</Badge>
                  <Badge variant="neutral" className="text-xs">Section</Badge>
                  <Badge variant="neutral" className="text-xs">Toolbar</Badge>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-purple-500/10 text-purple-500 flex items-center justify-center text-xs font-mono">AI</span>
                  OpenRouter Integration
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" className="text-xs">Streaming</Badge>
                  <Badge variant="neutral" className="text-xs">Rate Limited</Badge>
                  <Badge variant="neutral" className="text-xs">Allowlist</Badge>
                  <Badge variant="neutral" className="text-xs">Error Normalization</Badge>
                  <Badge variant="neutral" className="text-xs">Server-Side Only</Badge>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-orange-500/10 text-orange-500 flex items-center justify-center text-xs font-mono">FB</span>
                  Feedback System
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" className="text-xs">Toasts (Sonner)</Badge>
                  <Badge variant="neutral" className="text-xs">Empty State</Badge>
                  <Badge variant="neutral" className="text-xs">Error State</Badge>
                  <Badge variant="neutral" className="text-xs">Duration Policy</Badge>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-blue-500/10 text-blue-500 flex items-center justify-center text-xs font-mono">INFRA</span>
                  Infrastructure
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" className="text-xs">AppError Model</Badge>
                  <Badge variant="neutral" className="text-xs">Zod Validation</Badge>
                  <Badge variant="neutral" className="text-xs">API Helpers</Badge>
                  <Badge variant="neutral" className="text-xs">Env Validation</Badge>
                  <Badge variant="neutral" className="text-xs">TypeScript Strict</Badge>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded bg-pink-500/10 text-pink-500 flex items-center justify-center text-xs font-mono">TEST</span>
                  Test Suite
                </CardTitle>
              </CardHeader>
              <CardBody className="space-y-2 text-sm text-muted-foreground">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="neutral" className="text-xs">Vitest</Badge>
                  <Badge variant="neutral" className="text-xs">45+ Unit Tests</Badge>
                  <Badge variant="neutral" className="text-xs">JSDOM</Badge>
                  <Badge variant="neutral" className="text-xs">Coverage</Badge>
                  <Badge variant="neutral" className="text-xs">CI Ready</Badge>
                </div>
              </CardBody>
            </Card>
          </div>
        </section>

        <Separator className="mb-12" />
{/* Live AI Demo */}
        <section className="mb-16">
          <div className="mb-8">
            <h2 className="text-3xl font-bold tracking-tight mb-2">Live AI Demo</h2>
            <p className="text-muted-foreground text-lg">
              Try the OpenRouter integration. Messages stream in real-time via SSE.
              Requires <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">OPENROUTER_API_KEY</code>
              in <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono">.env</code>.
            </p>
          </div>

          <Card className="max-w-3xl">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Chat with OpenRouter</CardTitle>
                <select
                  value={currentModel}
                  onChange={(e) => setCurrentModel(e.target.value)}
                  className="text-sm border border-border rounded px-2 py-1 bg-background"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardBody className="space-y-4">
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2" role="log" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="text-center text-muted-foreground py-8">
                    <p className="mb-2">Start a conversation</p>
                    <p className="text-sm">Type a message below to test streaming</p>
                  </div>
                ) : (
                  messages.map((msg, i) => (
                    <div key={i} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : ""}`}>
                      <div className={`flex-1 max-w-[80%] ${msg.role === "user" ? "text-right" : ""}`}>
                        <div className={`inline-block px-4 py-2 rounded-2xl text-sm ${msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                          {msg.content || (streaming && msg.role === "assistant" && (
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <Spinner className="h-4 w-4" /> Streaming&hellip;
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSubmit} className="flex gap-2">
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={streaming ? "Streaming&hellip;" : "Type a message&hellip;"}
                  disabled={streaming}
                  className="flex-1"
                  aria-label="Chat input"
                />
                <Button type="submit" disabled={streaming || !input.trim()}>
                  {streaming ? <Spinner className="h-4 w-4" /> : "Send"}
                </Button>
              </form>

              <p className="text-xs text-muted-foreground text-center">
                Powered by <code className="font-mono">POST /api/ai/chat</code> with streaming SSE &bull; Rate limited to 10 req/min per IP
              </p>
            </CardBody>
          </Card>
        </section>

        <Separator className="mb-12" />

        {/* Quick Start */}
        <section>
          <h2 className="text-3xl font-bold tracking-tight mb-6">Quick Start</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <Card>
              <CardHeader><CardTitle>1. Clone & Install</CardTitle></CardHeader>
              <CardBody>
                <pre className="bg-muted p-4 rounded text-sm overflow-x-auto"><code>{`git clone https://github.com/mosijabb/AppTemplate
cd AppTemplate
npm install`}</code></pre>
              </CardBody>
            </Card>
            <Card>
              <CardHeader><CardTitle>2. Configure</CardTitle></CardHeader>
              <CardBody>
                <pre className="bg-muted p-4 rounded text-sm overflow-x-auto"><code>{`cp .env.example .env
# Add your OpenRouter key:
OPENROUTER_API_KEY=sk-...
OPENROUTER_DEFAULT_MODEL=openrouter/auto
AI_API_ENABLED=true`}</code></pre>
              </CardBody>
            </Card>
            <Card>
              <CardHeader><CardTitle>3. Develop</CardTitle></CardHeader>
              <CardBody>
                <pre className="bg-muted p-4 rounded text-sm overflow-x-auto"><code>{`npm run dev       # Start dev server
npm run test      # Run tests
npm run build     # Production build
npm run lint      # Type-check + lint`}</code></pre>
              </CardBody>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto max-w-6xl px-4 py-8 text-center text-sm text-muted-foreground">
          <p>Built with Next.js 16, Tailwind v4, TypeScript, and OpenRouter</p>
          <p className="mt-1">
            <a href="https://github.com/mosijabb/AppTemplate" className="underline hover:no-underline" target="_blank" rel="noopener">GitHub</a>
            &middot; MIT License &middot; MosiTemplate
          </p>
        </div>
      </footer>
    </div>
  );
}