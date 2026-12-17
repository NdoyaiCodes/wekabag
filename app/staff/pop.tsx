"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { spring, travel, type Box } from "@/lib/grow";
import { calm, glide as ease } from "@/lib/motion";

const pops = /^\/staff\/(b\/[0-9A-F]{8}|walk-in|ticket|day|plan|alerts|account)$/;
const wide = () => matchMedia("(min-width: 700px)").matches;
const boxOf = (el: Element, rect = el.getBoundingClientRect()): Box =>
  ({ x: rect.x, y: rect.y, w: rect.width, h: rect.height, r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 });
const pieces = "h1, h2, p, li, legend, label, button, a, .lane, .qr";

/** What is inside arrives from the top down, one piece after the other, and each number rolls as its piece lands. */
function cascade(root: HTMLElement, wait: number) {
  if (calm()) return;
  const outer = (el: Element) => { const up = el.parentElement!.closest(pieces); return !up || !root.contains(up); };
  const rows = [...root.querySelectorAll<HTMLElement>(pieces)]
    .filter((el) => el.getClientRects().length && outer(el) && !el.closest(".shut, .asking"))
    .map((el) => ({ el, at: el.getBoundingClientRect() }))
    .sort((a, b) => Math.round(a.at.y - b.at.y) || a.at.x - b.at.x);
  const step = Math.min(70, 850 / rows.length); // a long list takes no longer than about a second
  rows.forEach(({ el }, i) => {
    const delay = wait + i * step;
    el.animate({ opacity: [0, 1], translate: ["0 -12px", "0 0"] }, { duration: 520, delay, easing: ease, fill: "backwards" });
    el.querySelectorAll(".odo").forEach((odo) => odo.dispatchEvent(new CustomEvent("roll", { detail: delay + 100 })));
  });
}

/** Cuts the shape of the pressed button out of the dark layer, and keeps it there if the button moves. */
function light(dialog: HTMLDialogElement, el: HTMLElement) {
  el.dataset.source = "";
  let last = "";
  const follow = () => {
    if (!dialog.open) return;
    let hole = "none";
    if (el.isConnected && el.getClientRects().length) {
      const b = boxOf(el), out = Math.max(0, parseFloat(getComputedStyle(el).outlineOffset) + 2);
      const [x, y, w, h] = [b.x - out, b.y - out, b.w + out * 2, b.h + out * 2];
      const r = Math.min(b.r + out, w / 2, h / 2), arc = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
      hole = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0ZM${x + r} ${y}h${w - 2 * r}${arc(r, r)}v${h - 2 * r}${arc(-r, r)}h${2 * r - w}${arc(-r, -r)}v${2 * r - h}${arc(r, -r)}Z")`;
    }
    if (hole !== last) dialog.style.setProperty("--hole", last = hole);
    requestAnimationFrame(follow);
  };
  follow();
}

/** The dialog grows out of the button that was clicked and shrinks back into it. The button stays where it is, outlined. */
export function useGrow(stay?: () => boolean) {
  const box = useRef<HTMLDialogElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const from = useRef<{ el: Element | null; place: Box | null; start?: Box }>({ el: null, place: null });
  const leaving = useRef(false);
  const run = useRef<{ main: Animation; all: Animation[]; from: number; to: number } | null>(null);
  const opened = useRef<Promise<unknown>>(Promise.resolve());

  const play = useCallback((to: 0 | 1) => {
    const dialog = box.current!;
    const { el, start: own } = from.current;
    // turning back half way starts from where things are now, not from the end
    const now = run.current;
    const start = now ? now.from + (now.to - now.from) * spring(now.main.effect!.getComputedTiming().progress ?? 1) : 1 - to;
    now?.all.forEach((a) => a.cancel());

    const here = el?.isConnected && el.getClientRects().length ? boxOf(el) : null; // the button may have moved, or gone
    const full = boxOf(dialog);
    const place = (to || now ? own : null) ?? here ?? from.current.place ?? { ...full, x: full.x + full.w * 0.05, y: full.y + full.h * 0.05, w: full.w * 0.9, h: full.h * 0.9 };
    const steps = travel(place, full, start, to);
    // people who asked their device for less motion get a short fade instead
    const timing = { duration: calm() ? 180 : to ? 620 : 520, fill: "both" as const };
    const colour = el && getComputedStyle(el).backgroundColor;
    const main = dialog.animate(calm() ? steps.map((s) => ({ opacity: s.p })) : steps.map((s) => s.box), timing);
    const all = [main, dialog.animate(steps.map((s) => s.shade), { ...timing, pseudoElement: "::backdrop" })];
    if (here) all.push(el!.animate(steps.map((s) => s.button), timing));
    if (!calm()) {
      all.push(inner.current!.animate(steps.map((s) => s.words), timing));
      const own = getComputedStyle(dialog).backgroundColor;
      if (colour && !/, 0\)|\/ 0\)/.test(colour)) all.push(dialog.animate({ backgroundColor: to ? [colour, own, own] : [own, own, colour] }, timing));
    }
    run.current = { main, all, from: start, to };
    return main.finished;
  }, []);

  const show = useCallback((el: Element | null, start?: Box) => {
    const dialog = box.current;
    if (!dialog || dialog.open) return;
    from.current = { el, place: el && boxOf(el), start };
    leaving.current = false;
    dialog.showModal();
    if (el) light(dialog, el as HTMLElement);
    cascade(inner.current!, 140);
    opened.current = play(1).catch(() => {});
  }, [play]);

  const hide = useCallback(async () => {
    const dialog = box.current;
    if (!dialog?.open || leaving.current) return;
    leaving.current = true;
    await play(0).catch(() => {});
    dialog.close();
  }, [play]);

  // closed by the browser itself: give the button its looks back
  useEffect(() => {
    const dialog = box.current!;
    const tidy = () => { run.current?.all.forEach((a) => a.cancel()); run.current = null; from.current.el?.removeAttribute("data-source"); dialog.style.removeProperty("--hole"); };
    dialog.addEventListener("close", tidy);
    return () => dialog.removeEventListener("close", tidy);
  }, []);

  // when what is inside gets taller or shorter, the box follows smoothly
  useEffect(() => {
    let before = 0;
    let follow: Animation | null = null;
    const watch = new ResizeObserver(() => {
      const dialog = box.current;
      if (!dialog) return; // the page is going away
      const seen = follow?.playState === "running" ? dialog.offsetHeight : before;
      follow?.cancel();
      const after = dialog.open ? dialog.offsetHeight : 0;
      if (seen && after && Math.abs(after - seen) > 2 && run.current?.main.playState === "finished" && !calm())
        follow = dialog.animate([{ height: `${seen}px` }, { height: `${after}px` }], { duration: 420, easing: ease });
      before = after;
    });
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);

  // Escape, the close button and clicks outside use the same way out, unless something typed would be lost
  const leave = useCallback(() => { if (!stay?.()) hide(); }, [hide, stay]);
  // the lit button sits in a hole in the dark layer, so a click there lands on the page itself
  useEffect(() => {
    const through = (e: MouseEvent) => { if (box.current?.open && e.target === document.documentElement) leave(); };
    document.addEventListener("click", through);
    return () => document.removeEventListener("click", through);
  }, [leave]);
  const props = {
    ref: box,
    // Chrome lets a repeated Escape skip the cancel event, so the key itself is handled too
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); leave(); } },
    onCancel: (e: React.SyntheticEvent) => { if (e.target === box.current) { e.preventDefault(); leave(); } },
    onClick: (e: React.MouseEvent) => { if (e.target === box.current) leave(); },
  };
  return { box, inner, opened, show, hide, leave, props };
}

type Pop = { open: (path: string, el: Element | null) => boolean; refresh: () => void };
const Context = createContext<Pop>({ open: () => false, refresh: () => {} });
export const usePop = () => useContext(Context);

/** On larger screens, links to short tasks open as a pop-up over the page. Phones keep full pages. */
export default function PopUps({ openView, children }: {
  openView: (path: string) => Promise<React.ReactNode>; children: React.ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const stay = useCallback(() => {
    const unsaved = !!document.querySelector(".pop[open] [data-unsaved]");
    setAsking(unsaved);
    return unsaved;
  }, []);
  const { box, inner, opened, show, hide, leave, props } = useGrow(stay);
  const [view, setView] = useState<{ path: string; content: React.ReactNode } | null>(null);
  const [, start] = useTransition();
  const shown = useRef(() => {});
  const wanted = useRef("");
  const seen = useRef("");
  const pathname = usePathname();
  const router = useRouter();

  const load = useCallback(async (path: string) => {
    wanted.current = path;
    setAsking(false);
    try {
      const content = await openView(path);
      const swap = box.current?.open && wanted.current === path;
      let old: Animation | undefined;
      if (swap) {
        await opened.current; // never change what is inside while the box is still growing
        old = inner.current!.animate({ opacity: [1, 0] }, { duration: 140, easing: "ease-in", fill: "forwards" });
        await old.finished.catch(() => {});
      }
      if (wanted.current === path) await new Promise<void>((ready) => {
        shown.current = ready;
        start(() => setView({ path, content }));
      });
      old?.cancel();
      if (swap) inner.current?.animate({ opacity: [0, 1] }, { duration: 320, easing: "ease-out" });
      if (swap && seen.current !== path) cascade(inner.current!, 0); // the same view with fresh numbers only fades
      seen.current = path;
    } catch {
      router.push(path); // signed out or offline: the full page knows what to do
    }
  }, [router, openView, box, inner, opened]);
  useLayoutEffect(() => shown.current(), [view]);

  const open = useCallback((path: string, el: Element | null, pill?: HTMLElement | null) => {
    if (!pops.test(path) || !wide()) return false;
    const loading = load(path);
    const start = pill ? boxOf(pill) : undefined;
    if (!box.current?.open) {
      setView({ path, content: null });
      // a short wait lets a quick answer arrive first, so the box usually grows already filled
      Promise.race([loading, new Promise((r) => setTimeout(r, 180))]).then(() => {
        if (wanted.current !== path) return;
        show(el, start);
        pill?.dispatchEvent(new Event("popped", { bubbles: true }));
      });
    }
    return true;
  }, [box, load, show]);
  const refresh = useCallback(() => { if (box.current?.open) load(wanted.current); }, [box, load]);

  useEffect(() => { hide(); }, [pathname, hide]); // moving to another page

  function click(e: React.MouseEvent) {
    const link = (e.target as Element).closest?.("a");
    if (!link || link.target || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || link.origin !== location.origin) return;
    if (link.pathname === pathname) return hide(); // already on that page: just close
    // a late pick-up opens once: it grows out of its pill and goes back to the bell, where it waits from now on
    const pill = link.closest<HTMLElement>(".late li");
    if (open(link.pathname, pill ? document.querySelector('.tools a[href="/staff/alerts"]') : link.closest(".rowlink") ?? link, pill)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return (
    <Context value={{ open, refresh }}>
      <div className="app" onClickCapture={click}>
        {children}
        <dialog {...props} className={`pop ${view?.path.split("/")[2] ?? ""}`} aria-label="Details" onClose={() => { wanted.current = ""; seen.current = ""; setView(null); setAsking(false); }}>
          <div ref={inner}>
            <button type="button" className="icon shut" aria-label="Close" onClick={leave}>
              <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            {asking && (
              <div className="asking" role="alertdialog" aria-label="Leave without saving?">
                <p><strong>Leave without saving?</strong> What you typed will be lost.</p>
                <button type="button" className="act" autoFocus onClick={() => setAsking(false)}>Keep editing</button>
                <button type="button" className="act bad" onClick={hide}>Leave</button>
              </div>
            )}
            {view?.content ?? <p className="muted wait" role="status">Opening…</p>}
          </div>
        </dialog>
      </div>
    </Context>
  );
}
