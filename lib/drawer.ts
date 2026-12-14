/* Cash drawer through a USB/serial printer (Web Serial: Chrome/Edge only) */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let port: any = null;
export const drawerConnected = () => !!port;

export async function drwConnect(toast: (t: string) => void) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    port = await (navigator as any).serial.requestPort();
    await port.open({ baudRate: 9600 });
    toast("Drawer/printer connected");
  } catch { toast("Cannot connect (use Chrome/Edge with a USB/serial printer)"); }
}
export async function drwOpen(toast: (t: string) => void) {
  try {
    if (!port) return toast('Connect in Settings, or enable "open drawer" in the printer driver');
    const w = port.writable.getWriter();
    await w.write(new Uint8Array([27, 112, 0, 25, 250]));
    w.releaseLock();
  } catch { toast("Drawer failed"); }
}
