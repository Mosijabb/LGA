import { redirect } from "next/navigation";

/** /settings opens its first section. */
export default function SettingsIndex() {
  redirect("/settings/preferences");
}
