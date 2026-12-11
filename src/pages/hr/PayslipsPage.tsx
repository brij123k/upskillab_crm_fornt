import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Eye, FileText, Files, IndianRupee, Loader2, RefreshCw, Search, Sparkles } from 'lucide-react';
import { getUser } from '@/auth';
import { CompensationAnnexureModal } from '@/components/letters/CompensationAnnexureModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { Card, Empty, MonthSelect, PageHeader, Spinner, StatusPill, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { PayslipDialog } from '@/components/hr/PayslipView';
import { errMsg, fmtDate, hrApi, inr, lastMonthKey, monthLabel, useHrAccess } from '@/lib/hrApi';

export function PayslipsPage() {
  const access = useHrAccess();
  const [tab, setTab] = useState('mine');
  const [view, setView] = useState<string | null>(null);
  const close = useCallback(() => setView(null), []);
  const me = getUser();
  const myId = me?._id || me?.id || me?.userId || null;
  const [annexureOpen, setAnnexureOpen] = useState(false);
  useEffect(() => {
    if (access.payroll.payslips) setTab('manage');
  }, [access.payroll.payslips]);

  return (
    <div className="space-y-6 p-1">
      <PageHeader
        icon={FileText}
        title="Payslips"
        subtitle="Monthly payslips on the Upskillab letterhead, issued after the salary is paid"
        actions={
          myId ? (
            <Button variant="outline" className="rounded-lg border-orange-200 text-orange-700 hover:bg-orange-50" onClick={() => setAnnexureOpen(true)}>
              <IndianRupee className="mr-2 h-4 w-4" /> My CTC Annexure
            </Button>
          ) : undefined
        }
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto gap-1 rounded-xl bg-slate-100 p-1 text-black">
          {access.payroll.payslips && (
            <TabsTrigger value="manage" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
              <Files className="mr-2 h-4 w-4" /> Generate &amp; all payslips
            </TabsTrigger>
          )}
          <TabsTrigger value="mine" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <FileText className="mr-2 h-4 w-4" /> My payslips
          </TabsTrigger>
        </TabsList>
        {access.payroll.payslips && (
          <TabsContent value="manage" className="pt-4">
            <ManagePayslips onView={setView} />
          </TabsContent>
        )}
        <TabsContent value="mine" className="pt-4">
          <MyPayslips onView={setView} />
        </TabsContent>
      </Tabs>
      <PayslipDialog entryId={view} onClose={close} />
      <CompensationAnnexureModal open={annexureOpen} onOpenChange={setAnnexureOpen} userId={myId} />
    </div>
  );
}

export default PayslipsPage;

function MyPayslips({ onView }: { onView: (id: string) => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    hrApi
      .get('/payroll/payslips/my')
      .then((r: any) => setRows(Array.isArray(r) ? r : []))
      .catch((e) => toast.error(errMsg(e, 'Could not load your payslips')))
      .finally(() => setLoading(false));
  }, []);
  if (loading) return <Spinner />;
  if (!rows.length) return <Empty text="No payslips yet. They appear here once HR generates them for a month." icon={FileText} />;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {rows.map((r) => (
        <button key={r._id} onClick={() => onView(r._id)} className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-orange-300 hover:shadow">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-slate-900">{monthLabel(r.month)}</p>
            <FileText className="h-5 w-5 text-orange-400 group-hover:text-orange-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700">{inr(r.netPay)}</p>
          <p className="text-xs text-slate-500">Net pay · gross {inr(r.grossEarnings)}</p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <StatusPill status={r.payment?.status === 'paid' ? 'paid' : 'approved'} label={r.payment?.status === 'paid' ? 'Paid' : 'Generated'} />
            <span className="text-slate-400">{r.payslip?.number}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function ManagePayslips({ onView }: { onView: (id: string) => void }) {
  const [month, setMonth] = useState(lastMonthKey());
  const [data, setData] = useState<{ run: any; entries: any[] }>({ run: null, entries: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get(`/payroll/payslips/month/${month}`);
      setData({ run: res?.run || null, entries: res?.entries || [] });
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load payslips'));
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? data.entries.filter((e) => `${e.employee?.name} ${e.employee?.code}`.toLowerCase().includes(s)) : data.entries;
  }, [data.entries, q]);
  const generated = data.entries.filter((e) => e.payslip).length;
  const paid = data.entries.filter((e) => e.payment?.status === 'paid').length;
  const ready = data.run && ['approved', 'closed'].includes(data.run.status) && paid > 0;

  const generate = async () => {
    if (!confirm(`${generated ? 'Regenerate' : 'Generate'} payslips for ${monthLabel(month)}? Only the ${paid} employee(s) whose salary is paid get a payslip.`)) return;
    setBusy(true);
    try {
      const res: any = await hrApi.post('/payroll/payslips/generate', { month });
      toast.success(`${res.generated} payslips generated${res.skippedUnpaid ? ` · ${res.skippedUnpaid} skipped (salary not paid yet)` : ''} – employees can see them under “My payslips”`);
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not generate payslips'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title={`Payslips for ${monthLabel(month)}`}
        subtitle={
          !data.run
            ? 'Payroll not calculated yet'
            : !['approved', 'closed'].includes(data.run.status)
              ? `Payroll is ${data.run.status.replace('_', ' ')} – approve it first`
              : !paid
                ? 'Payslips are generated after the salary is paid – mark salaries as paid in Salary Payments'
                : `${generated} generated · ${paid} of ${data.entries.length} salaries paid`
        }
        actions={
          <>
            <MonthSelect value={month} onChange={setMonth} />
            <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            </Button>
            <Button size="sm" onClick={generate} disabled={!ready || busy} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />} {generated ? 'Regenerate' : 'Generate payslips'}
            </Button>
          </>
        }
      >
        <KpiGrid cols={3}>
          <KpiCard icon={Files} tone="blue" label="Employees" value={data.entries.length} />
          <KpiCard icon={FileText} tone="green" label="Payslips generated" value={generated} />
          <KpiCard icon={FileText} tone="orange" label="Total net pay" value={inr(data.entries.reduce((s, e) => s + (e.netPay || 0), 0))} />
        </KpiGrid>
      </Card>

      <div className="relative w-full sm:w-64">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee…" className="h-9 rounded-xl pl-8" />
      </div>

      <TableWrap minWidth={820}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr><Th>Employee</Th><Th right>Paid days</Th><Th right>Gross</Th><Th right>Deductions</Th><Th right>Net pay</Th><Th>Payslip</Th><Th>Payment</Th><Th /></tr>
        </thead>
        <tbody>
          {loading && !data.entries.length ? (
            <tr><Td colSpan={8}><Spinner /></Td></tr>
          ) : rows.length === 0 ? (
            <tr><Td colSpan={8}><Empty text="No employees in this month's payroll" icon={FileText} /></Td></tr>
          ) : (
            rows.map((e) => (
              <tr key={e._id} className="border-b border-slate-100">
                <Td><p className="font-medium text-slate-900">{e.employee?.name}</p><p className="text-xs text-slate-500">{e.employee?.code}</p></Td>
                <Td right>{e.payableDays}</Td>
                <Td right>{inr(e.grossEarnings)}</Td>
                <Td right className="text-red-600">{inr(e.totalDeductions)}</Td>
                <Td right className="font-semibold text-emerald-700">{inr(e.netPay)}</Td>
                <Td>{e.payslip ? <><p className="text-xs font-medium text-slate-700">{e.payslip.number}</p><p className="text-[11px] text-slate-400">{fmtDate(e.payslip.generatedAt)}</p></> : <span className="text-xs text-slate-400">{e.payment?.status === 'paid' ? 'Not generated' : 'After salary is paid'}</span>}</Td>
                <Td><StatusPill status={e.payment?.status || 'pending'} /></Td>
                <Td right>{e.payslip && <Button size="sm" variant="ghost" className="h-8 rounded-lg text-orange-600" onClick={() => onView(e._id)}><Eye className="mr-1 h-4 w-4" /> View</Button>}</Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>
    </div>
  );
}
