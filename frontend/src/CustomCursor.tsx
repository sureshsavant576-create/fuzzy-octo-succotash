import { useEffect, useRef } from "react";
import "./cursor.css";

const INTERACTIVE = "a, button, [role='button'], [role='tab'], select, summary, [data-cursor='interactive']";
const TEXT_ENTRY = "input:not([type='range']):not([type='checkbox']):not([type='radio']), textarea, [contenteditable='true']";

export default function CustomCursor() {
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cursor = cursorRef.current;
    const supportsCustomCursor = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!cursor || !supportsCustomCursor.matches || reducedMotion.matches) return;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      document.body.classList.add("has-custom-cursor");
      cursor.style.setProperty("--cursor-x", `${event.clientX}px`);
      cursor.style.setProperty("--cursor-y", `${event.clientY}px`);
      cursor.classList.add("is-visible");

      const target = event.target;
      const element = target instanceof Element ? target : null;
      cursor.classList.toggle("is-interactive", Boolean(element?.closest(INTERACTIVE)));
      cursor.classList.toggle("is-text-entry", Boolean(element?.closest(TEXT_ENTRY)));
    };

    const onPointerDown = () => cursor.classList.add("is-down");
    const onPointerUp = () => cursor.classList.remove("is-down");
    const onPointerLeave = () => cursor.classList.remove("is-visible", "is-down");
    const onKeyDown = () => {
      document.body.classList.remove("has-custom-cursor");
      cursor.classList.remove("is-visible", "is-down");
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("keydown", onKeyDown);
      document.body.classList.remove("has-custom-cursor");
    };
  }, []);

  return (
    <div ref={cursorRef} className="site-cursor" aria-hidden="true">
      <span className="site-cursor__dot" />
      <span className="site-cursor__ticks" />
    </div>
  );
}
