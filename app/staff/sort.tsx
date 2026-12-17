import { cookies } from "next/headers";
import { arrange } from "@/lib/motion";
import Sorter, { type Part } from "./sorter";

/** Cards people can put in their own order. Each device remembers it. */
export default async function Sort({ name, className, items }: { name: string; className: string; items: (Part | false)[] }) {
  const parts = items.filter((p) => p !== false);
  const saved = arrange(parts.map((p) => p.id), (await cookies()).get(`order-${name}`)?.value).join(".");
  return <Sorter name={name} className={className} items={parts} saved={saved} />;
}
