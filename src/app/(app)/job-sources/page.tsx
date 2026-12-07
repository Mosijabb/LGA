import { redirect } from "next/navigation";

/** Job sources moved into Settings; old links keep working. */
export default function JobSourcesRedirect() {
  redirect("/settings/sources");
}
