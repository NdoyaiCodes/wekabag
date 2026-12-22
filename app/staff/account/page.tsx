import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import SettingsView from "./view";

export const metadata = { title: "Settings: Wekabag", robots: { index: false } };

export default async function Account() {
  return <Shell staff={await requireStaff()} active="settings"><SettingsView /></Shell>;
}
