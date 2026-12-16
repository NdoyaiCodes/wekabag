"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";

const pops = /^\/staff\/(b\/[0-9A-F]{8}|walk-in|ticket|day|alerts|account)$/;
const ease = "cubic-bezier(0.32, 0.72, 0, 1)"; // quick start, long soft landing
const wide = () => matchMedia("(min-width: 700px)").matches;
const calm = () => document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A dialog that grows out of whatever was clicked and shrinks back into it. */
export function useGrow() {
  const box = useRef<HTMLDialogElement>(null);
  const from = useRef<{ el: Element | null; rect: DOMRect | null }>({ el: null, rect: null });
  const leaving = useRef(false);

  const play = useCallback((way: "in" | "out") => {
    const dialog = box.current!;
    const { el, rect } = from.current;
    const now = el?.isConnected ? el.getBoundingClientRect() : null;
    const start = now?.width ? now : rect; // the button may have moved, or gone
    const end = dialog.getBoundingClientRect();
    const scale = start ? Math.min(0.9, Math.max(0.1, start.width / end.width)) : 0.9;
    const x = start ? start.x + start.width / 2 - (end.x + end.width / 2) : 0;
    const y = start ? start.y + start.height / 2 - (end.y + end.height / 2) : 0;
    const timing = { duration: calm() ? 0 : way === "in" ? 460 : 340, easing: ease, fill: "both" as const };
    const small = { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 0 };
    const full = { transform: "none", opacity: 1 };
    const [shade, frames] = way === "in"
      ? [[0, 1], [small, { opacity: 1, offset: 0.4 }, full]]
      : [[1, 0], [full, { opacity: 1, offset: 0.5 }, small]];
    dialog.animate({ opacity: shade }, { ...timing, pseudoElement: "::backdrop" });
    return dialog.animate(frames, timing).finished;
  }, []);

  const show = useCallback((el: Element | null) => {
    const dialog = box.current;
    if (!dialog || dialog.open) return;
    from.current = { el, rect: el?.getBoundingClientRect() ?? null };
    leaving.current = false;
    dialog.showModal();
    play("in").catch(() => {});
  }, [play]);

  const hide = useCallback(async () => {
    const dialog = box.current;
    if (!dialog?.open || leaving.current) return;
    leaving.current = true;
    await play("out").catch(() => {});
    dialog.close();
    dialog.getAnimations().forEach((a) => a.cancel());
  }, [play]);

  // Escape and clicks outside use the same way out
  const props = {
    ref: box,
    onCancel: (e: React.SyntheticEvent) => { if (e.target === box.current) { e.preventDefault(); hide(); } },
    onClick: (e: React.MouseEvent) => { if (e.target === box.current) hide(); },
  };
  return { box, show, hide, props };
}

type Pop = { open: (path: string, el: Element | null) => boolean; refresh: () => void };
const Context = createContext<Pop>({ open: () => false, refresh: () => {} });
export const usePop = () => useContext(Context);

/** On larger screens, links to short tasks open as a pop-up over the page. Phones keep full pages. */
export default function PopUps({ openView, children }: {
  openView: (path: string) => Promise<React.ReactNode>; children: React.ReactNode;
}) {
  const { box, show, hide, props } = useGrow();
  const [view, setView] = useState<{ path: string; content: React.ReactNode } | null>(null);
  const [, start] = useTransition();
  const inner = useRef<HTMLDivElement>(null);
  const wanted = useRef("");
  const pathname = usePathname();
  const router = useRouter();

  const load = useCallback((path: string) => {
    wanted.current = path;
    return new Promise<void>((done) => start(async () => {
      try {
        const content = await openView(path);
        if (wanted.current === path) start(() => setView({ path, content }));
      } catch {
        router.push(path); // signed out or offline: the full page knows what to do
      }
      done();
    }));
  }, [router, openView]);

  const open = useCallback((path: string, el: Element | null) => {
    if (!pops.test(path) || !wide()) return false;
    const loading = load(path);
    if (!box.current?.open) {
      setView({ path, content: null });
      // a short wait lets a quick answer arrive first, so the box usually grows already filled
      Promise.race([loading, new Promise((r) => setTimeout(r, 180))]).then(() => wanted.current === path && show(el));
    }
    return true;
  }, [box, load, show]);
  const refresh = useCallback(() => { if (box.current?.open) load(wanted.current); }, [box, load]);

  useEffect(() => { hide(); }, [pathname, hide]); // moving to another page

  // when what is inside gets taller or shorter, the box follows smoothly
  useEffect(() => {
    let before = 0;
    const watch = new ResizeObserver(() => {
      const dialog = box.current;
      if (!dialog) return; // the page is going away
      const after = dialog.open ? dialog.offsetHeight : 0;
      if (before && after && Math.abs(after - before) > 2 && !calm())
        dialog.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 320, easing: ease });
      before = after;
    });
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, [box]);

  function click(e: React.MouseEvent) {
    const link = (e.target as Element).closest?.("a");
    if (!link || link.target || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || link.origin !== location.origin) return;
    if (link.pathname === pathname) return;
    if (open(link.pathname, link.closest(".rowlink") ?? link)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <Context value={{ open, refresh }}>
      <div className="app" onClickCapture={click}>
        {children}
        <dialog {...props} className={`pop ${view?.path.split("/")[2] ?? ""}`} aria-label="Details" onClose={() => { wanted.current = ""; setView(null); }}>
          <div ref={inner}>
            <button type="button" className="icon shut" aria-label="Close" onClick={hide}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            {view?.content ?? <p className="muted wait" role="status">Opening…</p>}
          </div>
        </dialog>
      </div>
    </Context>
  );
}
