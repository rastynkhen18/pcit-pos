"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { KEY, RECOVERY_KEY } from "@/lib/utils";
import { gmCall, gmOn, maskE } from "@/lib/gmail";
import { PwField } from "./Bits";
import type { User } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/** After a correct username/password or badge scan. Admins may need a Gmail code. */
export function useGate() {
  const { S, login, modal, toast } = useApp();
  return async function gate(u: User) {
    if (u.r === "admin" && gmOn(S) && S.gm!.two) {
      let t = 0;
      try { t = +(localStorage.getItem(KEY + "_td_" + u.u) || 0); } catch { /* ignore */ }
      if (t > Date.now()) return login(u);
      toast("Sending code to " + maskE(S.gm!.email) + "…");
      try { await gmCall(S, "send", { hint: 'Login verification for admin "' + u.u + '"' }); }
      catch (e) { return toast((e as Error).message); }
      modal(<VerifyModal u={u} />);
      return;
    }
    login(u);
  };
}

function VerifyModal({ u }: { u: User }) {
  const { S, login, closeM, toast } = useApp();
  const [c, setC] = useState(""), [td, setTd] = useState(false);
  const check = async () => {
    if (!c.trim()) return;
    try { await gmCall(S, "verify", { code: c.trim() }); } catch (e) { return toast((e as Error).message); }
    if (td) { try { localStorage.setItem(KEY + "_td_" + u.u, String(Date.now() + 30 * 864e5)); } catch { /* ignore */ } }
    login(u);
  };
  return (
    <div className="np w-[min(400px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Gmail verification</h2>
      <p className="text-sm">Enter the 6-digit code sent to <b>{maskE(S.gm?.email)}</b>.</p>
      <Input aria-label="Gmail verification code" autoFocus value={c} onChange={(e) => setC(e.target.value)} inputMode="numeric" maxLength={6} autoComplete="one-time-code" className="h-12 text-center text-2xl tracking-[0.3em]" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-primary" checked={td} onChange={(e) => setTd(e.target.checked)} />Trust this device for 30 days</label>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={check}>Verify</Button></div>
    </div>
  );
}

/** "Forgot admin username or password?" */
export function ForgotModal() {
  const { S, closeM, toast, save, modal } = useApp();
  if (gmOn(S)) return <GmRecover />;
  return <KeyReset close={closeM} toast={toast} S={S} save={save} modal={modal} />;
}
function KeyReset({ close, toast, S, save }: { close: () => void; toast: (t: string, type?: "success") => void; S: ReturnType<typeof useApp>["S"]; save: () => Promise<boolean>; modal: unknown }) {
  const [k, setK] = useState(""), [p, setP] = useState("");
  const go = async () => {
    if (k.trim().toUpperCase() !== RECOVERY_KEY) return toast("Wrong recovery key");
    if (!p || p.length < 4) return toast("Enter a new password (at least 4 characters)");
    let a = S.users.find((x) => x.u === "admin") || S.users.find((x) => x.r === "admin");
    if (!a) { a = { u: "admin", p: "", n: "Administrator", r: "admin" }; S.users.push(a); }
    a.p = p; a.r = "admin";
    if (!(await save())) return;
    close(); toast('Password reset. Log in as "' + a.u + '"', "success");
  };
  return (
    <div className="np w-[min(400px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Reset admin password</h2>
      <p className="text-sm text-muted-foreground">Tip: set up Gmail recovery in Settings &gt; Gmail security to recover by email.</p>
      <div className="space-y-1.5"><label className="text-sm font-medium">Recovery key</label><PwField value={k} onChange={setK} /></div>
      <div className="space-y-1.5"><label className="text-sm font-medium">New admin password</label><PwField value={p} onChange={setP} /></div>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={close}>Cancel</Button><Button onClick={go}>Reset password</Button></div>
    </div>
  );
}

function GmRecover() {
  const { S, closeM, modal, toast } = useApp();
  const send = async () => {
    const ad = S.users.filter((u) => u.r === "admin").map((u) => u.u).join(", ");
    toast("Sending…");
    try { await gmCall(S, "send", { hint: "Admin username(s): " + (ad || "(none)") + "\nPurpose: account recovery" }); }
    catch (e) { return toast((e as Error).message); }
    modal(<GmCode />);
  };
  return (
    <div className="np w-[min(400px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Recover with Gmail</h2>
      <p className="text-sm">Forgot your admin username or password? A 6-digit code and your admin username(s) will be emailed to <b>{maskE(S.gm?.email)}</b>.</p>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={send}>Send code</Button></div>
    </div>
  );
}
function GmCode() {
  const { S, closeM, modal, toast } = useApp();
  const [c, setC] = useState("");
  const check = async () => {
    if (!c.trim()) return;
    try { await gmCall(S, "verify", { code: c.trim() }); } catch (e) { return toast((e as Error).message); }
    modal(<GmNewPw />);
  };
  return (
    <div className="np w-[min(400px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Enter the code</h2>
      <p className="text-sm">Check <b>{maskE(S.gm?.email)}</b> for the 6-digit code. The email also shows your admin username.</p>
      <Input aria-label="Gmail recovery code" autoFocus value={c} onChange={(e) => setC(e.target.value)} inputMode="numeric" maxLength={6} className="h-12 text-center text-2xl tracking-[0.3em]" />
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={check}>Verify</Button></div>
    </div>
  );
}
function GmNewPw() {
  const { S, closeM, save, toast } = useApp();
  const ad = S.users.filter((u) => u.r === "admin");
  const [un, setUn] = useState(ad[0]?.u || "admin"), [p, setP] = useState("");
  const set = async () => {
    if (p.length < 4) return toast("Enter a new password (at least 4 characters)");
    let u = S.users.find((x) => x.u === un);
    if (!u) { u = { u: un, p: "", n: "Administrator", r: "admin" }; S.users.push(u); }
    u.p = p;
    if (!(await save())) return;
    closeM(); toast('Password updated. Log in as "' + u.u + '"', "success");
  };
  return (
    <div className="np w-[min(400px,86vw)] space-y-3">
      <h2 className="text-lg font-semibold">Set a new password</h2>
      <div className="space-y-1.5"><label htmlFor="recovery-admin" className="text-sm font-medium">Admin account</label>
      <Select id="recovery-admin" value={un} onChange={(e) => setUn(e.target.value)}>
        {ad.length ? ad.map((u) => <option key={u.u} value={u.u}>{u.u} ({u.n})</option>) : <option value="admin">admin (new)</option>}
      </Select></div>
      <div className="space-y-1.5"><label className="text-sm font-medium">New password</label><PwField value={p} onChange={setP} auto="new-password" /></div>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Cancel</Button><Button onClick={set}>Save password</Button></div>
    </div>
  );
}
