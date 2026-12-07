/** The signed-in person as the shell shows them (account menu, avatar). */
export interface Viewer {
  name: string | null;
  email: string;
  workspaceName: string | null;
}

/**
 * Up to two initials for the avatar: from the name ("Alex Morgan" -> "AM"),
 * else from the email's local part ("alex.morgan@x" -> "AM", "alex@x" -> "A").
 */
export function initialsFor(viewer: Pick<Viewer, "name" | "email"> | null | undefined): string {
  if (!viewer) return "";
  const fromName = (viewer.name ?? "").trim();
  const source = fromName.length > 0 ? fromName : (viewer.email.split("@")[0] ?? "");
  const words = source.split(/[\s._-]+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words.slice(0, 1);
  return letters
    .map((w) => Array.from(w ?? "").find((ch) => /\p{L}|\p{N}/u.test(ch)) ?? "")
    .join("")
    .toUpperCase();
}
