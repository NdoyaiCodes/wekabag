"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** On larger screens, booking links inside open in the side panel. On phones they open the page. */
export function PanelLinks({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <div
      className="panellinks"
      onClickCapture={(e) => {
        const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="/staff/b/"]');
        if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || !matchMedia("(min-width: 700px)").matches) return;
        e.preventDefault();
        router.push(`/staff?b=${link.pathname.split("/").pop()}`, { scroll: false });
      }}
    >
      {children}
    </div>
  );
}

export default function Panel({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal();
  }, []);
  return (
    <dialog ref={box} className="panel" aria-label="Booking" onClose={() => router.push("/staff", { scroll: false })}
      onClick={(e) => e.target === box.current && box.current?.close()}>
      <div>
        <button type="button" className="act" onClick={() => box.current?.close()}>Close</button>
        {children}
      </div>
    </dialog>
  );
}
