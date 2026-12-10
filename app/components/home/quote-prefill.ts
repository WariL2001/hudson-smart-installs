/**
 * Tiny store that lets the camera planner hand a plan to the quote form.
 * The planner calls setQuotePrefill(); ContactForm subscribes and fills its fields.
 */
export type QuotePrefill = { details: string; services: string[]; id: number };

let current: QuotePrefill | null = null;
const listeners = new Set<() => void>();

export function setQuotePrefill(details: string, services: string[]) {
  current = { details, services, id: (current?.id ?? 0) + 1 };
  listeners.forEach((listener) => listener());
}

export function subscribeQuotePrefill(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getQuotePrefill() {
  return current;
}
