import { useState, type PointerEvent as ReactPointerEvent } from "react";
import { hideAll } from "tippy.js";

/** Cuánto hay que mover el puntero para que sea un arrastre y no un clic. */
const THRESHOLD = 6;

const zoneAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-zone]")?.dataset.zone ?? null;

const makeGhost = (source: HTMLElement) => {
  const ghost = document.createElement("div");
  ghost.className = "wf-ghost";
  ghost.style.width = `${source.offsetWidth}px`;
  ghost.append(source.firstElementChild!.cloneNode(true));
  document.body.append(ghost);
  return ghost;
};

/**
 * Arrastra una carta hasta una zona (`data-zone`). Usa eventos de puntero porque el arrastre nativo no
 * suelta nada cuando el origen contiene un `<button>`, y las cartas lo son.
 */
export function useCardDrag<T>(onDrop: (payload: T, zone: string) => void) {
  const [dragged, setDragged] = useState<T | null>(null);
  const [zone, setZone] = useState<string | null>(null);

  const start = (event: ReactPointerEvent<HTMLElement>, payload: T) => {
    if (event.button !== 0) return;
    const source = event.currentTarget;
    const box = source.getBoundingClientRect();
    const { clientX: startX, clientY: startY, pointerId } = event;
    const listeners = new AbortController();
    const { signal } = listeners;
    let ghost: HTMLElement | null = null;

    const finish = () => {
      listeners.abort();
      if (!ghost) return;
      ghost.remove();
      setDragged(null);
      setZone(null);
    };

    window.addEventListener("pointermove", ({ clientX, clientY }) => {
      if (!ghost) {
        if (Math.hypot(clientX - startX, clientY - startY) < THRESHOLD) return;
        // Con el puntero capturado, las cartas por las que pasa no abren su tooltip.
        source.setPointerCapture?.(pointerId);
        hideAll({ duration: 0 });
        ghost = makeGhost(source);
        setDragged(payload);
      }
      ghost.style.transform = `translate(${box.left + clientX - startX}px, ${box.top + clientY - startY}px)`;
      setZone(zoneAt(clientX, clientY));
    }, { signal });

    window.addEventListener("pointerup", ({ clientX, clientY }) => {
      const wasDragging = ghost !== null;
      finish();
      if (!wasDragging) return;
      // Soltar también emite un clic sobre la carta de origen, y ese clic la montaría.
      const swallow = (click: MouseEvent) => click.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true));
      const target = zoneAt(clientX, clientY);
      if (target) onDrop(payload, target);
    }, { signal });

    window.addEventListener("pointercancel", finish, { signal });
    window.addEventListener("dragstart", (native) => native.preventDefault(), { signal });
    window.addEventListener("keydown", (key) => {
      if (key.key !== "Escape" || !ghost) return;
      key.stopImmediatePropagation();
      finish();
    }, { capture: true, signal });
  };

  return { dragged, zone, start };
}
