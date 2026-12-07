import { redirect } from "next/navigation";

/**
 * The old Overview page. Home (/) replaced it and shows the same figures, so
 * this route only redirects. `overview-data.ts` in this folder is still used by Home.
 */
export default function DashboardRoute(): never {
  redirect("/");
}
