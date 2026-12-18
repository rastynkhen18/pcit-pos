"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, today } from "@/lib/utils";
import type { Employee } from "@/lib/types";

const blankEmployee = (): Employee => ({ id: 0, n: "", pos: "", rate: 0, std: 8, otm: 1.25, brk: 1 });
const PAY_DEDUCTIONS = [
  ["sss", "SSS"], ["ph", "PhilHealth"], ["pg", "Pag-IBIG"],
  ["tx", "Withholding tax"], ["ca", "Cash advance"], ["od", "Other deductions"],
] as const;

function PayslipModal({ employee, from, to }: { employee: Employee; from: string; to: string }) {
  const { S, save, closeM, rerender, toast } = useApp();
  const attendance = S.att || [];
  const key = `${employee.id}|${from}|${to}`;
  const existing = S.ded?.[key] || {};
  const [allowance, setAllowance] = useState(Number(existing.al || 0));
  const [deductions, setDeductions] = useState<Record<string, number>>(
    Object.fromEntries(PAY_DEDUCTIONS.map(([k]) => [k, Number(existing[k] || 0)])),
  );
  const hours = (a: (typeof attendance)[number]) => {
    if (!a.out) return 0;
    let value = (a.out - a.in) / 36e5;
    if (value > 5) value -= employee.brk ?? 1;
    return Math.max(0, value);
  };
  const records = attendance.filter((a) => a.e === employee.id && a.out && day(a.in) >= from && day(a.in) <= to).sort((a, b) => a.in - b.in);
  const byDay = new Map<string, number>();
  records.forEach((a) => {
    const k = day(a.in);
    byDay.set(k, (byDay.get(k) || 0) + hours(a));
  });
  let days = 0, reg = 0, ot = 0;
  byDay.forEach((value) => {
    if (value <= 0) return;
    days++;
    reg += Math.min(value, employee.std || 8);
    ot += Math.max(value - (employee.std || 8), 0);
  });
  const hourly = (employee.rate || 0) / (employee.std || 8);
  const regularPay = Math.round(reg * hourly * 100) / 100;
  const overtimePay = Math.round(ot * hourly * (employee.otm || 1.25) * 100) / 100;
  const gross = Math.round((regularPay + overtimePay + allowance) * 100) / 100;
  const deductionsTotal = Math.round(PAY_DEDUCTIONS.reduce((sum, [k]) => sum + (deductions[k] || 0), 0) * 100) / 100;
  const net = Math.round((gross - deductionsTotal) * 100) / 100;

  const savePayslip = async () => {
    S.ded = S.ded || {};
    S.ded[key] = { al: allowance, ...deductions };
    if (!(await save())) return toast("Unable to save payslip adjustments");
    rerender();
  };
  const printPayslip = async () => {
    await savePayslip();
    pgStyle("L");
    window.print();
  };

  return (
    <div className="box-border mx-auto w-full max-w-[8.5in] bg-white p-[18px] font-sans text-xs leading-[1.35] text-neutral-950 max-[600px]:p-2.5 print:min-h-[10in] print:w-[8.5in] print:max-w-none print:p-[0.2in] print:break-inside-avoid">
      <div className="flex items-start justify-between gap-4"><div>{S.co.name}</div><div className="text-right"><b className="text-base">{S.co.name}</b><br />{S.co.addr}<br />{S.co.contact}</div></div>
      <hr className="my-1 border-0 border-t border-neutral-800" />
      <h2 className="my-1 text-center text-base font-semibold tracking-[3px]">PAYSLIP</h2>
      <div className="flex items-start justify-between gap-4"><span>Employee: <b>{employee.n}</b>{employee.pos ? ` · ${employee.pos}` : ""}</span><span>Pay period: <b>{from} to {to}</b></span></div>
      <table className="mt-2 w-full border-collapse text-xs [&_th]:border-b [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border-b [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1.5">
        <thead><tr><th>Earnings</th><th className="text-right">Hours / Days</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
        <tbody>
          <tr><td>Regular pay</td><td className="text-right">{reg.toFixed(2)} hrs ({days} day{days === 1 ? "" : "s"})</td><td className="text-right">{m2(hourly)}/hr</td><td className="text-right">{m2(regularPay)}</td></tr>
          <tr><td>Overtime pay (×{employee.otm || 1.25})</td><td className="text-right">{ot.toFixed(2)} hrs</td><td className="text-right">{m2(hourly * (employee.otm || 1.25))}/hr</td><td className="text-right">{m2(overtimePay)}</td></tr>
          <tr><td colSpan={3}>Allowance / bonus</td><td className="text-right"><input className="w-24 rounded border border-input bg-background px-2 py-1 text-right text-xs print:border-0" type="number" min="0" step="0.01" value={allowance} onChange={(e) => setAllowance(+e.target.value || 0)} onBlur={savePayslip} /></td></tr>
          <tr><td colSpan={3}><b>GROSS PAY</b></td><td className="text-right"><b>{m2(gross)}</b></td></tr>
        </tbody>
      </table>
      <table className="mt-2 w-full border-collapse text-xs [&_th]:border-b [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border-b [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1.5">
        <thead><tr><th colSpan={3}>Deductions</th><th className="text-right">Amount</th></tr></thead>
        <tbody>{PAY_DEDUCTIONS.map(([k, label]) => (
          <tr key={k}><td colSpan={3}>{label}</td><td className="text-right"><input className="w-24 rounded border border-input bg-background px-2 py-1 text-right text-xs print:border-0" type="number" min="0" step="0.01" value={deductions[k] || 0} onChange={(e) => setDeductions((old) => ({ ...old, [k]: +e.target.value || 0 }))} onBlur={savePayslip} /></td></tr>
        ))}<tr><td colSpan={3}><b>TOTAL DEDUCTIONS</b></td><td className="text-right"><b>{m2(deductionsTotal)}</b></td></tr></tbody>
      </table>
      <div className="my-2.5 flex justify-between border-y-2 border-neutral-900 py-1 text-base"><b>NET PAY</b><b>{m2(net)}</b></div>
      <b>Daily time record</b>
      <table className="w-full border-collapse text-xs [&_th]:border-b [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border-b [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1.5"><thead><tr><th>Date</th><th>Time In</th><th>Time Out</th><th className="text-right">Hours</th></tr></thead><tbody>{records.map((a) => <tr key={a.id}><td>{day(a.in)}</td><td>{new Date(a.in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td><td>{a.out ? new Date(a.out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td><td className="text-right">{hours(a).toFixed(2)}</td></tr>)}</tbody></table>
      <div className="mt-8 flex justify-between gap-6"><span className="w-[44%] border-t border-neutral-900 pt-0.5 text-center">Prepared by</span><span className="w-[44%] border-t border-neutral-900 pt-0.5 text-center">Received by (Employee signature / date)</span></div>
      <p className="mt-3 text-center print:hidden"><button className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground hover:bg-accent" onClick={closeM}>Close</button>{" "}<button className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90" onClick={printPayslip}>🖨️ Print payslip</button></p>
    </div>
  );
}

export default function AttendanceView() {
  const { S, U, save, rerender, toast, admin, modal, closeM } = useApp();
  const employees = S.emp || [], attendance = S.att || [];
  const [selected, setSelected] = useState(employees[0]?.id || 0);
  const [edit, setEdit] = useState<number | null>(null);
  const [form, setForm] = useState<Employee>(blankEmployee());
  const [from, setFrom] = useState(() => {
    const d = new Date(), y=d.getFullYear(), m=d.getMonth();
    return day(d.getDate()<=15 ? new Date(y,m,1) : new Date(y,m,16));
  });
  const [to, setTo] = useState(() => {
    const d = new Date(), y=d.getFullYear(), m=d.getMonth();
    return day(d.getDate()<=15 ? new Date(y,m,15) : new Date(y,m+1,0));
  });
  const selectedEmployee = employees.find((x)=>x.id===selected);
  const openRecord = attendance.filter((x)=>x.e===selected&&!x.out).at(-1);
  const timeText = (n:number) => new Date(n).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  const hours = (a:(typeof attendance)[number], e:Employee) => {
    if (!a.out) return 0;
    let h=(a.out-a.in)/36e5;
    if (h>5) h-=e.brk||0;
    return Math.max(0,h);
  };
  const clockIn = async () => {
    if (!selectedEmployee) return toast("Select an employee");
    if (openRecord) return toast("Already timed in");
    attendance.push({id:S.aid||Date.now(),e:selected,in:Date.now(),out:null});
    S.att=attendance; S.aid=(S.aid||1)+1;
    if (!(await save())) return; rerender(); toast(`${selectedEmployee.n} – TIME IN`);
  };
  const clockOut = async () => {
    if (!openRecord) return toast("Not timed in");
    openRecord.out=Date.now(); S.att=attendance;
    if (!(await save())) return; rerender(); toast(`${selectedEmployee?.n||""} – TIME OUT`);
  };
  const saveEmployee = async () => {
    if (!form.n.trim()) return toast("Enter employee name");
    if (form.rate<0) return toast("Enter a valid daily rate");
    if (edit) Object.assign(employees.find((x)=>x.id===edit)!,form);
    else { const id=S.eidn||Date.now(); employees.push({...form,id,n:form.n.trim()}); S.eidn=id+1; if(!selected)setSelected(id); }
    S.emp=employees; if(!(await save()))return;
    setEdit(null); setForm(blankEmployee()); rerender(); toast("Employee saved");
  };
  const payroll = (employee:Employee) => {
    let reg=0,ot=0,days=0;
    const byDay=new Map<string,number>();
    attendance.filter((a)=>a.e===employee.id&&a.out&&day(a.in)>=from&&day(a.in)<=to).forEach((a)=>{
      const h=hours(a,employee), k=day(a.in); byDay.set(k,(byDay.get(k)||0)+h);
    });
    byDay.forEach((h)=>{if(h<=0)return;days++;reg+=Math.min(h,employee.std||8);ot+=Math.max(h-(employee.std||8),0)});
    const hourly=(employee.rate||0)/(employee.std||8), gross=Math.round((reg*hourly+ot*hourly*(employee.otm||1.25))*100)/100;
    const key=`${employee.id}|${from}|${to}`;
    const adjustment=S.ded?.[key]||{};
    const allowance=Number(adjustment.al||0);
    const deductions=Math.round(PAY_DEDUCTIONS.reduce((sum,[k])=>sum+Number(adjustment[k]||0),0)*100)/100;
    const grossPay=Math.round((gross+allowance)*100)/100;
    const net=Math.round((grossPay-deductions)*100)/100;
    return {days,reg,ot,gross:grossPay,deductions,net};
  };
  const totals=employees.map((e)=>({e,p:payroll(e)}));
  const totalGross=totals.reduce((a,x)=>a+x.p.gross,0);
  const totalDeductions=totals.reduce((a,x)=>a+x.p.deductions,0);
  const totalNet=totals.reduce((a,x)=>a+x.p.net,0);
  const todayRows=attendance.filter((a)=>day(a.in)===today()||!a.out).sort((a,b)=>b.in-a.in);
  const setRange=(type:"week"|"half1"|"half2"|"month")=>{
    const d=new Date(),y=d.getFullYear(),m=d.getMonth();
    if(type==="week"){const w=(d.getDay()+6)%7;setFrom(day(new Date(y,m,d.getDate()-w)));setTo(day(new Date(y,m,d.getDate()-w+6)));}
    if(type==="half1"){setFrom(day(new Date(y,m,1)));setTo(day(new Date(y,m,15)));} 
    if(type==="half2"){setFrom(day(new Date(y,m,16)));setTo(day(new Date(y,m+1,0)));}
    if(type==="month"){setFrom(day(new Date(y,m,1)));setTo(day(new Date(y,m+1,0)));}
  };
  return (
    <>
      <div className="card"><h2>🕒 Employee Time In / Time Out</h2><div className="text-center"><div className="font-mono text-[40px] font-bold tabular-nums text-primary">{new Date().toLocaleTimeString()}</div><small>{new Date().toLocaleDateString("en-PH",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</small></div>
        {employees.length?<><label>Employee</label><select style={{width:"100%"}} value={selected} onChange={(e)=>setSelected(+e.target.value)}>{employees.map((e)=><option key={e.id} value={e.id}>{e.n}{e.pos?` – ${e.pos}`:""}</option>)}</select><p style={{textAlign:"center",margin:"8px 0"}}>{openRecord?<b style={{color:"var(--ok)"}}>● Timed IN since {timeText(openRecord.in)}</b>:<span style={{color:"var(--mu)"}}>○ Not timed in</span>}</p><div className="row"><button className="btn ok" style={{fontSize:18,padding:16}} disabled={!!openRecord} onClick={clockIn}>⏵ TIME IN</button><button className="btn r" style={{fontSize:18,padding:16}} disabled={!openRecord} onClick={clockOut}>⏹ TIME OUT</button></div></>:<p>No employees yet. {admin()?"Add one below.":"Ask the admin to add employees."}</p>}
      </div>
      <div className="card wrap"><h2>Today’s attendance</h2><table><thead><tr><th>Employee</th><th>Date</th><th>Time In</th><th>Time Out</th><th className="r">Hours</th>{admin()&&<th />}</tr></thead><tbody>{todayRows.map((a)=>{const e=employees.find((x)=>x.id===a.e);return <tr key={a.id}><td>{e?.n||"(deleted)"}</td><td>{day(a.in)}</td><td>{timeText(a.in)}</td><td>{a.out?timeText(a.out):<small>still in</small>}</td><td className="r">{a.out&&e?hours(a,e).toFixed(2):"—"}</td>{admin()&&<td><button className="btn r sm" onClick={async()=>{S.att=attendance.filter((x)=>x.id!==a.id);if(await save()){rerender()}}}>✕</button></td>}</tr>})}</tbody></table></div>
      {admin()&&<>
        <div className="card"><h2>👷 Employees {edit?"– editing":""}</h2><div className="row">
          <div style={{flex:2}}><label>Full name</label><input style={{width:"100%"}} value={form.n} onChange={(e)=>setForm({...form,n:e.target.value})}/></div><div><label>Position</label><input style={{width:"100%"}} value={form.pos} onChange={(e)=>setForm({...form,pos:e.target.value})}/></div><div><label>Daily rate ₱</label><input type="number" min="0" value={form.rate||""} onChange={(e)=>setForm({...form,rate:+e.target.value})}/></div><div><label>Hours / day</label><input type="number" step="0.5" value={form.std} onChange={(e)=>setForm({...form,std:+e.target.value||8})}/></div><div><label>OT rate ×</label><input type="number" step="0.01" value={form.otm} onChange={(e)=>setForm({...form,otm:+e.target.value||1.25})}/></div><div><label>Unpaid break (hrs)</label><input type="number" step="0.25" value={form.brk} onChange={(e)=>setForm({...form,brk:+e.target.value||0})}/></div>
        </div><p><button className="btn" onClick={saveEmployee}>{edit?"Save changes":"Add employee"}</button>{edit&&<button className="btn g" style={{marginLeft:6}} onClick={()=>{setEdit(null);setForm(blankEmployee())}}>Cancel</button>}</p><div className="wrap"><table><thead><tr><th>Name</th><th>Position</th><th className="r">Daily rate</th><th className="r">Hrs/day</th><th className="r">OT ×</th><th /></tr></thead><tbody>{employees.map((e)=><tr key={e.id}><td>{e.n}</td><td>{e.pos}</td><td className="r">{m2(e.rate)}</td><td className="r">{e.std}</td><td className="r">{e.otm}</td><td><button className="btn g sm" onClick={()=>{setEdit(e.id);setForm({...e})}}>Edit</button>{" "}<button className="btn r sm" onClick={async()=>{if(!confirm("Delete this employee and all time records?"))return;S.emp=employees.filter((x)=>x.id!==e.id);S.att=attendance.filter((x)=>x.e!==e.id);if(await save()){rerender()}}}>✕</button></td></tr>)}</tbody></table></div></div>
        <div className="card wrap">
          <h2 className="np">💰 Payroll</h2>
          <div className="row np"><div><label>From</label><input type="date" style={{ width:"100%" }} value={from} onChange={(e)=>setFrom(e.target.value)} /></div><div><label>To</label><input type="date" style={{ width:"100%" }} value={to} onChange={(e)=>setTo(e.target.value)} /></div></div>
          <p className="np"><button className="btn g sm" onClick={()=>setRange("week")}>This week</button>{" "}<button className="btn g sm" onClick={()=>setRange("half1")}>1st–15th</button>{" "}<button className="btn g sm" onClick={()=>setRange("half2")}>16th–end</button>{" "}<button className="btn g sm" onClick={()=>setRange("month")}>Whole month</button></p>
          <div style={{textAlign:"center"}}><h2 style={{margin:"4px 0"}}>{S.co.name} – Payroll</h2><small>Period: {from} to {to}</small></div>
          <table style={{marginTop:8}}>
            <thead><tr><th>Employee</th><th className="r">Days</th><th className="r">Reg. hrs</th><th className="r">OT hrs</th><th className="r">Gross</th><th className="r">Deductions</th><th className="r">Net pay</th><th className="r np"></th></tr></thead>
            <tbody>{totals.map(({e,p})=><tr key={e.id}><td>{e.n}</td><td className="r">{p.days}</td><td className="r">{p.reg.toFixed(2)}</td><td className="r">{p.ot.toFixed(2)}</td><td className="r">{m2(p.gross)}</td><td className="r">{m2(p.deductions)}</td><td className="r"><b>{m2(p.net)}</b></td><td className="r np"><button className="btn sm" onClick={()=>modal(<PayslipModal employee={e} from={from} to={to} />)}>🧾 Payslip</button></td></tr>)}</tbody>
            <tfoot><tr><td colSpan={4}><b>TOTAL</b></td><td className="r"><b>{m2(totalGross)}</b></td><td className="r"><b>{m2(totalDeductions)}</b></td><td className="r"><b>{m2(totalNet)}</b></td><td className="np"></td></tr></tfoot>
          </table>
          <p className="np"><small>Press “Payslip” to enter allowance and deductions (SSS, PhilHealth, Pag-IBIG, tax, cash advance) and print.</small></p>
          <p className="np"><button className="btn g" onClick={()=>{pgStyle("L");window.print();}}>🖨️ Print payroll summary</button></p>
        </div>
      </>}
    </>
  );
}
