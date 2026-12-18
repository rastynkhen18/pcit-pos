"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { toggleFs } from "@/lib/fullscreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CoverImg, LogoImg, PwField } from "./Bits";
import { ForgotModal, useGate } from "./AuthModals";

const ILL = `<svg viewBox="0 0 240 180" width="260"><rect x="30" y="100" width="180" height="60" rx="8" fill="#fff" opacity=".95"/><rect x="50" y="40" width="100" height="70" rx="8" fill="#0b2a5b" stroke="#fff" stroke-width="4"/><rect x="60" y="50" width="80" height="40" rx="4" fill="#60a5fa"/><path d="M68 80l16-14 14 10 22-20 12 8" stroke="#fff" stroke-width="4" fill="none"/><rect x="150" y="70" width="50" height="40" rx="6" fill="#fff"/><rect x="156" y="76" width="38" height="12" rx="2" fill="#15803d"/><g fill="#0b2a5b"><circle cx="162" cy="98" r="3"/><circle cx="172" cy="98" r="3"/><circle cx="182" cy="98" r="3"/><circle cx="192" cy="98" r="3"/></g><rect x="60" y="125" width="120" height="8" rx="4" fill="#0b2a5b" opacity=".2"/></svg>`;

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
    <div className="hero">
      <div className="l" style={co.cover ? { padding: 0 } : undefined}>
        {co.cover ? <CoverImg /> : <div dangerouslySetInnerHTML={{ __html: ILL }} />}
        {!(co.cover && co.ct === false) && (<><h1 style={{ margin: "10px 0 4px" }}>{co.name}</h1><div>Retail Point of Sale</div></>)}
      </div>
      <div className="rr">
        <div className="card lg" style={{ width: "100%" }}>
          <div style={{ textAlign: "center" }}><LogoImg h={80} /><h2>{co.name}</h2><small>Point of Sale – please log in</small></div>
          <label>📷 Scan barcode to log in</label>
          <Input autoFocus style={{ width: "100%" }} placeholder="Click here, then scan your badge" autoComplete="off" value={bc}
            onChange={(e) => setBc(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doBc()} />
          <p style={{ textAlign: "center", margin: "8px 0 0" }}><small>— or log in with username —</small></p>
          <label>Username</label>
          <Input style={{ width: "100%" }} value={u} onChange={(e) => setU(e.target.value)} />
          <label>Password</label>
          <div style={{ display: "flex", gap: 6 }} onKeyDown={(e) => e.key === "Enter" && doLogin()}><div style={{ flex: 1 }}><PwField value={p} onChange={setP} /></div></div>
          <p><Button style={{ width: "100%" }} onClick={doLogin}>Log in</Button></p>
          <p style={{ textAlign: "center", margin: 0 }}>
            <Button variant="link" size="sm" onClick={() => modal(<ForgotModal />)}>Forgot admin username or password?</Button>
          </p>
          <p style={{ textAlign: "center" }}><Button variant="outline" size="sm" onClick={toggleFs}>⛶ Full screen</Button></p>
        </div>
      </div>
    </div>
  );
}
