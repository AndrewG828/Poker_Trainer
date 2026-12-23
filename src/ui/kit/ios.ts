/* ios.ts : sound unlock, haptics, install state */
export const isIOS = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
export const isInstalled = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;

/* Web Audio only, "ambient": obeys the silent switch and mixes with the player's own music. */
let ctx: AudioContext | null = null;
export function audio(): AudioContext {
  if (ctx) return ctx;
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";
  const c = (ctx = new AudioContext({ latencyHint: "interactive" }));
  const wake = () => { if (c.state !== "running" && c.state !== "closed") c.resume().catch(() => {}); };   // "suspended", and "interrupted" after a call or Siri
  for (const t of ["pointerup", "touchend", "click", "keydown"]) addEventListener(t, wake, { capture: true, passive: true });   // keep forever
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  return c;
}

/* Haptic tick on a real tap. Programmatic label.click() stopped working in Safari 26.5; a trusted tap on a
   label bound to <input switch> still ticks. Technique: ios-haptics 3.4.0 (MIT).
   In React keep the button's text inside a <span>, or React deletes the label when the text changes. */
export function hapticTap(el: HTMLElement): () => void {
  if (!isIOS) return () => {};
  const label = document.createElement("label"), sw = document.createElement("input");
  sw.type = "checkbox"; sw.setAttribute("switch", ""); sw.tabIndex = -1;
  sw.style.cssText = "position:absolute;width:1px;height:1px;margin:0;visibility:hidden";
  sw.addEventListener("click", (e) => e.stopPropagation());                                        // the forwarded click must not fire onClick twice
  label.setAttribute("aria-hidden", "true");
  label.style.cssText = "position:absolute;inset:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent";
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  label.append(sw); el.append(label);
  return () => label.remove();
}
