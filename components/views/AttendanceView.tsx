"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, today } from "@/lib/utils";
import type { Employee } from "@/lib/types";

const blankEmployee = (): Employee => ({ id: 0, n: "", pos: "", rate: 0, std: 8, otm: 1.25, brk: 1 });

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
    return {days,reg,ot,gross};
  };
  const totals=employees.map((e)=>({e,p:payroll(e)}));
  const totalGross=totals.reduce((a,x)=>a+x.p.gross,0);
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
      <div className="card"><h2>🕒 Employee Time In / Time Out</h2><div style={{textAlign:"center"}}><div className="tot" style={{textAlign:"center",fontSize:40}}>{new Date().toLocaleTimeString()}</div><small>{new Date().toLocaleDateString("en-PH",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</small></div>
        {employees.length?<><label>Employee</label><select style={{width:"100%"}} value={selected} onChange={(e)=>setSelected(+e.target.value)}>{employees.map((e)=><option key={e.id} value={e.id}>{e.n}{e.pos?` – ${e.pos}`:""}</option>)}</select><p style={{textAlign:"center",margin:"8px 0"}}>{openRecord?<b style={{color:"var(--ok)"}}>● Timed IN since {timeText(openRecord.in)}</b>:<span style={{color:"var(--mu)"}}>○ Not timed in</span>}</p><div className="row"><button className="btn ok" style={{fontSize:18,padding:16}} disabled={!!openRecord} onClick={clockIn}>⏵ TIME IN</button><button className="btn r" style={{fontSize:18,padding:16}} disabled={!openRecord} onClick={clockOut}>⏹ TIME OUT</button></div></>:<p>No employees yet. {admin()?"Add one below.":"Ask the admin to add employees."}</p>}
      </div>
      <div className="card wrap"><h2>Today’s attendance</h2><table><thead><tr><th>Employee</th><th>Date</th><th>Time In</th><th>Time Out</th><th className="r">Hours</th>{admin()&&<th />}</tr></thead><tbody>{todayRows.map((a)=>{const e=employees.find((x)=>x.id===a.e);return <tr key={a.id}><td>{e?.n||"(deleted)"}</td><td>{day(a.in)}</td><td>{timeText(a.in)}</td><td>{a.out?timeText(a.out):<small>still in</small>}</td><td className="r">{a.out&&e?hours(a,e).toFixed(2):"—"}</td>{admin()&&<td><button className="btn r sm" onClick={async()=>{S.att=attendance.filter((x)=>x.id!==a.id);if(await save()){rerender()}}}>✕</button></td>}</tr>})}</tbody></table></div>
      {admin()&&<>
        <div className="card"><h2>👷 Employees {edit?"– editing":""}</h2><div className="row">
          <div style={{flex:2}}><label>Full name</label><input style={{width:"100%"}} value={form.n} onChange={(e)=>setForm({...form,n:e.target.value})}/></div><div><label>Position</label><input style={{width:"100%"}} value={form.pos} onChange={(e)=>setForm({...form,pos:e.target.value})}/></div><div><label>Daily rate ₱</label><input type="number" min="0" value={form.rate||""} onChange={(e)=>setForm({...form,rate:+e.target.value})}/></div><div><label>Hours / day</label><input type="number" step="0.5" value={form.std} onChange={(e)=>setForm({...form,std:+e.target.value||8})}/></div><div><label>OT rate ×</label><input type="number" step="0.01" value={form.otm} onChange={(e)=>setForm({...form,otm:+e.target.value||1.25})}/></div><div><label>Unpaid break (hrs)</label><input type="number" step="0.25" value={form.brk} onChange={(e)=>setForm({...form,brk:+e.target.value||0})}/></div>
        </div><p><button className="btn" onClick={saveEmployee}>{edit?"Save changes":"Add employee"}</button>{edit&&<button className="btn g" style={{marginLeft:6}} onClick={()=>{setEdit(null);setForm(blankEmployee())}}>Cancel</button>}</p><div className="wrap"><table><thead><tr><th>Name</th><th>Position</th><th className="r">Daily rate</th><th className="r">Hrs/day</th><th className="r">OT ×</th><th /></tr></thead><tbody>{employees.map((e)=><tr key={e.id}><td>{e.n}</td><td>{e.pos}</td><td className="r">{m2(e.rate)}</td><td className="r">{e.std}</td><td className="r">{e.otm}</td><td><button className="btn g sm" onClick={()=>{setEdit(e.id);setForm({...e})}}>Edit</button>{" "}<button className="btn r sm" onClick={async()=>{if(!confirm("Delete this employee and all time records?"))return;S.emp=employees.filter((x)=>x.id!==e.id);S.att=attendance.filter((x)=>x.e!==e.id);if(await save()){rerender()}}}>✕</button></td></tr>)}</tbody></table></div></div>
        <div className="card wrap"><h2>💰 Payroll</h2><div className="row np"><div><label>From</label><input type="date" value={from} onChange={(e)=>setFrom(e.target.value)} /></div><div><label>To</label><input type="date" value={to} onChange={(e)=>setTo(e.target.value)} /></div></div><p><button className="btn g sm" onClick={()=>setRange("week")}>This week</button>{" "}<button className="btn g sm" onClick={()=>setRange("half1")}>1st–15th</button>{" "}<button className="btn g sm" onClick={()=>setRange("half2")}>16th–end</button>{" "}<button className="btn g sm" onClick={()=>setRange("month")}>Whole month</button></p><div style={{textAlign:"center"}}><h2 style={{margin:"4px 0"}}>{S.co.name} – Payroll</h2><small>Period: {from} to {to}</small></div><table><thead><tr><th>Employee</th><th className="r">Days</th><th className="r">Reg. hrs</th><th className="r">OT hrs</th><th className="r">Gross</th><th className="r">Net pay</th></tr></thead><tbody>{totals.map(({e,p})=><tr key={e.id}><td>{e.n}</td><td className="r">{p.days}</td><td className="r">{p.reg.toFixed(2)}</td><td className="r">{p.ot.toFixed(2)}</td><td className="r">{m2(p.gross)}</td><td className="r"><b>{m2(p.gross)}</b></td></tr>)}</tbody></table><p><b>Total gross:</b> {m2(totalGross)}</p></div>
      </>}
    </>
  );
}
