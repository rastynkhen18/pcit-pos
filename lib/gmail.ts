import type { Store } from "./types";

export const gmOn = (S: Store) => !!(S.gm && S.gm.url && S.gm.key);
export const maskE = (m?: string) => {
  const p = String(m || "").split("@");
  return p[0] ? p[0].slice(0, 2) + "***@" + (p[1] || "") : "your Gmail";
};

/** Talks to the Google Apps Script web app (same protocol as the original single-file POS). */
export async function gmCall(S: Store, a: string, x: Record<string, unknown> = {}) {
  if (!gmOn(S)) throw new Error("Gmail is not set up (Settings > Gmail security)");
  const gm = S.gm!;
  const body = { key: gm.key, action: a, ...x };
  let j: { ok?: boolean; a?: string; error?: string; info?: unknown } = {};
  let err: unknown = null, fb = false;
  try { const r = await fetch(gm.url!, { method: "POST", body: JSON.stringify(body) }); j = await r.json(); }
  catch (e) { err = e; }
  if (err) {
    fb = true;
    try { const r = await fetch(gm.url! + (gm.url!.includes("?") ? "&" : "?") + "p=" + encodeURIComponent(JSON.stringify(body))); j = await r.json(); err = null; }
    catch (e) { err = e; }
  }
  if (err) throw new Error('Cannot reach the Gmail script. Check: 1) internet, 2) the Web app URL ends with /exec, 3) Deploy > "Who has access" = Anyone, 4) after editing the script use Deploy > Manage deployments > New version');
  if (fb && a === "send" && /wait a minute/.test(j.error || "")) return { ok: true, a };
  if (j.ok && j.a !== a) throw new Error("The Gmail script is outdated - paste the new Gmail-Recovery-Script.gs and deploy a New version");
  if (!j.ok) throw new Error(j.error || "Failed");
  return j;
}
