import { redirect } from "next/navigation";

/**
 * Fit assessments are shown in Jobs (sorted by fit, with the full explanation
 * in the detail panel) and acted on in Discover; old links keep working.
 */
export default function MatchesRedirect() {
  redirect("/jobs");
}
