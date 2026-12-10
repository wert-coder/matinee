import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusable(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      element.tabIndex >= 0 &&
      element.getClientRects().length > 0 &&
      element.getAttribute("aria-hidden") !== "true",
  );
}

let openDialogs = 0;
let previousOverflow = "";

function lockBackground() {
  if (openDialogs === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    for (const element of [
      document.getElementById("main"),
      document.querySelector<HTMLElement>(".topbar"),
      document.querySelector<HTMLElement>(".site-footer"),
      document.querySelector<HTMLElement>(".mobile-nav"),
    ]) {
      element?.setAttribute("inert", "");
    }
  }
  openDialogs += 1;
}

function unlockBackground() {
  openDialogs = Math.max(0, openDialogs - 1);
  if (openDialogs === 0) {
    document.body.style.overflow = previousOverflow;
    for (const element of [
      document.getElementById("main"),
      document.querySelector<HTMLElement>(".topbar"),
      document.querySelector<HTMLElement>(".site-footer"),
      document.querySelector<HTMLElement>(".mobile-nav"),
    ]) {
      element?.removeAttribute("inert");
    }
  }
}

export function useDialogFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null> | null,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockBackground();

    // The portal content is committed before this effect runs, so focus it now.
    // A deferred focus can steal focus back from a field the user has already
    // started typing in (for example, the password field of the account form).
    const container = containerRef.current;
    const target = initialFocusRef?.current ?? focusable(container)[0] ?? container;
    target?.focus({ preventScroll: true });

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const container = containerRef.current;
      if (!container) return;
      const items = focusable(container);
      if (!items.length) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      unlockBackground();
      returnFocus.current?.focus({ preventScroll: true });
    };
  }, [open, containerRef, initialFocusRef]);
}
