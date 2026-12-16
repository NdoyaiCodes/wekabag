"use server";

import { requireStaff } from "@/lib/staff";
import SettingsView from "./account/view";
import AlertsView from "./alerts/view";
import DayView from "./day/view";
import PlanView from "./plan/view";
import Details from "./details";
import TicketView from "./ticket/view";
import WalkInView from "./walk-in/view";

/** The inside of a pop-up. Each view is the same one its full page uses. */
export async function openView(path: string): Promise<React.ReactNode> {
  await requireStaff();
  const [, , name, code] = String(path).split("/");
  if (name === "b") return (await Details({ code: String(code) })) ?? <p>No booking has that code.</p>;
  if (name === "walk-in") return <WalkInView />;
  if (name === "ticket") return <TicketView />;
  if (name === "day") return <DayView />;
  if (name === "plan") return <PlanView />;
  if (name === "alerts") return <AlertsView />;
  if (name === "account") return <SettingsView />;
  return null;
}
