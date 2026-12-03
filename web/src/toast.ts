import { useSyncExternalStore } from "react";

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: "default" | "error";
  action?: ToastAction;
}

let nextId = 1;
let items: ToastItem[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function toast(
  message: string,
  options: { tone?: "default" | "error"; action?: ToastAction; duration?: number } = {},
) {
  const id = nextId++;
  items = [...items, { id, message, tone: options.tone ?? "default", action: options.action }];
  emit();
  const duration = options.duration ?? (options.action ? 6000 : 3600);
  window.setTimeout(() => dismissToast(id), duration);
  return id;
}

export function dismissToast(id: number) {
  items = items.filter((item) => item.id !== id);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return items;
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
