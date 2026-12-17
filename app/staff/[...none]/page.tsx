import { notFound } from "next/navigation";

/** A mistyped dashboard address gets the staff page for it, not the customers' one. */
export default function None() {
  notFound();
}
