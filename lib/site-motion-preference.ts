export const SITE_MOTION_PREFERENCE_EVENT = "golden:site-motion-preference";

export function isSiteMotionPaused() {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.motionPaused === "true"
  );
}

export function setSiteMotionPaused(paused: boolean) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.motionPaused = String(paused);
  window.dispatchEvent(new Event(SITE_MOTION_PREFERENCE_EVENT));
}

export function subscribeToSiteMotionPreference(listener: () => void) {
  window.addEventListener(SITE_MOTION_PREFERENCE_EVENT, listener);
  return () =>
    window.removeEventListener(SITE_MOTION_PREFERENCE_EVENT, listener);
}
