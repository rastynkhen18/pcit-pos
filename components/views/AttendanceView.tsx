"use client";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { day, m2, pgStyle, today } from "@/lib/utils";
import type { Employee } from "@/lib/types";
import { Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 10;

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
    if (!(await save())) { toast("Unable to save payslip adjustments"); return false; }
    rerender();
    toast("Payslip adjustments saved", "success");
    return true;
  };
  const printPayslip = async () => {
    if (!(await savePayslip())) return;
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
          <tr><td colSpan={3}>Allowance / bonus</td><td className="text-right"><Input className="ml-auto h-7 w-24 text-right text-xs print:border-0" type="number" min="0" step="0.01" value={allowance} onChange={(e) => setAllowance(+e.target.value || 0)} onBlur={() => savePayslip()} /></td></tr>
          <tr><td colSpan={3}><b>GROSS PAY</b></td><td className="text-right"><b>{m2(gross)}</b></td></tr>
        </tbody>
      </table>
      <table className="mt-2 w-full border-collapse text-xs [&_th]:border-b [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border-b [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1.5">
        <thead><tr><th colSpan={3}>Deductions</th><th className="text-right">Amount</th></tr></thead>
        <tbody>{PAY_DEDUCTIONS.map(([k, label]) => (
          <tr key={k}><td colSpan={3}>{label}</td><td className="text-right"><Input aria-label={label} className="ml-auto h-7 w-24 text-right text-xs print:border-0" type="number" min="0" step="0.01" value={deductions[k] || 0} onChange={(e) => setDeductions((old) => ({ ...old, [k]: +e.target.value || 0 }))} onBlur={() => savePayslip()} /></td></tr>
        ))}<tr><td colSpan={3}><b>TOTAL DEDUCTIONS</b></td><td className="text-right"><b>{m2(deductionsTotal)}</b></td></tr></tbody>
      </table>
      <div className="my-2.5 flex justify-between border-y-2 border-neutral-900 py-1 text-base"><b>NET PAY</b><b>{m2(net)}</b></div>
      <b>Daily time record</b>
      <table className="w-full border-collapse text-xs [&_th]:border-b [&_th]:border-neutral-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border-b [&_td]:border-neutral-300 [&_td]:px-2 [&_td]:py-1.5"><thead><tr><th>Date</th><th>Time In</th><th>Time Out</th><th className="text-right">Hours</th></tr></thead><tbody>{records.map((a) => <tr key={a.id}><td>{day(a.in)}</td><td>{new Date(a.in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td><td>{a.out ? new Date(a.out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td><td className="text-right">{hours(a).toFixed(2)}</td></tr>)}</tbody></table>
      <div className="mt-8 flex justify-between gap-6"><span className="w-[44%] border-t border-neutral-900 pt-0.5 text-center">Prepared by</span><span className="w-[44%] border-t border-neutral-900 pt-0.5 text-center">Received by (Employee signature / date)</span></div>
      <p className="mt-3 flex justify-end gap-2 print:hidden"><Button variant="outline" onClick={closeM}>Close</Button><Button onClick={printPayslip}><Printer aria-hidden="true" />Print payslip</Button></p>
    </div>
  );
}

export default function AttendanceView() {
  const { S, save, rerender, toast, admin, modal, confirm } = useApp();
  const employees = S.emp || [], attendance = S.att || [];
  const [selected, setSelected] = useState(employees[0]?.id || 0);
  const [edit, setEdit] = useState<number | null>(null);
  const [form, setForm] = useState<Employee>(blankEmployee());
  const [attendancePage, setAttendancePage] = useState(1);
  const [employeePage, setEmployeePage] = useState(1);
  const [payrollPage, setPayrollPage] = useState(1);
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
  const attendancePageCount=Math.max(1,Math.ceil(todayRows.length/PAGE_SIZE));
  const currentAttendancePage=Math.min(attendancePage,attendancePageCount);
  const visibleAttendance=todayRows.slice((currentAttendancePage-1)*PAGE_SIZE,currentAttendancePage*PAGE_SIZE);
  const employeePageCount=Math.max(1,Math.ceil(employees.length/PAGE_SIZE));
  const currentEmployeePage=Math.min(employeePage,employeePageCount);
  const visibleEmployees=employees.slice((currentEmployeePage-1)*PAGE_SIZE,currentEmployeePage*PAGE_SIZE);
  const payrollPageCount=Math.max(1,Math.ceil(totals.length/PAGE_SIZE));
  const currentPayrollPage=Math.min(payrollPage,payrollPageCount);
  const visiblePayroll=totals.slice((currentPayrollPage-1)*PAGE_SIZE,currentPayrollPage*PAGE_SIZE);
  const setRange=(type:"week"|"half1"|"half2"|"month")=>{
    const d=new Date(),y=d.getFullYear(),m=d.getMonth();
    if(type==="week"){const w=(d.getDay()+6)%7;setFrom(day(new Date(y,m,d.getDate()-w)));setTo(day(new Date(y,m,d.getDate()-w+6)));}
    if(type==="half1"){setFrom(day(new Date(y,m,1)));setTo(day(new Date(y,m,15)));} 
    if(type==="half2"){setFrom(day(new Date(y,m,16)));setTo(day(new Date(y,m+1,0)));}
    if(type==="month"){setFrom(day(new Date(y,m,1)));setTo(day(new Date(y,m+1,0)));}
  };
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Employee time in / time out</CardTitle><CardDescription>Record employee attendance for today.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center"><div className="font-sans text-4xl font-bold tabular-nums text-primary">{new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", hour12: true })}</div><p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("en-PH", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p></div>
          {employees.length ? <>
            <div className="mx-auto max-w-md space-y-2"><label htmlFor="attendance-employee" className="text-sm font-medium">Employee</label><Select id="attendance-employee" value={selected} onChange={(e) => setSelected(+e.target.value)}>{employees.map((e) => <option key={e.id} value={e.id}>{e.n}{e.pos ? ` – ${e.pos}` : ""}</option>)}</Select></div>
            <p className="text-center">{openRecord ? <b className="text-[var(--ok)]">● Timed in since {timeText(openRecord.in)}</b> : <span className="text-muted-foreground">○ Not timed in</span>}</p>
            <div className="flex flex-wrap justify-center gap-2"><Button size="lg" disabled={!!openRecord} onClick={clockIn}>⏵ TIME IN</Button><Button size="lg" variant="destructive" disabled={!openRecord} onClick={clockOut}>⏹ TIME OUT</Button></div>
          </> : <p className="text-center text-muted-foreground">No employees yet. {admin() ? "Add one below." : "Ask the admin to add employees."}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Today’s attendance</CardTitle><CardDescription>{todayRows.length} attendance record(s) today or still open.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Date</TableHead><TableHead>Time in</TableHead><TableHead>Time out</TableHead><TableHead className="text-right">Hours</TableHead>{admin() && <TableHead />}</TableRow></TableHeader>
            <TableBody>{visibleAttendance.map((a) => { const e = employees.find((x) => x.id === a.e); return <TableRow key={a.id}><TableCell>{e?.n || "(deleted)"}</TableCell><TableCell>{day(a.in)}</TableCell><TableCell>{timeText(a.in)}</TableCell><TableCell>{a.out ? timeText(a.out) : <span className="text-muted-foreground">Still in</span>}</TableCell><TableCell className="text-right">{a.out && e ? hours(a, e).toFixed(2) : "—"}</TableCell>{admin() && <TableCell><Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete attendance for ${e?.n || "deleted employee"}`} onClick={async () => { if (!(await confirm("Delete this attendance record?"))) return; S.att = attendance.filter((x) => x.id !== a.id); if (await save()) { rerender(); toast("Attendance record deleted"); } }}><Trash2 aria-hidden="true" /></Button></TableCell>}</TableRow>; })}
              {!todayRows.length && <TableRow><TableCell colSpan={admin() ? 6 : 5} className="h-24 text-center text-muted-foreground">No attendance records today.</TableCell></TableRow>}
            </TableBody>
          </Table>
          <Pagination page={currentAttendancePage} pageSize={PAGE_SIZE} total={todayRows.length} onPageChange={setAttendancePage} />
        </CardContent>
      </Card>

      {admin() && <>
        <Card>
          <CardHeader><CardTitle>Employees {edit ? "– editing" : ""}</CardTitle><CardDescription>Set daily rates, working hours, and overtime rules.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-1.5"><label htmlFor="employee-name" className="text-sm font-medium">Full name</label><Input id="employee-name" value={form.n} onChange={(e) => setForm({ ...form, n: e.target.value })} /></div>
              <div className="space-y-1.5"><label htmlFor="employee-position" className="text-sm font-medium">Position</label><Input id="employee-position" value={form.pos} onChange={(e) => setForm({ ...form, pos: e.target.value })} /></div>
              <div className="space-y-1.5"><label htmlFor="employee-rate" className="text-sm font-medium">Daily rate (₱)</label><Input id="employee-rate" type="number" min="0" step="0.01" value={form.rate || ""} onChange={(e) => setForm({ ...form, rate: +e.target.value })} /></div>
              <div className="space-y-1.5"><label htmlFor="employee-hours" className="text-sm font-medium">Hours / day</label><Input id="employee-hours" type="number" step="0.5" value={form.std} onChange={(e) => setForm({ ...form, std: +e.target.value || 8 })} /></div>
              <div className="space-y-1.5"><label htmlFor="employee-ot" className="text-sm font-medium">OT rate ×</label><Input id="employee-ot" type="number" step="0.01" value={form.otm} onChange={(e) => setForm({ ...form, otm: +e.target.value || 1.25 })} /></div>
              <div className="space-y-1.5"><label htmlFor="employee-break" className="text-sm font-medium">Unpaid break (hrs)</label><Input id="employee-break" type="number" step="0.25" value={form.brk} onChange={(e) => setForm({ ...form, brk: +e.target.value || 0 })} /></div>
            </div>
            <div className="flex gap-2"><Button onClick={saveEmployee}><Plus aria-hidden="true" />{edit ? "Save changes" : "Add employee"}</Button>{edit && <Button variant="outline" onClick={() => { setEdit(null); setForm(blankEmployee()); }}>Cancel</Button>}</div>
            <Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Position</TableHead><TableHead className="text-right">Daily rate</TableHead><TableHead className="text-right">Hours/day</TableHead><TableHead className="text-right">OT ×</TableHead><TableHead className="w-24" /></TableRow></TableHeader>
              <TableBody>{visibleEmployees.map((e) => <TableRow key={e.id}><TableCell className="font-medium">{e.n}</TableCell><TableCell>{e.pos}</TableCell><TableCell className="text-right">{m2(e.rate)}</TableCell><TableCell className="text-right">{e.std}</TableCell><TableCell className="text-right">{e.otm}</TableCell><TableCell className="whitespace-nowrap"><Button variant="outline" size="icon-sm" aria-label={`Edit ${e.n}`} onClick={() => { setEdit(e.id); setForm({ ...e }); }}><Pencil aria-hidden="true" /></Button>{" "}<Button variant="ghost" size="icon-sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete ${e.n}`} onClick={async () => { if (!(await confirm("Delete this employee and all time records?"))) return; S.emp = employees.filter((x) => x.id !== e.id); S.att = attendance.filter((x) => x.e !== e.id); if (await save()) { rerender(); toast("Employee and time records deleted"); } }}><Trash2 aria-hidden="true" /></Button></TableCell></TableRow>)}
                {!employees.length && <TableRow><TableCell colSpan={6} className="h-24 text-center text-muted-foreground">No employees added.</TableCell></TableRow>}
              </TableBody>
            </Table>
            <Pagination page={currentEmployeePage} pageSize={PAGE_SIZE} total={employees.length} onPageChange={setEmployeePage} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>Payroll summary</CardTitle><CardDescription>{S.co.name} · {from} to {to}</CardDescription></div><Button className="print:hidden" onClick={() => { pgStyle("L"); window.print(); }}><Printer aria-hidden="true" />Print payroll summary</Button></div></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 print:hidden">
              <div className="space-y-1.5"><label htmlFor="payroll-from" className="text-sm font-medium">From</label><Input id="payroll-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div className="space-y-1.5"><label htmlFor="payroll-to" className="text-sm font-medium">To</label><Input id="payroll-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden"><Button variant="outline" size="sm" onClick={() => setRange("week")}>This week</Button><Button variant="outline" size="sm" onClick={() => setRange("half1")}>1st–15th</Button><Button variant="outline" size="sm" onClick={() => setRange("half2")}>16th–end</Button><Button variant="outline" size="sm" onClick={() => setRange("month")}>Whole month</Button></div>
            <div className="hidden print:block text-center"><h2 className="text-xl font-semibold">{S.co.name} – Payroll</h2><small>Period: {from} to {to}</small></div>
            <div className="print:hidden">
              <Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead className="text-right">Days</TableHead><TableHead className="text-right">Reg. hrs</TableHead><TableHead className="text-right">OT hrs</TableHead><TableHead className="text-right">Gross</TableHead><TableHead className="text-right">Deductions</TableHead><TableHead className="text-right">Net pay</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{visiblePayroll.map(({ e, p }) => <TableRow key={e.id}><TableCell>{e.n}</TableCell><TableCell className="text-right">{p.days}</TableCell><TableCell className="text-right">{p.reg.toFixed(2)}</TableCell><TableCell className="text-right">{p.ot.toFixed(2)}</TableCell><TableCell className="text-right">{m2(p.gross)}</TableCell><TableCell className="text-right">{m2(p.deductions)}</TableCell><TableCell className="text-right font-semibold">{m2(p.net)}</TableCell><TableCell><Button size="sm" onClick={() => modal(<PayslipModal employee={e} from={from} to={to} />)}>Payslip</Button></TableCell></TableRow>)}
                  {!totals.length && <TableRow><TableCell colSpan={8} className="h-24 text-center text-muted-foreground">No payroll records for this period.</TableCell></TableRow>}
                  <TableRow className="font-semibold"><TableCell colSpan={4}>TOTAL</TableCell><TableCell className="text-right">{m2(totalGross)}</TableCell><TableCell className="text-right">{m2(totalDeductions)}</TableCell><TableCell className="text-right">{m2(totalNet)}</TableCell><TableCell /></TableRow>
                </TableBody>
              </Table>
              <Pagination page={currentPayrollPage} pageSize={PAGE_SIZE} total={totals.length} onPageChange={setPayrollPage} />
              <p className="mt-3 text-sm text-muted-foreground">Press “Payslip” to enter allowance and deductions (SSS, PhilHealth, Pag-IBIG, tax, cash advance) and print.</p>
            </div>
            <div className="hidden print:block">
              <Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead className="text-right">Days</TableHead><TableHead className="text-right">Reg. hrs</TableHead><TableHead className="text-right">OT hrs</TableHead><TableHead className="text-right">Gross</TableHead><TableHead className="text-right">Deductions</TableHead><TableHead className="text-right">Net pay</TableHead></TableRow></TableHeader>
                <TableBody>{totals.map(({ e, p }) => <TableRow key={e.id}><TableCell>{e.n}</TableCell><TableCell className="text-right">{p.days}</TableCell><TableCell className="text-right">{p.reg.toFixed(2)}</TableCell><TableCell className="text-right">{p.ot.toFixed(2)}</TableCell><TableCell className="text-right">{m2(p.gross)}</TableCell><TableCell className="text-right">{m2(p.deductions)}</TableCell><TableCell className="text-right">{m2(p.net)}</TableCell></TableRow>)}<TableRow className="font-semibold"><TableCell colSpan={4}>TOTAL</TableCell><TableCell className="text-right">{m2(totalGross)}</TableCell><TableCell className="text-right">{m2(totalDeductions)}</TableCell><TableCell className="text-right">{m2(totalNet)}</TableCell></TableRow></TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </>}
    </div>
  );
}
