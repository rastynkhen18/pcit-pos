"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { genUserCode, pgStyle } from "@/lib/utils";
import type { Role, User } from "@/lib/types";
import Barcode from "../Barcode";
import { Eye, EyeOff, Plus, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

function BadgeModal({ idx }: { idx: number }) {
  const { S, closeM } = useApp();
  const L = idx < 0 ? S.users : [S.users[idx]];
  useEffect(() => { pgStyle("L"); }, []);
  return (
    <>
      <div className="np" style={{ textAlign: "center" }}><b>Login badge{idx < 0 ? "s" : ""}</b><br /><small>Scan this barcode on the login screen to sign in.</small></div>
      <div className="grid grid-cols-2 gap-3 print:grid-cols-2">{L.map((u) => <div className="break-inside-avoid rounded-lg border border-foreground/30 p-3 text-center text-sm print:rounded-none" key={u.u}><b>{S.co.name}</b><br />{u.n} ({u.r})<br /><Barcode code={u.bc || ""} height={50} /></div>)}</div>
      <p className="np mt-4 flex justify-end gap-2"><Button variant="outline" onClick={closeM}>Close</Button><Button onClick={() => window.print()}><Printer aria-hidden="true" />Print (Letter)</Button></p>
    </>
  );
}

function UserRow({ u, i }: { u: User; i: number }) {
  const { S, U, setV, save, refresh, rerender, toast, modal, confirm } = useApp();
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
    if (!(await confirm("Make a new barcode for " + u.n + "? The old badge will stop working."))) return;
    u.bc = genUserCode(S.users);
    if (!(await save())) { await refresh(); return; }
    rerender(); toast("New barcode created");
  };
  return (
    <TableRow>
      <TableCell><Input aria-label={`Full name for ${u.u}`} value={n} onChange={(e) => setN(e.target.value)} /></TableCell>
      <TableCell><Input aria-label={`Username for ${u.u}`} value={un} onChange={(e) => setUn(e.target.value)} /></TableCell>
      <TableCell><Select aria-label={`Role for ${u.u}`} value={r} onChange={(e) => setR(e.target.value as Role)}>{["cashier", "admin"].map((x) => <option key={x}>{x}</option>)}</Select></TableCell>
      <TableCell className="whitespace-nowrap"><span>{showCur ? u.p : "••••••"}</span> <Button variant="outline" size="icon-sm" aria-label={`${showCur ? "Hide" : "Show"} current password for ${u.u}`} onClick={() => setShowCur(!showCur)}>{showCur ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button></TableCell>
      <TableCell className="whitespace-nowrap"><div className="flex items-center gap-1"><Input aria-label={`New password for ${u.u}`} type={showNp ? "text" : "password"} placeholder="Leave blank to keep" value={np} onChange={(e) => setNp(e.target.value)} /><Button variant="outline" size="icon-sm" aria-label={`${showNp ? "Hide" : "Show"} new password for ${u.u}`} onClick={() => setShowNp(!showNp)}>{showNp ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button></div></TableCell>
      <TableCell className="text-center"><Barcode code={u.bc || ""} height={28} /><div className="mt-1 flex justify-center gap-1"><Button variant="outline" size="sm" onClick={() => modal(<BadgeModal idx={i} />)}><Printer aria-hidden="true" />Badge</Button><Button variant="outline" size="icon-sm" aria-label={`Generate new barcode for ${u.u}`} onClick={regen}><RefreshCw aria-hidden="true" /></Button></div></TableCell>
      <TableCell className="whitespace-nowrap"><div className="flex gap-1"><Button size="sm" onClick={saveUser}>Save</Button><Button variant="destructive" size="icon-sm" aria-label={`Delete ${u.u}`} onClick={del}><Trash2 aria-hidden="true" /></Button></div></TableCell>
    </TableRow>
  );
}

export default function UsersView() {
  const { S, save, refresh, rerender, toast, modal } = useApp();
  const [f, setF] = useState({ n: "", u: "", p: "", r: "cashier" as Role }), [show, setShow] = useState(false);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(S.users.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleUsers = S.users.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const add = async () => {
    const u = f.u.trim(), p = f.p, n = f.n.trim();
    if (!u || !p || !n) return toast("Fill all fields");
    if (S.users.some((x) => x.u === u)) return toast("Username exists");
    S.users.push({ u, p, n, r: f.r, bc: genUserCode(S.users) });
    if (!(await save())) { await refresh(); return; }
    setF({ n: "", u: "", p: "", r: "cashier" }); rerender(); toast("User added");
  };
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Add cashier / user</CardTitle><CardDescription>Create a cashier or administrator account with a scannable login badge.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5"><label htmlFor="user-name" className="text-sm font-medium">Full name</label><Input id="user-name" value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} /></div>
            <div className="space-y-1.5"><label htmlFor="user-username" className="text-sm font-medium">Username</label><Input id="user-username" value={f.u} onChange={(e) => setF({ ...f, u: e.target.value })} /></div>
            <div className="space-y-1.5"><label htmlFor="user-password" className="text-sm font-medium">Password</label><div className="flex gap-2"><Input id="user-password" type={show ? "text" : "password"} autoComplete="new-password" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} /><Button type="button" variant="outline" size="icon" aria-label={`${show ? "Hide" : "Show"} password`} onClick={() => setShow(!show)}>{show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</Button></div></div>
            <div className="space-y-1.5"><label htmlFor="user-role" className="text-sm font-medium">Role</label><Select id="user-role" value={f.r} onChange={(e) => setF({ ...f, r: e.target.value as Role })}><option value="cashier">cashier</option><option value="admin">admin</option></Select></div>
          </div>
          <Button onClick={add}><Plus aria-hidden="true" />Add user</Button>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>Users <span className="text-muted-foreground">({S.users.length})</span></CardTitle><CardDescription>Edit a user and save the row to apply changes.</CardDescription></div><Button variant="outline" onClick={() => modal(<BadgeModal idx={-1} />)}><Printer aria-hidden="true" />Print all login badges</Button></div></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">Each user has a barcode badge. Scan it on the login screen to sign in.</p>
          <Table><TableHeader><TableRow><TableHead>Full name</TableHead><TableHead>Username</TableHead><TableHead>Role</TableHead><TableHead>Current password</TableHead><TableHead>New password</TableHead><TableHead>Login barcode</TableHead><TableHead /></TableRow></TableHeader><TableBody>{visibleUsers.map((u, i) => <UserRow key={u.bc || u.u} u={u} i={(currentPage - 1) * PAGE_SIZE + i} />)}{!S.users.length && <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground">No users found.</TableCell></TableRow>}</TableBody></Table>
          <Pagination page={currentPage} pageSize={PAGE_SIZE} total={S.users.length} onPageChange={setPage} />
        </CardContent>
      </Card>
    </div>
  );
}
