"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { genUserCode, pgStyle } from "@/lib/utils";
import type { Role, User } from "@/lib/types";
import Barcode from "../Barcode";

function BadgeModal({ idx }: { idx: number }) {
  const { S, closeM } = useApp();
  const L = idx < 0 ? S.users : [S.users[idx]];
  useEffect(() => { pgStyle("L"); }, []);
  return (
    <>
      <div className="np" style={{ textAlign: "center" }}><b>Login badge{idx < 0 ? "s" : ""}</b><br /><small>Scan this barcode on the login screen to sign in.</small></div>
      <div className="lb">{L.map((u) => <div key={u.u}><b>{S.co.name}</b><br />{u.n} ({u.r})<br /><Barcode code={u.bc || ""} height={50} /></div>)}</div>
      <p className="np" style={{ textAlign: "center" }}><button className="btn g" onClick={closeM}>Close</button> <button className="btn ok" onClick={() => window.print()}>🖨️ Print (Letter)</button></p>
    </>
  );
}

function UserRow({ u, i }: { u: User; i: number }) {
  const { S, U, setV, save, refresh, rerender, toast, modal } = useApp();
  const [n, setN] = useState(u.n), [un, setUn] = useState(u.u), [r, setR] = useState<Role>(u.r);
  const [np, setNp] = useState(""), [showNp, setShowNp] = useState(false), [showCur, setShowCur] = useState(false);
  const saveUser = async () => {
    if (!n.trim() || !un.trim()) return toast("Name and username are required");
    if (un.trim() !== u.u && S.users.some((x) => x.u === un.trim())) return toast("Username already exists");
    if (u.r === "admin" && r !== "admin" && !S.users.some((x, j) => j !== i && x.r === "admin")) return toast("Keep at least one admin");
    const nu = un.trim();
    if (nu !== u.u) { S.sales.forEach((x) => { if (x.cashier === u.u) x.cashier = nu; }); S.shifts.forEach((x) => { if (x.cashier === u.u) x.cashier = nu; }); }
    const self = u.u === U?.u;
    u.n = n.trim(); u.u = nu; u.r = r; if (np) u.p = np;
    if (self && r !== "admin") setV("pos");
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("User saved");
  };
  const del = async () => {
    if (u.u === U?.u) return toast("Cannot delete yourself");
    S.users = S.users.filter((x) => x.u !== u.u);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("User deleted");
  };
  const regen = async () => {
    if (!confirm("Make a new barcode for " + u.n + "? The old badge will stop working.")) return;
    u.bc = genUserCode(S.users);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("New barcode created");
  };
  return (
    <tr>
      <td><input value={n} onChange={(e) => setN(e.target.value)} /></td>
      <td><input value={un} onChange={(e) => setUn(e.target.value)} /></td>
      <td><select value={r} onChange={(e) => setR(e.target.value as Role)}>{["cashier", "admin"].map((x) => <option key={x}>{x}</option>)}</select></td>
      <td style={{ whiteSpace: "nowrap" }}><span>{showCur ? u.p : "••••••"}</span> <button className="btn g sm" onClick={() => setShowCur(!showCur)}>{showCur ? "🙈 Hide" : "👁 Show"}</button></td>
      <td style={{ whiteSpace: "nowrap" }}><input type={showNp ? "text" : "password"} placeholder="leave blank to keep" value={np} onChange={(e) => setNp(e.target.value)} /> <button className="btn g sm" onClick={() => setShowNp(!showNp)} title="Show/hide typing">👁</button></td>
      <td style={{ textAlign: "center" }}><Barcode code={u.bc || ""} height={28} /><br /><button className="btn g sm" onClick={() => modal(<BadgeModal idx={i} />)}>🖨️ Badge</button> <button className="btn g sm" onClick={regen}>New</button></td>
      <td style={{ whiteSpace: "nowrap" }}><button className="btn sm" onClick={saveUser}>Save</button> <button className="btn r sm" onClick={del}>Delete</button></td>
    </tr>
  );
}

export default function UsersView() {
  const { S, save, refresh, rerender, toast, modal } = useApp();
  const [f, setF] = useState({ n: "", u: "", p: "", r: "cashier" as Role }), [show, setShow] = useState(false);
  const add = async () => {
    const u = f.u.trim(), p = f.p, n = f.n.trim();
    if (!u || !p || !n) return toast("Fill all fields");
    if (S.users.some((x) => x.u === u)) return toast("Username exists");
    S.users.push({ u, p, n, r: f.r, bc: genUserCode(S.users) });
    if (!(await save())) { await refresh(); return; }
    setF({ n: "", u: "", p: "", r: "cashier" }); rerender();
  };
  return (
    <>
      <div className="card"><h2>Add cashier / user</h2>
        <div className="row">
          <div><label>Full name</label><input style={{ width: "100%" }} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></div>
          <div><label>Username</label><input style={{ width: "100%" }} value={f.u} onChange={(e) => setF({ ...f, u: e.target.value })} /></div>
          <div><label>Password</label><div style={{ display: "flex", gap: 6 }}><input type={show ? "text" : "password"} style={{ flex: 1, minWidth: 0 }} autoComplete="new-password" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} /><button className="btn g sm" type="button" onClick={() => setShow(!show)}>👁</button></div></div>
          <div><label>Role</label><select style={{ width: "100%" }} value={f.r} onChange={(e) => setF({ ...f, r: e.target.value as Role })}><option value="cashier">cashier</option><option value="admin">admin</option></select></div>
        </div>
        <p><button className="btn" onClick={add}>Add user</button></p>
      </div>
      <div className="card wrap"><h2>Users (edit, then press Save)</h2>
        <p className="np"><button className="btn g sm" onClick={() => modal(<BadgeModal idx={-1} />)}>🖨️ Print all login badges</button> <small>Each user has a barcode badge: scan it on the login screen to sign in (cashiers and admins).</small></p>
        <table><tbody>
          <tr><th>Full name</th><th>Username</th><th>Role</th><th>Current password</th><th>New password</th><th>Login barcode</th><th></th></tr>
          {S.users.map((u, i) => <UserRow key={u.bc || u.u} u={u} i={i} />)}
        </tbody></table>
      </div>
    </>
  );
}
