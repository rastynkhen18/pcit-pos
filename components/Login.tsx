"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { toggleFs } from "@/lib/fullscreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverImg, LogoImg, PwField } from "./Bits";
import { ForgotModal, useGate } from "./AuthModals";

const ILL = `<svg viewBox="0 0 240 180" width="260"><rect x="30" y="100" width="180" height="60" rx="8" fill="#fff" opacity=".95"/><rect x="50" y="40" width="100" height="70" rx="8" fill="#0b2a5b" stroke="#fff" stroke-width="4"/><rect x="60" y="50" width="80" height="40" rx="4" fill="#60a5fa"/><path d="M68 80l16-14 14 10 22-20 12 8" stroke="#fff" stroke-width="4" fill="none"/><rect x="150" y="70" width="50" height="40" rx="6" fill="#fff"/><rect x="156" y="76" width="38" height="12" rx="2" fill="#15803d"/><g fill="#0b2a5b"><circle cx="162" cy="98" r="3"/><circle cx="172" cy="98" r="3"/><circle cx="182" cy="98" r="3"/><circle cx="192" cy="98" r="3"/></g><rect x="60" y="125" width="120" height="8" rx="4" fill="#0b2a5b" opacity=".2"/></svg>`;

export function LoginLoading() {
  return (
    <main className="grid min-h-dvh grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] items-stretch bg-background max-[720px]:grid-cols-1" role="status" aria-label="Loading login screen" aria-busy="true">
      <span className="sr-only">Loading login screen...</span>
      <div className="flex flex-col items-center justify-center bg-[linear-gradient(145deg,oklch(0.28_0.09_265),var(--primary))] p-8 text-center max-[720px]:hidden" aria-hidden="true">
        <Skeleton className="mb-3 h-44 w-60 bg-white/20" />
        <Skeleton className="mb-2 h-7 w-48 bg-white/20" />
        <Skeleton className="h-4 w-36 bg-white/20" />
      </div>
      <div className="flex items-center justify-center p-7 max-[720px]:p-4" aria-hidden="true">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
          <div className="mb-5 flex flex-col items-center gap-3">
            <Skeleton className="h-20 w-20" />
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-48" />
          </div>
          <Skeleton className="mb-2 h-4 w-40" />
          <Skeleton className="mb-4 h-9 w-full" />
          <Skeleton className="mx-auto mb-4 h-4 w-48" />
          <Skeleton className="mb-2 h-4 w-16" />
          <Skeleton className="mb-4 h-9 w-full" />
          <Skeleton className="mb-2 h-4 w-16" />
          <Skeleton className="mb-4 h-9 w-full" />
          <Skeleton className="mb-4 h-9 w-full" />
          <Skeleton className="mx-auto h-8 w-56" />
        </div>
      </div>
    </main>
  );
}

export default function Login() {
  const { S, toast, modal } = useApp();
  const gate = useGate();
  const [bc, setBc] = useState(""), [u, setU] = useState(""), [p, setP] = useState("");
  const co = S.co;

  const doLogin = () => {
    const x = S.users.find((y) => y.u === u.trim() && y.p === p);
    if (!x) return toast("Wrong username or password");
    gate(x);
  };
  const doBc = () => {
    const v = bc.trim(); setBc("");
    if (!v) return;
    const x = S.users.find((y) => y.bc === v);
    if (!x) return toast("Barcode not recognized");
    gate(x);
  };

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)] items-stretch bg-background max-[720px]:grid-cols-1">
      <div className={`flex flex-col items-center justify-center bg-[linear-gradient(145deg,oklch(0.28_0.09_265),var(--primary))] p-8 text-center text-white max-[720px]:hidden ${co.cover ? "p-0" : ""}`}>
        {co.cover ? <CoverImg /> : <div dangerouslySetInnerHTML={{ __html: ILL }} />}
        {!(co.cover && co.ct === false) && (<><h1 className="mb-1 mt-2.5 text-2xl font-bold">{co.name}</h1><div className="text-sm opacity-85">Retail Point of Sale</div></>)}
      </div>
      <div className="flex items-center justify-center p-7 max-[720px]:p-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-xl">
          <div className="text-center"><LogoImg h={80} className="mx-auto object-contain" /><h2 className="mb-1 mt-3 text-lg font-semibold">{co.name}</h2><small className="text-muted-foreground">Point of Sale – please log in</small></div>
          <label className="mb-1 mt-4 block text-xs font-medium text-muted-foreground">📷 Scan barcode to log in</label>
          <Input autoFocus className="w-full" placeholder="Click here, then scan your badge" autoComplete="off" value={bc}
            onChange={(e) => setBc(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doBc()} />
          <p className="mb-0 mt-2 text-center"><small className="text-muted-foreground">— or log in with username —</small></p>
          <label className="mb-1 mt-4 block text-xs font-medium text-muted-foreground">Username</label>
          <Input className="w-full" value={u} onChange={(e) => setU(e.target.value)} />
          <label className="mb-1 mt-4 block text-xs font-medium text-muted-foreground">Password</label>
          <div className="flex gap-1.5" onKeyDown={(e) => e.key === "Enter" && doLogin()}><div className="flex-1"><PwField value={p} onChange={setP} /></div></div>
          <p className="mt-4"><Button className="w-full" onClick={doLogin}>Log in</Button></p>
          <p className="m-0 text-center">
            <Button variant="link" size="sm" onClick={() => modal(<ForgotModal />)}>Forgot admin username or password?</Button>
          </p>
          <p className="mt-2 text-center"><Button variant="outline" size="sm" onClick={toggleFs}>⛶ Full screen</Button></p>
        </div>
      </div>
    </div>
  );
}
