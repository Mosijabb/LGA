"use client";

import { cn } from "@/lib/utils";

interface KeyboardShortcutHintProps {
  shortcut: string;
  label?: string;
  className?: string;
}

function parseShortcut(shortcut: string): string[] {
  return shortcut
    .split("+")
    .map((s) => s.trim())
    .filter(Boolean);
}

const KEY_DISPLAY: Record<string, string> = {
  "⌘": "⌘",
  "⌥": "⌥",
  "⇧": "⇧",
  "⌃": "⌃",
  "cmd": "⌘",
  "ctrl": "⌃",
  "alt": "⌥",
  "shift": "⇧",
  "meta": "⌘",
  "mod": "⌘",
  "enter": "⏎",
  "esc": "⎋",
  "escape": "⎋",
  "space": "␣",
  "tab": "⇥",
  "up": "↑",
  "down": "↓",
  "left": "←",
  "right": "→",
};

export function KeyboardShortcutHint({ shortcut, label, className }: KeyboardShortcutHintProps) {
  const keys = parseShortcut(shortcut);

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {keys.map((key, i) => (
        <kbd
          key={i}
          className={cn(
            "inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-mono",
            "bg-surface border border-border text-muted-foreground",
            "whitespace-nowrap"
          )}
        >
          {KEY_DISPLAY[key.toLowerCase()] || key.toUpperCase()}
        </kbd>
      ))}
      {label && <span className="text-xs text-muted-foreground ml-1">{label}</span>}
    </span>
  );
}

export function KeyboardShortcutsHelp({ shortcuts }: { shortcuts: { shortcut: string; label: string }[] }) {
  return (
    <div className="space-y-2">
      {shortcuts.map(({ shortcut, label }, i) => (
        <div key={i} className="flex items-center justify-between py-1">
          <KeyboardShortcutHint shortcut={shortcut} />
          <span className="text-sm text-foreground">{label}</span>
        </div>
      ))}
    </div>
  );
}