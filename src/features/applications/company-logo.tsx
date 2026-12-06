import { cn } from "@/lib/utils";

// Soft background / strong text pairs from the reference design.
const PALETTE: ReadonlyArray<readonly [string, string]> = [
  ["#e0e7ff", "#3730a3"],
  ["#dcfce7", "#166534"],
  ["#fce7f3", "#9d174d"],
  ["#fef3c7", "#92400e"],
  ["#e0f2fe", "#075985"],
  ["#ede9fe", "#5b21b6"],
];

function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

function paletteFor(name: string): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

/** Initials tile for a company (reference `.logo`). Decorative: the name is always shown next to it. */
export function CompanyLogo({ name, size = "md", className }: { name: string; size?: "sm" | "md"; className?: string }) {
  const [bg, fg] = paletteFor(name);
  return (
    <div
      aria-hidden
      className={cn(
        "grid flex-none place-items-center font-[650] tracking-[-0.02em]",
        size === "sm" ? "size-7 rounded-[7px] text-[11.5px]" : "size-8 rounded-[8px] text-[12.5px]",
        className
      )}
      style={{ background: bg, color: fg }}
    >
      {initials(name)}
    </div>
  );
}
