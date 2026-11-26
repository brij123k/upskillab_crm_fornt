import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { BadgeIndianRupee, BarChart3, Building2, Download, Landmark, Loader2, RefreshCw, Search, UserCheck, UserMinus, Users, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, MonthSelect, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { downloadCsv, errMsg, fmtDate, hrApi, inr, monthLabel, thisMonthKey, todayKey, useHrAccess } from '@/lib/hrApi';

export function HrReportsPage() {
  const access = useHrAccess();
  const canEmp = access.hr.reports;
  const canPay = access.payroll.reports;
  const [tab, setTab] = useState('employees');
  useEffect(() => {
    if (!canEmp && canPay) setTab('payroll');
  }, [canEmp, canPay]);

  if (access.loaded && !canEmp && !canPay) {
    return (
      <div className="p-1">
        <PageHeader icon={BarChart3} title="HR Reports" />
        <Empty text="You do not have access to HR reports." icon={BarChart3} />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-1">
      <PageHeader icon={BarChart3} title="HR Reports" subtitle="Employee and payroll reports" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto gap-1 rounded-xl bg-slate-100 p-1 text-black">
          {canEmp && <TabsTrigger value="employees" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><Users className="mr-2 h-4 w-4" /> Employee report</TabsTrigger>}
          {canPay && <TabsTrigger value="payroll" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><Wallet className="mr-2 h-4 w-4" /> Payroll report</TabsTrigger>}
        </TabsList>
        {canEmp && <TabsContent value="employees" className="pt-4"><EmployeeReport /></TabsContent>}
        {canPay && <TabsContent value="payroll" className="pt-4"><PayrollReport /></TabsContent>}
      </Tabs>
    </div>
  );
}

export default HrReportsPage;

/* ------------------------------------------------------------------ */
/* employee report                                                     */
/* ------------------------------------------------------------------ */

const tenure = (m?: number | null) => (m === null || m === undefined ? '—' : m < 12 ? `${m} mo` : `${Math.floor(m / 12)} yr ${m % 12} mo`);

function EmployeeReport() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('active');
  const [dept, setDept] = useState('all');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await hrApi.get('/hr/reports/employees', { status, departmentId: dept }));
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load the employee report'));
    } finally {
      setLoading(false);
    }
  }, [status, dept]);
  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = data?.rows || [];
    return s ? list.filter((r: any) => `${r.name} ${r.employeeId} ${r.email} ${r.department} ${r.role}`.toLowerCase().includes(s)) : list;
  }, [data, q]);
  const sm = data?.summary || {};

  const exportCsv = () =>
    downloadCsv(
      `employee_report_${todayKey()}.csv`,
      ['Emp ID', 'Name', 'Email', 'Phone', 'Role', 'Department', 'Reporting senior', 'Status', 'Date of joining', 'Tenure', 'State', 'Annual CTC', 'Monthly gross', 'Monthly net', 'Exit', 'Last working day', 'Documents', 'Expenses claimed', 'Expenses paid'],
      rows.map((r: any) => [
        r.employeeId, r.name, r.email, r.phone, r.role, r.department, r.reportingSenior, r.status, r.dateOfJoining, tenure(r.tenureMonths), r.state,
        r.annualCtc ?? '', r.grossMonthly ?? '', r.netMonthly ?? '', r.exitStatus || '', r.lastWorkingDay ? fmtDate(r.lastWorkingDay) : '', r.documents, r.expensesClaimed, r.expensesPaid,
      ]),
    );

  return (
    <div className="space-y-4">
      <KpiGrid cols={5}>
        <KpiCard icon={Users} tone="blue" label="Employees" value={sm.total || 0} />
        <KpiCard icon={UserCheck} tone="green" label="Active" value={sm.active || 0} />
        <KpiCard icon={UserMinus} tone="rose" label="Pending exits" value={sm.pendingExits || 0} />
        <KpiCard icon={BadgeIndianRupee} tone="orange" label="Monthly gross (active)" value={inr(sm.monthlyGross)} />
        <KpiCard icon={Landmark} tone="violet" label="Annual CTC (active)" value={inr(sm.annualCtc)} />
      </KpiGrid>

      {sm.byDepartment?.length > 0 && (
        <Card title={<span className="flex items-center gap-1.5"><Building2 className="h-4 w-4" /> Headcount by department</span>}>
          <div className="flex flex-wrap gap-2">
            {sm.byDepartment.map((d: any) => (
              <span key={d.name} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"><b className="text-slate-800">{d.count}</b> <span className="text-slate-600">{d.name}</span></span>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-36 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>{['active', 'probation', 'inactive', 'resigned', 'all'].map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={dept} onValueChange={setDept}>
          <SelectTrigger className="h-9 w-48 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {(data?.departments || []).map((d: any) => <SelectItem key={d._id} value={d._id}>{d.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative w-full sm:w-60">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-9 rounded-xl pl-8" />
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">{loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}</Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!rows.length} className="h-9 rounded-xl"><Download className="mr-1 h-4 w-4" /> Export</Button>
        </div>
      </div>

      <TableWrap minWidth={1300}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <Th>Employee</Th><Th>Role</Th><Th>Department</Th><Th>Reporting to</Th><Th>Status</Th><Th>Joined</Th><Th>Tenure</Th>
            <Th right>Annual CTC</Th><Th right>Monthly gross</Th><Th>Exit</Th><Th right>Docs</Th><Th right>Expenses paid</Th>
          </tr>
        </thead>
        <tbody>
          {loading && !data ? (
            <tr><Td colSpan={12}><Spinner /></Td></tr>
          ) : rows.length === 0 ? (
            <tr><Td colSpan={12}><Empty text="No employees" icon={Users} /></Td></tr>
          ) : (
            rows.map((r: any) => (
              <tr key={r._id} className="border-b border-slate-100">
                <Td><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">{r.employeeId} · {r.email}</p></Td>
                <Td>{r.role || '—'}</Td>
                <Td>{r.department || '—'}</Td>
                <Td>{r.reportingSenior || '—'}</Td>
                <Td><StatusPill status={r.status} /></Td>
                <Td>{r.dateOfJoining ? fmtDate(r.dateOfJoining) : '—'}</Td>
                <Td>{tenure(r.tenureMonths)}</Td>
                <Td right>{r.annualCtc ? inr(r.annualCtc) : <span className="text-xs text-amber-600">Not set</span>}</Td>
                <Td right>{r.grossMonthly ? inr(r.grossMonthly) : '—'}</Td>
                <Td>{r.exitStatus ? <><StatusPill status={r.exitStatus} /><p className="text-[11px] text-slate-500">{fmtDate(r.lastWorkingDay)}</p></> : '—'}</Td>
                <Td right>{r.documents}</Td>
                <Td right>{r.expensesPaid ? inr(r.expensesPaid) : '—'}</Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* payroll report                                                      */
/* ------------------------------------------------------------------ */

const fyStartKey = () => {
  const [y, m] = thisMonthKey().split('-').map(Number);
  return m >= 4 ? `${y}-04` : `${y - 1}-04`;
};

function PayrollReport() {
  const [from, setFrom] = useState(fyStartKey());
  const [to, setTo] = useState(thisMonthKey());
  const [onlyApproved, setOnlyApproved] = useState('all');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await hrApi.get('/payroll/reports/payroll', { from, to, status: onlyApproved === 'approved' ? 'approved' : undefined }));
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load the payroll report'));
    } finally {
      setLoading(false);
    }
  }, [from, to, onlyApproved]);
  useEffect(() => {
    load();
  }, [load]);

  const employees = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = data?.employees || [];
    return s ? list.filter((e: any) => `${e.name} ${e.code} ${e.department}`.toLowerCase().includes(s)) : list;
  }, [data, q]);
  const sm = data?.summary || {};

  const exportMonths = () =>
    downloadCsv(
      `payroll_months_${from}_${to}.csv`,
      ['Month', 'Status', 'Employees', 'Gross', 'Deductions', 'Net pay', 'Employer cost', 'PF (employee)', 'ESI (employee)', 'Professional tax', 'TDS', 'Employer PF', 'Employer ESI', 'Incentives & bonus', 'LOP days', 'Paid'],
      (data?.months || []).map((m: any) => [m.label, m.status, m.employees, m.gross, m.deductions, m.net, m.employerCost, m.pf, m.esi, m.pt, m.tds, m.employerPf, m.employerEsi, m.incentives, m.lopDays, m.paid]),
    );
  const exportEmployees = () =>
    downloadCsv(
      `payroll_employees_${from}_${to}.csv`,
      ['Emp ID', 'Name', 'Department', 'Annual CTC', 'Months', 'Gross', 'Deductions', 'Net pay', 'PF', 'ESI', 'PT', 'TDS', 'Employer PF', 'Incentives & bonus', 'LOP days', 'Paid'],
      employees.map((e: any) => [e.code, e.name, e.department, e.annualCtc, e.months, e.gross, e.deductions, e.net, e.pf, e.esi, e.pt, e.tds, e.employerPf, e.incentives, e.lopDays, e.paid]),
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <span className="text-xs font-medium text-slate-500">From</span>
        <MonthSelect value={from} onChange={setFrom} count={36} />
        <span className="text-xs font-medium text-slate-500">To</span>
        <MonthSelect value={to} onChange={setTo} count={36} />
        <Select value={onlyApproved} onValueChange={setOnlyApproved}>
          <SelectTrigger className="h-9 w-48 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All payroll months</SelectItem>
            <SelectItem value="approved">Approved / paid only</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="ml-auto h-9 rounded-xl">{loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}</Button>
      </div>

      {loading && !data ? (
        <Spinner />
      ) : (
        <>
          <KpiGrid cols={5}>
            <KpiCard icon={BadgeIndianRupee} tone="orange" label="Gross earnings" value={inr(sm.gross)} sub={`${sm.runs || 0} month(s)`} />
            <KpiCard icon={Wallet} tone="green" label="Net pay" value={inr(sm.net)} sub={`${inr(sm.paid)} paid`} />
            <KpiCard icon={Landmark} tone="violet" label="Cost to company" value={inr(sm.employerCost)} />
            <KpiCard icon={Users} tone="blue" label="PF + ESI (employee)" value={inr((sm.pf || 0) + (sm.esi || 0))} /* sub={`PT ${inr(sm.pt)}`} – Professional Tax hidden for now */ />
            <KpiCard icon={BarChart3} tone="rose" label="TDS" value={inr(sm.tds)} sub={`Incentives ${inr(sm.incentives)}`} />
          </KpiGrid>

          <Card title="Month-wise" actions={<Button variant="outline" size="sm" className="h-8 rounded-lg" onClick={exportMonths} disabled={!data?.months?.length}><Download className="mr-1 h-4 w-4" /> Export</Button>} bodyClassName="p-0">
            {!data?.months?.length ? (
              <Empty text="No payroll in this period" icon={Wallet} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr><Th>Month</Th><Th>Status</Th><Th right>Emp.</Th><Th right>Gross</Th><Th right>Deductions</Th><Th right>Net pay</Th><Th right>PF</Th><Th right>ESI</Th><Th right>PT</Th><Th right>TDS</Th><Th right>Employer PF/ESI</Th><Th right>Incentives</Th><Th right>LOP days</Th><Th right>Paid</Th></tr>
                  </thead>
                  <tbody>
                    {data.months.map((m: any) => (
                      <tr key={m.month} className="border-b border-slate-100">
                        <Td className="font-medium">{monthLabel(m.month)}</Td>
                        <Td><StatusPill status={m.status} /></Td>
                        <Td right>{m.employees}</Td>
                        <Td right>{inr(m.gross)}</Td>
                        <Td right>{inr(m.deductions)}</Td>
                        <Td right className="font-semibold text-emerald-700">{inr(m.net)}</Td>
                        <Td right>{inr(m.pf)}</Td>
                        <Td right>{inr(m.esi)}</Td>
                        <Td right>{inr(m.pt)}</Td>
                        <Td right>{inr(m.tds)}</Td>
                        <Td right>{inr(m.employerPf + m.employerEsi)}</Td>
                        <Td right>{inr(m.incentives)}</Td>
                        <Td right>{m.lopDays}</Td>
                        <Td right>{inr(m.paid)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            title="Employee-wise"
            actions={
              <>
                <div className="relative w-52">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-8 rounded-lg pl-8" />
                </div>
                <Button variant="outline" size="sm" className="h-8 rounded-lg" onClick={exportEmployees} disabled={!employees.length}><Download className="mr-1 h-4 w-4" /> Export</Button>
              </>
            }
            bodyClassName="p-0"
          >
            {!employees.length ? (
              <Empty text="No employees" icon={Users} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr><Th>Employee</Th><Th right>Annual CTC</Th><Th right>Months</Th><Th right>Gross</Th><Th right>Deductions</Th><Th right>Net pay</Th><Th right>PF</Th><Th right>TDS</Th><Th right>Incentives</Th><Th right>LOP</Th><Th right>Paid</Th></tr>
                  </thead>
                  <tbody>
                    {employees.map((e: any) => (
                      <tr key={e.employeeId} className="border-b border-slate-100">
                        <Td><p className="font-medium text-slate-900">{e.name}</p><p className="text-xs text-slate-500">{[e.code, e.department].filter(Boolean).join(' · ')}</p></Td>
                        <Td right>{inr(e.annualCtc)}</Td>
                        <Td right>{e.months}</Td>
                        <Td right>{inr(e.gross)}</Td>
                        <Td right>{inr(e.deductions)}</Td>
                        <Td right className="font-semibold text-emerald-700">{inr(e.net)}</Td>
                        <Td right>{inr(e.pf)}</Td>
                        <Td right>{inr(e.tds)}</Td>
                        <Td right>{inr(e.incentives)}</Td>
                        <Td right>{e.lopDays}</Td>
                        <Td right>{inr(e.paid)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
