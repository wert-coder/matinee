import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import { useEffect, useState } from "react";

export interface Location {
  pathname: string;
  search: string;
}

if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}

interface MatineeHistoryState {
  matineeScroll?: number;
  matineeFrom?: string;
  matineeBrowse?: string;
}

function historyState(): MatineeHistoryState {
  return (window.history.state ?? {}) as MatineeHistoryState;
}

function currentLocation(): Location {
  if (typeof window === "undefined") return { pathname: "/", search: "" };
  return { pathname: window.location.pathname, search: window.location.search };
}

function scrollToPosition(top: number) {
  // Route changes and history restores are not reading flows; never animate them.
  window.scrollTo({ top, left: 0, behavior: "instant" as ScrollBehavior });
}

export function useLocation(): Location {
  const [location, setLocation] = useState(currentLocation);

  useEffect(() => {
    function update() {
      setLocation(currentLocation());
    }
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  // Restore after the destination has rendered. Async pages (a film outside the
  // catalogue, a cold catalogue fetch) grow after the first paint, so keep retrying
  // while the document height catches up and stop as soon as the user scrolls away.
  useEffect(() => {
    const scroll = window.history.state?.matineeScroll;
    if (typeof scroll !== "number" || scroll <= 0) return;
    scrollToPosition(scroll);
    if (typeof ResizeObserver === "undefined") return;

    let lastY = window.scrollY;
    const observer = new ResizeObserver(() => {
      if (Math.abs(window.scrollY - lastY) > 2) {
        observer.disconnect();
        return;
      }
      scrollToPosition(scroll);
      lastY = window.scrollY;
      if (document.documentElement.scrollHeight - window.innerHeight >= scroll) {
        observer.disconnect();
      }
    });
    observer.observe(document.documentElement);
    const timer = window.setTimeout(() => observer.disconnect(), 10_000);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [location]);

  return location;
}

export function usePath(): string {
  return useLocation().pathname;
}

/**
 * The filtered Browse URL that led to the current film, so "Back to browse"
 * can return to the same genre, decade, service, and sort.
 */
export function browseReturnHref(): string {
  if (typeof window === "undefined") return "/browse";
  const candidate = historyState().matineeBrowse;
  return typeof candidate === "string" && candidate.startsWith("/browse")
    ? candidate
    : "/browse";
}

export function navigate(to: string) {
  const target = new URL(to, window.location.href);
  const current = `${window.location.pathname}${window.location.search}`;
  const next = `${target.pathname}${target.search}`;
  if (next === current && !target.hash) {
    scrollToPosition(0);
    return;
  }

  const state = historyState();
  const browseReturn = current.startsWith("/browse")
    ? current
    : typeof state.matineeBrowse === "string" &&
        state.matineeBrowse.startsWith("/browse")
      ? state.matineeBrowse
      : null;
  const filmTarget = target.pathname.startsWith("/film/");

  // Remember where this entry was before leaving it so Back can return there.
  window.history.replaceState(
    { ...state, matineeScroll: window.scrollY },
    "",
    current,
  );
  window.history.pushState(
    {
      matineeScroll: 0,
      matineeFrom: current,
      ...(filmTarget && browseReturn ? { matineeBrowse: browseReturn } : {}),
    },
    "",
    `${next}${target.hash}`,
  );
  window.dispatchEvent(new PopStateEvent("popstate"));
  scrollToPosition(0);
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  children: ReactNode;
}

export function Link({ to, children, onClick, ...rest }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (rest.target && rest.target !== "_self") return;
    event.preventDefault();
    navigate(to);
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
