import { redirect } from "next/navigation";

/**
 * LGA entry point at `/`. Login is removed, so every visitor goes straight to
 * the dashboard, which uses the shared workspace.
 */
export default function Home() {
  redirect("/dashboard");
}
