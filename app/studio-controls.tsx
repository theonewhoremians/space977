import { Children, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

export function onPageHide(save: () => void) {
  const flush = () => save();
  const onVisibility = () => { if (document.hidden) flush(); };
  window.addEventListener("blur", flush);
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("blur", flush);
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

// A suspended page may never receive the pointer-up that normally ends a drag.
export function useSaveOnHide(editing: boolean, save: () => void) {
  const flush = useEffectEvent(save);
  useEffect(() => {
    if (editing) return onPageHide(() => flush());
  }, [editing]);
}

export function Sparkle() {
  return <svg className="sparkle" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11.3 2Q10 10.1 1.8 11.3Q.5 12 1.8 12.7Q10 14 11.3 22Q12 23.5 12.7 22Q14 14 22.2 12.7Q23.5 12 22.2 11.3Q14 10 12.7 2Q12 .5 11.3 2"/></svg>;
}

/** The track has fixed-width slides. Measure the actual CSS gap once per track. */
export function useCarousel(key = "") {
  const track = useRef<HTMLDivElement>(null);
  const measured = useRef<{ element: HTMLDivElement; step: number } | null>(null);
  const [position, setPosition] = useState({ key, index: 0 });
  const current = position.key === key ? position.index : 0;

  function step(el: HTMLDivElement) {
    if (measured.current?.element !== el) {
      const [first, second] = Array.from(el.children) as HTMLElement[];
      measured.current = { element: el, step: second ? second.offsetLeft - first.offsetLeft : 0 };
    }
    return measured.current.step;
  }

  function sync(event: React.UIEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    const width = step(el);
    const index = width ? Math.max(0, Math.min(el.childElementCount - 1, Math.round(el.scrollLeft / width))) : 0;
    if (index !== current || position.key !== key) setPosition({ key, index });
  }

  function select(index: number) {
    const el = track.current;
    if (el) el.scrollTo({ left: index * step(el), behavior: "smooth" });
  }

  return { track, current, sync, select };
}


export function Carousel({ children, label, className = "" }: {children: ReactNode; label: string; className?: string}) {
  const { track, current, sync, select } = useCarousel();
  const items = Children.toArray(children);
  return <div className={"slides " + className} aria-label={label}>
    <div ref={track} className="rail" onScroll={sync}>{items}</div>
    <div className="slide-dots" data-no-edit="true">{items.map((_, i) => <button key={i} aria-current={current === i} aria-label={label + " " + (i + 1)} onClick={() => select(i)}/>)}</div>
  </div>;
}


/** Leave horizontal gestures on the shelves and charts to the browser. */
export function useSwipeTabs<T extends string>(tabs:readonly T[], current:string, select:(tab:T)=>void) {
  const origin = useRef<{x:number; y:number} | null>(null);
  return {
    onTouchStart(event: React.TouchEvent) {
      const skip = (event.target as Element).closest(".rail, .analytics-carousel, .engagement-carousel, .text-edit-mode, input, select");
      const touch = event.touches[0];
      origin.current = !skip && event.touches.length === 1 ? {x:touch.clientX, y:touch.clientY} : null;
    },
    onTouchEnd(event: React.TouchEvent) {
      const start = origin.current;
      origin.current = null;
      if (!start || event.touches.length > 0) return;
      const {clientX,clientY} = event.changedTouches[0];
      const dx = clientX - start.x;
      if (Math.abs(dx) < 55 || Math.abs(dx) < 2*Math.abs(clientY - start.y)) return;
      const next = tabs[tabs.findIndex(tab => tab === current) - Math.sign(dx)];
      if (next) select(next);
    },
  };
}

