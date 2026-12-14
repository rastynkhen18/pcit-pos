export function toggleFs() {
  const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
  const r = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d);
    else { const p = (r.requestFullscreen || r.webkitRequestFullscreen)?.call(r); p?.catch?.(() => {}); }
  } catch { /* ignore */ }
}
