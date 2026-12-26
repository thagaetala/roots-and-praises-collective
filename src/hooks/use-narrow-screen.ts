import { useSyncExternalStore } from "react";

// Tailwind's `sm` starts at 640px.
const NARROW = "(max-width: 639.98px)";

const watch = (onChange: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Whether the screen is as narrow as a phone's, kept up to date when it is turned or resized. */
export const useNarrowScreen = () =>
  useSyncExternalStore(
    watch,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
