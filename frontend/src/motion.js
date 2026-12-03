// Shared animation settings so motion feels consistent across the app.
export const ease = [0.22, 1, 0.36, 1];

export const page = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.45, ease } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2 } },
};

export const stagger = (gap = 0.08, delay = 0) => ({
  animate: { transition: { staggerChildren: gap, delayChildren: delay } },
});

export const fadeUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

export const WELCOMED_KEY = "estatehub.welcomed";

export function markWelcomed() {
  try {
    localStorage.setItem(WELCOMED_KEY, "1");
  } catch {
    /* storage can be unavailable in private mode; the splash will just show again */
  }
}

export function hasBeenWelcomed() {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "1";
  } catch {
    return true;
  }
}
