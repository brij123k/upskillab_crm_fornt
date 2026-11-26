import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle, BadgeIndianRupee, Calculator, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, History, Loader2, PauseCircle,
  Plus, RefreshCw, RotateCcw, Search, Send, SlidersHorizontal, ThumbsDown, ThumbsUp, Users, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, EmployeePicker, MonthSelect, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { errMsg, fmtDateTime, hrApi, inr, lastMonthKey, monthLabel, useEmployeeOptions, useHrAccess } from '@/lib/hrApi';
import { cn } from '@/lib/utils';

const panelBase = () => (window.location.pathname.startsWith('/admin') ? '/admin' : '/bd');

export function PayrollRunPage() {
  const access = useHrAccess();
  const p = access.payroll;
  const [tab, setTab] = useState('calculation');
  const [month, setMonth] = useState(lastMonthKey());
  const [data, setData] = useState<{ run: any; entries: any[] }>({ run: null, entries: [] });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get(`/payroll/runs/${month}`);
      setData({ run: res?.run || null, entries: res?.entries || [] });
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load payroll'));
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  if (access.loaded && !(p.runPayroll || p.approvePayroll || p.read || p.managePayments)) {
    return (
      <div className="p-1">
        <PageHeader icon={Calculator} title="Payroll" />
        <Empty text="You do not have access to payroll. Ask an admin for the payroll permissions." icon={AlertTriangle} />
      </div>
    );
  }

  const run = data.run;
  return (
    <div className="space-y-6 p-1">
      <PageHeader
        icon={Calculator}
        title="Payroll"
        subtitle="Monthly payroll calculation → review → approval. Adjustments add incentives, bonus, arrears or recoveries."
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            {run && <StatusPill status={run.status} />}
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
          </>
        }
      />
      {run?.status === 'draft' && run.rejectionReason && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <ThumbsDown className="mt-0.5 h-4 w-4 shrink-0" /> <span><b>Sent back by the approver:</b> {run.rejectionReason}</span>
        </div>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap gap-1 rounded-xl bg-slate-100 p-1 text-black">
          <TabsTrigger value="calculation" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><Calculator className="mr-2 h-4 w-4" /> Monthly calculation</TabsTrigger>
          <TabsTrigger value="review" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><ClipboardCheck className="mr-2 h-4 w-4" /> Payroll review</TabsTrigger>
          <TabsTrigger value="approvals" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><ThumbsUp className="mr-2 h-4 w-4" /> Payroll approvals</TabsTrigger>
          <TabsTrigger value="adjustments" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white"><SlidersHorizontal className="mr-2 h-4 w-4" /> Payroll adjustments</TabsTrigger>
        </TabsList>
        <TabsContent value="calculation" className="pt-4">
          <CalculationTab month={month} data={data} loading={loading} canRun={p.runPayroll} onChanged={load} goReview={() => setTab('review')} />
        </TabsContent>
        <TabsContent value="review" className="pt-4">
          <ReviewTab month={month} data={data} loading={loading} canRun={p.runPayroll} onChanged={load} />
        </TabsContent>
        <TabsContent value="approvals" className="pt-4">
          <ApprovalsTab month={month} data={data} canApprove={p.approvePayroll} canRun={p.runPayroll} onChanged={load} />
        </TabsContent>
        <TabsContent value="adjustments" className="pt-4">
          <AdjustmentsTab month={month} run={run} canEdit={p.runPayroll || p.managePayments} onChanged={load} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default PayrollRunPage;

function Totals({ run }: { run: any }) {
  const t = run?.totals || {};
  return (
    <KpiGrid cols={5}>
      <KpiCard icon={Users} tone="blue" label="Employees" value={t.employees || 0} sub={t.onHold ? `${t.onHold} on hold` : undefined} />
      <KpiCard icon={BadgeIndianRupee} tone="orange" label="Gross earnings" value={inr(t.gross)} />
      <KpiCard icon={SlidersHorizontal} tone="rose" label="Deductions" value={inr(t.deductions)} />
      <KpiCard icon={Wallet} tone="green" label="Net pay" value={inr(t.net)} />
      <KpiCard icon={Calculator} tone="violet" label="Cost to company" value={inr(t.employerCost)} sub={`${t.lopDays || 0} LOP days`} />
    </KpiGrid>
  );
}

/* ------------------------------------------------------------------ */
/* calculation                                                         */
/* ------------------------------------------------------------------ */

function CalculationTab({ month, data, loading, canRun, onChanged, goReview }: { month: string; data: { run: any; entries: any[] }; loading: boolean; canRun: boolean; onChanged: () => void; goReview: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [runs, setRuns] = useState<any[]>([]);
  const run = data.run;
  const loadRuns = useCallback(() => hrApi.get('/payroll/runs').then((r: any) => setRuns(Array.isArray(r) ? r : [])).catch(() => setRuns([])), []);
  useEffect(() => {
    loadRuns();
    setResult(null);
  }, [loadRuns, month]);

  const calculate = async () => {
    if (run && !confirm(`Recalculate ${monthLabel(month)}? Amounts are refreshed from salary structures, attendance and adjustments. LOP typed by HR is kept.`)) return;
    setBusy(true);
    try {
      const res: any = await hrApi.post('/payroll/runs/calculate', { month });
      setResult(res);
      toast.success(`Payroll calculated for ${res.calculated} employees`);
      onChanged();
      loadRuns();
    } catch (e: any) {
      toast.error(errMsg(e, 'Calculation failed'));
    } finally {
      setBusy(false);
    }
  };

  const canCalc = canRun && (!run || run.status === 'draft');
  return (
    <div className="space-y-5">
      <Card
        title={`Payroll for ${monthLabel(month)}`}
        subtitle={run ? `Last calculated ${fmtDateTime(run.calculatedAt)}${run.calculatedBy?.name ? ` by ${run.calculatedBy.name}` : ''}` : 'Not calculated yet'}
        actions={
          canRun && (
            <Button onClick={calculate} disabled={!canCalc || busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600" title={!canCalc ? 'Approved payroll – reopen it to recalculate' : undefined}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Calculator className="mr-2 h-4 w-4" />}
              {run ? 'Recalculate' : 'Calculate payroll'}
            </Button>
          )
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>How it is calculated:</p>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">
            <li>Each employee&apos;s approved salary structure in force at the end of the month.</li>
            <li>Loss of pay (LOP) = absent days + ½ for half days from attendance, plus days before the salary start date or after an approved exit&apos;s last working day. HR can change LOP in <b>Payroll review</b>.</li>
            <li>Earnings are paid for (days in month − LOP); PF, ESI and TDS are recalculated on the actual pay. Employees without PF get the automatic TDS %.</li>
            <li>Active adjustments of the month (incentive, bonus, arrear, recovery …) are added.</li>
          </ul>
        </div>
      </Card>

      {loading ? <Spinner /> : run && <Totals run={run} />}

      {result?.skipped?.length > 0 && (
        <Card title={`${result.skipped.length} employee(s) not included`} subtitle="Set their CTC in Salary & CTC, then recalculate">
          <div className="flex flex-wrap gap-2">
            {result.skipped.map((s: any) => (
              <span key={s.employeeId} className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-800">
                {s.name} – {s.reason}
              </span>
            ))}
          </div>
          <Link to={`${panelBase()}/hr/salary`} className="mt-3 inline-block text-sm font-medium text-orange-600 hover:underline">Open Salary &amp; CTC →</Link>
        </Card>
      )}

      {run && (
        <div className="flex justify-end">
          <Button variant="outline" onClick={goReview} className="rounded-lg">Go to review <ChevronRight className="ml-1 h-4 w-4" /></Button>
        </div>
      )}

      <Card title="All payroll months" bodyClassName="p-0">
        {runs.length === 0 ? (
          <Empty text="No payroll has been calculated yet" icon={Calculator} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr><Th>Month</Th><Th>Status</Th><Th right>Employees</Th><Th right>Gross</Th><Th right>Net pay</Th><Th>Approved by</Th></tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r._id} className={cn('border-b border-slate-100', r.month === month && 'bg-orange-50/40')}>
                    <Td className="font-medium">{monthLabel(r.month)}</Td>
                    <Td><StatusPill status={r.status} /></Td>
                    <Td right>{r.totals?.employees || 0}</Td>
                    <Td right>{inr(r.totals?.gross)}</Td>
                    <Td right className="font-semibold text-emerald-700">{inr(r.totals?.net)}</Td>
                    <Td>{r.approvedBy?.name || '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* review                                                              */
/* ------------------------------------------------------------------ */

export function EntryBreakup({ entry }: { entry: any }) {
  const att = entry.attendance || {};
  return (
    <div className="grid gap-4 bg-slate-50/70 p-4 md:grid-cols-3">
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Earnings</p>
        {(entry.earnings || []).map((e: any) => (
          <div key={e.key} className="flex justify-between gap-2 py-0.5 text-xs">
            <span className="text-slate-600">{e.name}{e.reference !== undefined && e.reference !== e.amount && <span className="text-slate-400"> (of {inr(e.reference)})</span>}</span>
            <span className="tabular-nums">{inr((e.amount || 0) + (e.arrear || 0))}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 text-xs font-semibold"><span>Gross</span><span>{inr(entry.grossEarnings)}</span></div>
      </div>
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Deductions</p>
        {(entry.deductions || []).length === 0 && <p className="text-xs text-slate-400">None</p>}
        {(entry.deductions || []).map((d: any) => (
          <div key={d.key} className="flex justify-between gap-2 py-0.5 text-xs">
            <span className="text-slate-600">{d.name}{d.note && !d.adjustmentId ? <span className="text-slate-400"> · {d.note}</span> : null}</span>
            <span className="tabular-nums">{inr(d.amount)}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 text-xs font-semibold"><span>Net pay</span><span className="text-emerald-700">{inr(entry.netPay)}</span></div>
      </div>
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Attendance &amp; employer</p>
        <p className="text-xs text-slate-600">
          Present {(att.present || 0) + (att.late || 0) + (att.logged_in || 0)} · Absent {att.absent || 0} · Half day {att.half_day || 0} · Leave {att.leave || 0} · Week off {att.week_off || 0} · Holiday {att.holiday || 0}
        </p>
        <p className="mt-1 text-xs text-slate-600">LOP from attendance: {att.calculatedLop ?? 0}{entry.lopOverridden && <b className="text-orange-600"> · HR set {entry.lopDays}</b>}</p>
        {att.notes && <p className="mt-1 text-xs text-slate-500">{att.notes}</p>}
        {(entry.employerContributions || []).map((c: any) => (
          <div key={c.key} className="mt-1 flex justify-between gap-2 text-xs"><span className="text-slate-600">{c.name}</span><span className="tabular-nums">{inr(c.amount)}</span></div>
        ))}
        {entry.remarks && <p className="mt-2 rounded-md bg-white px-2 py-1 text-xs text-slate-600">Remarks: {entry.remarks}</p>}
      </div>
    </div>
  );
}

function ReviewTab({ month, data, loading, canRun, onChanged }: { month: string; data: { run: any; entries: any[] }; loading: boolean; canRun: boolean; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [lopEdit, setLopEdit] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const run = data.run;
  const editable = canRun && run?.status === 'draft';

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.entries.filter(
      (e) => (filter === 'all' || e.reviewStatus === filter) && (!s || `${e.employee?.name} ${e.employee?.code} ${e.employee?.department}`.toLowerCase().includes(s)),
    );
  }, [data.entries, q, filter]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { pending: 0, reviewed: 0, on_hold: 0 };
    for (const e of data.entries) c[e.reviewStatus] = (c[e.reviewStatus] || 0) + 1;
    return c;
  }, [data.entries]);

  const update = async (entry: any, body: any, key: string) => {
    setSaving(`${entry._id}-${key}`);
    try {
      await hrApi.patch(`/payroll/entries/${entry._id}`, body);
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not update'));
    } finally {
      setSaving(null);
    }
  };

  const saveLop = (entry: any) => {
    const v = lopEdit[entry._id];
    if (v === undefined) return;
    const n = Number(v);
    if (v === '' || Number.isNaN(n) || n < 0 || n > entry.daysInMonth) return toast.error(`LOP must be 0–${entry.daysInMonth}`);
    setLopEdit((x) => {
      const { [entry._id]: _, ...rest } = x;
      return rest;
    });
    if (n !== entry.lopDays) update(entry, { lopDays: n }, 'lop');
  };

  const action = async (kind: 'review-all' | 'submit') => {
    if (kind === 'submit' && !confirm(`Send ${monthLabel(month)} payroll (${inr(run?.totals?.net)} net) for approval?`)) return;
    setBusy(kind);
    try {
      if (kind === 'review-all') {
        const r: any = await hrApi.post(`/payroll/runs/${month}/review-all`);
        toast.success(`${r.updated} employees marked reviewed`);
      } else {
        await hrApi.post(`/payroll/runs/${month}/submit`, {});
        toast.success('Payroll sent for approval');
      }
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };

  if (loading && !run) return <Spinner />;
  if (!run) return <Empty text={`Payroll for ${monthLabel(month)} has not been calculated yet`} icon={Calculator} />;

  return (
    <div className="space-y-4">
      <Totals run={run} />
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {[
            ['all', `All ${data.entries.length}`],
            ['pending', `To review ${counts.pending || 0}`],
            ['reviewed', `Reviewed ${counts.reviewed || 0}`],
            ['on_hold', `On hold ${counts.on_hold || 0}`],
          ].map(([v, l]) => (
            <button key={v} onClick={() => setFilter(v)} className={cn('rounded-md px-3 py-1.5 text-xs font-semibold', filter === v ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600')}>{l}</button>
          ))}
        </div>
        <div className="relative w-full sm:w-56">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee…" className="h-9 rounded-xl pl-8" />
        </div>
        {editable && (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" className="h-9 rounded-xl" disabled={!!busy || !counts.pending} onClick={() => action('review-all')}>
              {busy === 'review-all' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />} Mark all reviewed
            </Button>
            <Button size="sm" className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600" disabled={!!busy || !!counts.pending} onClick={() => action('submit')} title={counts.pending ? 'Review every employee first' : undefined}>
              {busy === 'submit' ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1 h-4 w-4" />} Submit for approval
            </Button>
          </div>
        )}
        {!editable && <span className="ml-auto text-xs text-slate-500">{run.status === 'draft' ? 'View only' : `Payroll is ${run.status.replace('_', ' ')} – changes are locked`}</span>}
      </div>

      <TableWrap minWidth={1080}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            <Th className="w-8" />
            <Th>Employee</Th>
            <Th right>Days</Th>
            <Th right>LOP</Th>
            <Th right>Paid days</Th>
            <Th right>Gross</Th>
            <Th right>Deductions</Th>
            <Th right>Net pay</Th>
            <Th>Review</Th>
            <Th>Remarks</Th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><Td colSpan={10}><Empty text="No employees" icon={Users} /></Td></tr>
          ) : (
            rows.map((e) => (
              <Fragment key={e._id}>
                <tr className={cn('border-b border-slate-100', e.reviewStatus === 'on_hold' && 'bg-orange-50/40')}>
                  <Td>
                    <button onClick={() => setOpen(open === e._id ? null : e._id)} className="text-slate-400 hover:text-slate-700">
                      {open === e._id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </Td>
                  <Td>
                    <p className="font-medium text-slate-900">{e.employee?.name}</p>
                    <p className="text-xs text-slate-500">{[e.employee?.code, e.employee?.department].filter(Boolean).join(' · ')}</p>
                  </Td>
                  <Td right>{e.daysInMonth}</Td>
                  <Td right>
                    {editable ? (
                      <div className="flex items-center justify-end gap-1">
                        <Input
                          type="number"
                          min={0}
                          max={e.daysInMonth}
                          step={0.5}
                          className={cn('h-8 w-20 text-right', e.lopOverridden && 'border-orange-300 bg-orange-50')}
                          value={lopEdit[e._id] ?? String(e.lopDays)}
                          onChange={(ev) => setLopEdit((x) => ({ ...x, [e._id]: ev.target.value }))}
                          onBlur={() => saveLop(e)}
                          onKeyDown={(ev) => ev.key === 'Enter' && saveLop(e)}
                        />
                        {e.lopOverridden && (
                          <button title="Use attendance LOP" className="text-slate-400 hover:text-orange-600" onClick={() => update(e, { resetLop: true }, 'lop')}>
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {saving === `${e._id}-lop` && <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />}
                      </div>
                    ) : (
                      <span className={cn(e.lopDays > 0 && 'font-semibold text-red-600')}>{e.lopDays}</span>
                    )}
                  </Td>
                  <Td right>{e.payableDays}</Td>
                  <Td right>{inr(e.grossEarnings)}</Td>
                  <Td right className="text-red-600">{inr(e.totalDeductions)}</Td>
                  <Td right className="font-semibold text-emerald-700">{inr(e.netPay)}</Td>
                  <Td>
                    {editable ? (
                      <Select value={e.reviewStatus} onValueChange={(v) => update(e, { reviewStatus: v }, 'status')}>
                        <SelectTrigger className="h-8 w-32 rounded-lg text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">To review</SelectItem>
                          <SelectItem value="reviewed">Reviewed</SelectItem>
                          <SelectItem value="on_hold">On hold</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <StatusPill status={e.reviewStatus} />
                    )}
                  </Td>
                  <Td className="max-w-[200px]">
                    {editable ? (
                      <Input
                        defaultValue={e.remarks || ''}
                        placeholder="Add a note"
                        className="h-8 text-xs"
                        onBlur={(ev) => ev.target.value !== (e.remarks || '') && update(e, { remarks: ev.target.value }, 'remarks')}
                      />
                    ) : (
                      <span className="truncate text-xs text-slate-500">{e.remarks || '—'}</span>
                    )}
                  </Td>
                </tr>
                {open === e._id && (
                  <tr className="border-b border-slate-100">
                    <td colSpan={10}><EntryBreakup entry={e} /></td>
                  </tr>
                )}
              </Fragment>
            ))
          )}
        </tbody>
      </TableWrap>
      <p className="flex items-center gap-1.5 text-xs text-slate-500"><PauseCircle className="h-3.5 w-3.5" /> Employees “On hold” stay in the payroll but their salary payment is held in Salary Payments.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* approvals                                                           */
/* ------------------------------------------------------------------ */

const HISTORY_LABEL: Record<string, string> = {
  CALCULATED: 'Calculated',
  RECALCULATED_EMPLOYEES: 'Recalculated employees',
  MARKED_REVIEWED: 'Marked reviewed',
  SUBMITTED: 'Sent for approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REOPENED: 'Reopened',
  ADJUSTMENT_ADDED: 'Adjustment added',
  ADJUSTMENT_CANCELLED: 'Adjustment removed',
  PAYMENTS_APPROVED: 'Salary payments approved',
  PAYMENTS_PAID: 'Salaries paid',
  PAYSLIPS_GENERATED: 'Payslips generated',
};

function ApprovalsTab({ month, data, canApprove, canRun, onChanged }: { month: string; data: { run: any; entries: any[] }; canApprove: boolean; canRun: boolean; onChanged: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const run = data.run;

  const byDept = useMemo(() => {
    const m = new Map<string, { employees: number; gross: number; net: number }>();
    for (const e of data.entries) {
      const k = e.employee?.department || 'No department';
      const r = m.get(k) || { employees: 0, gross: 0, net: 0 };
      r.employees += 1;
      r.gross += e.grossEarnings;
      r.net += e.netPay;
      m.set(k, r);
    }
    return [...m.entries()].sort((a, b) => b[1].net - a[1].net);
  }, [data.entries]);

  const act = async (kind: 'approve' | 'reject' | 'reopen') => {
    if (kind === 'reject' && !note.trim()) return toast.error('Add a reason for sending it back');
    const msg = kind === 'approve' ? `Approve ${monthLabel(month)} payroll?` : kind === 'reopen' ? 'Reopen this approved payroll? It goes back to draft and payslips must be generated again.' : 'Send the payroll back to draft?';
    if (!confirm(msg)) return;
    setBusy(kind);
    try {
      await hrApi.post(`/payroll/runs/${month}/${kind}`, { note: note.trim() || undefined });
      toast.success(kind === 'approve' ? 'Payroll approved – salaries can now be paid' : kind === 'reopen' ? 'Payroll reopened' : 'Payroll sent back');
      setNote('');
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };

  if (!run) return <Empty text={`Payroll for ${monthLabel(month)} has not been calculated yet`} icon={Calculator} />;
  const pending = run.status === 'pending_approval';

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <Totals run={run} />
        <Card title="Department summary" bodyClassName="p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><Th>Department</Th><Th right>Employees</Th><Th right>Gross</Th><Th right>Net pay</Th></tr></thead>
            <tbody>
              {byDept.map(([d, r]) => (
                <tr key={d} className="border-b border-slate-100"><Td>{d}</Td><Td right>{r.employees}</Td><Td right>{inr(r.gross)}</Td><Td right className="font-semibold">{inr(r.net)}</Td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
      <div className="space-y-5">
        <Card title="Approval" subtitle={<span className="inline-flex items-center gap-2">Status <StatusPill status={run.status} /></span>}>
          <div className="space-y-3 text-sm">
            {run.submittedBy?.name && <p className="text-slate-600">Sent by <b>{run.submittedBy.name}</b> · {fmtDateTime(run.submittedAt)}</p>}
            {run.approvedBy?.name && <p className="text-slate-600">Approved by <b>{run.approvedBy.name}</b> · {fmtDateTime(run.approvedAt)}</p>}
            {run.status === 'draft' && <p className="text-slate-500">Waiting for HR to review and submit the payroll.</p>}
            {canApprove && (pending || run.status === 'approved') && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs">Note {pending && '(required to send back)'}</Label>
                  <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                {pending ? (
                  <div className="flex gap-2">
                    <Button variant="outline" disabled={!!busy} onClick={() => act('reject')} className="flex-1 rounded-lg border-red-200 text-red-600 hover:bg-red-50">
                      {busy === 'reject' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ThumbsDown className="mr-2 h-4 w-4" />} Send back
                    </Button>
                    <Button disabled={!!busy} onClick={() => act('approve')} className="flex-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                      {busy === 'approve' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ThumbsUp className="mr-2 h-4 w-4" />} Approve
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" disabled={!!busy} onClick={() => act('reopen')} className="w-full rounded-lg">
                    {busy === 'reopen' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />} Reopen payroll
                  </Button>
                )}
              </>
            )}
            {!canApprove && pending && <p className="text-xs text-slate-500">Waiting for an approver{canRun ? ' (you cannot approve a payroll you submitted)' : ''}.</p>}
          </div>
        </Card>
        <Card title={<span className="flex items-center gap-1.5"><History className="h-4 w-4" /> History</span>}>
          <ol className="space-y-2.5">
            {[...(run.history || [])].reverse().map((h: any, i: number) => (
              <li key={i} className="border-l-2 border-orange-200 pl-3 text-xs">
                <p className="font-semibold text-slate-700">{HISTORY_LABEL[h.action] || h.action}</p>
                <p className="text-slate-500">{fmtDateTime(h.at)}{h.byName ? ` · ${h.byName}` : ''}</p>
                {h.note && <p className="text-slate-600">{h.note}</p>}
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* adjustments                                                         */
/* ------------------------------------------------------------------ */

export function AdjustmentDialog({ open, month, onClose, onDone, defaultType = 'incentive', defaultEmployee = '', endpoint = '/payroll/adjustments', title = 'Add payroll adjustment' }: { open: boolean; month: string; onClose: () => void; onDone: () => void; defaultType?: string; defaultEmployee?: string; endpoint?: string; title?: string }) {
  const employees = useEmployeeOptions(open);
  const [types, setTypes] = useState<{ value: string; label: string; kind: string }[]>([]);
  const [form, setForm] = useState({ employeeId: '', type: defaultType, name: '', amount: '', remarks: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm({ employeeId: defaultEmployee, type: defaultType, name: '', amount: '', remarks: '' });
    hrApi.get('/payroll/adjustments/types').then((t: any) => setTypes(Array.isArray(t) ? t : [])).catch(() => setTypes([]));
  }, [open, defaultType, defaultEmployee]);
  const kind = types.find((t) => t.value === form.type)?.kind;

  const save = async () => {
    if (!form.employeeId) return toast.error('Choose an employee');
    if (!(Number(form.amount) > 0)) return toast.error('Enter the amount');
    setBusy(true);
    try {
      const res: any = await hrApi.post(endpoint, {
        month,
        employeeId: form.employeeId,
        type: form.type,
        amount: Number(form.amount),
        ...(form.name.trim() ? { name: form.name.trim() } : {}),
        ...(form.remarks.trim() ? { remarks: form.remarks.trim() } : {}),
      });
      toast.success(res?.recalculated ? 'Adjustment added and salary recalculated' : 'Adjustment saved – it will be included when the payroll is calculated');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not save'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>For {monthLabel(month)}. {kind === 'deduction' ? 'Deducted from' : 'Added to'} the salary.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee *</Label>
            <EmployeePicker employees={employees} value={form.employeeId} onChange={(v) => setForm({ ...form, employeeId: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type *</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {types.map((t) => <SelectItem key={t.value} value={t.value}>{t.label} {t.kind === 'deduction' ? '(−)' : '(+)'}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (₹) *</Label>
              <Input type="number" min={1} className="h-10" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Label on payslip</Label>
            <Input className="h-10" maxLength={80} value={form.name} placeholder={types.find((t) => t.value === form.type)?.label} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Remarks</Label>
            <Textarea rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AdjustmentsTab({ month, run, canEdit, onChanged }: { month: string; run: any; canEdit: boolean; onChanged: () => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [types, setTypes] = useState<Record<string, { label: string; kind: string }>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, t]: any[] = await Promise.all([hrApi.get('/payroll/adjustments', { month }), hrApi.get('/payroll/adjustments/types')]);
      setRows(Array.isArray(res) ? res : []);
      setTypes(Object.fromEntries((t || []).map((x: any) => [x.value, x])));
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load adjustments'));
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  const cancel = async (id: string) => {
    if (!confirm('Remove this adjustment? The salary is recalculated.')) return;
    try {
      await hrApi.post(`/payroll/adjustments/${id}/cancel`);
      toast.success('Adjustment removed');
      load();
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not remove'));
    }
  };

  const earn = rows.filter((r) => r.kind === 'earning').reduce((s, r) => s + r.amount, 0);
  const ded = rows.filter((r) => r.kind === 'deduction').reduce((s, r) => s + r.amount, 0);
  const locked = run?.status === 'pending_approval';

  return (
    <div className="space-y-4">
      <KpiGrid cols={3}>
        <KpiCard icon={SlidersHorizontal} tone="blue" label="Adjustments" value={rows.length} sub={monthLabel(month)} />
        <KpiCard icon={Plus} tone="green" label="Added to salaries" value={inr(earn)} sub="incentive, bonus, arrear…" />
        <KpiCard icon={AlertTriangle} tone="rose" label="Recovered" value={inr(ded)} sub="recovery, advance…" />
      </KpiGrid>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <p className="text-xs text-slate-500">
          {locked ? 'Payroll is waiting for approval – adjustments are locked until it is approved or sent back.' : run?.status === 'approved' ? 'Payroll is approved – a new adjustment recalculates the salary and sends it back for payment approval.' : 'Adjustments are included every time the payroll is calculated.'}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </Button>
          {canEdit && (
            <Button size="sm" onClick={() => setOpen(true)} disabled={locked} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              <Plus className="mr-1 h-4 w-4" /> Add adjustment
            </Button>
          )}
        </div>
      </div>
      <TableWrap minWidth={820}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr><Th>Employee</Th><Th>Type</Th><Th>Label</Th><Th right>Amount</Th><Th>Added by</Th><Th>Remarks</Th><Th /></tr>
        </thead>
        <tbody>
          {loading && !rows.length ? (
            <tr><Td colSpan={7}><Spinner /></Td></tr>
          ) : rows.length === 0 ? (
            <tr><Td colSpan={7}><Empty text="No adjustments for this month" icon={SlidersHorizontal} /></Td></tr>
          ) : (
            rows.map((r) => (
              <tr key={r._id} className="border-b border-slate-100">
                <Td><p className="font-medium text-slate-900">{r.employeeId?.name}</p><p className="text-xs text-slate-500">{r.employeeId?.employeeId}</p></Td>
                <Td><span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', r.kind === 'deduction' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200')}>{types[r.type]?.label || r.type}</span></Td>
                <Td>{r.name}</Td>
                <Td right className={cn('font-semibold', r.kind === 'deduction' ? 'text-red-600' : 'text-emerald-700')}>{r.kind === 'deduction' ? '−' : '+'}{inr(r.amount)}</Td>
                <Td><p>{r.createdBy?.name || '—'}</p><p className="text-xs text-slate-400">{r.source === 'salary_payments' ? 'Salary Payments' : fmtDateTime(r.createdAt)}</p></Td>
                <Td className="max-w-[200px] truncate text-xs text-slate-500">{r.remarks || '—'}</Td>
                <Td right>{canEdit && !locked && <Button size="sm" variant="ghost" className="h-8 rounded-lg text-red-600" onClick={() => cancel(r._id)}>Remove</Button>}</Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>
      <AdjustmentDialog open={open} month={month} onClose={() => setOpen(false)} onDone={() => { setOpen(false); load(); onChanged(); }} />
    </div>
  );
}
