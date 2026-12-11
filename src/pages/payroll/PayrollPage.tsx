import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle, BadgeIndianRupee, CheckCircle2, Eye, History, IdCard, Layers, Loader2, Percent, Plus, RefreshCw, Save, Search, Settings2, Trash2, TrendingUp, Users, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken, postDataHandlerWithToken } from '@/config/services';
import { hrApi } from '@/lib/hrApi';
import { SalaryTemplatesTab } from '@/components/hr/SalaryTemplatesTab';
import { SalaryRevisionTab } from '@/components/hr/SalaryRevisionTab';
import { hasPermission } from '@/utils/permissions';
import { KpiCard, KpiGrid } from '@/components/reports/ReportUI';
import { ComponentSplitEditor, CtcBreakdownTable, inr, splitTotal, useCtcPreview, type SalaryComponent } from '@/components/payroll/CtcBreakdown';

/* ------------------------------------------------------------------ */
/* access                                                              */
/* ------------------------------------------------------------------ */

function usePayrollAccess() {
  return useMemo(() => {
    let user: any = null;
    let perms: any[] = [];
    try {
      user = JSON.parse(localStorage.getItem('user') || 'null');
      perms = JSON.parse(localStorage.getItem('permissions') || '[]');
    } catch {
      /* ignore */
    }
    const admin = user?.role?.name === 'Admin' || !!user?.role?.isSuperAdmin;
    const can = (a: string) => admin || hasPermission(perms, 'payroll', a);
    return {
      settings: can('manage_settings'),
      structures: can('manage_structures'),
      approve: can('approve_structures'),
    };
  }, []);
}

const errMsg = (e: any, fallback: string) => {
  const m = e?.message ?? e?.data?.message;
  return Array.isArray(m) ? m.join(', ') : typeof m === 'string' && m ? m : fallback;
};
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

const STATUS_TONE: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  draft: 'bg-amber-50 text-amber-700 ring-amber-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  superseded: 'bg-slate-100 text-slate-500 ring-slate-200',
  cancelled: 'bg-slate-100 text-slate-400 ring-slate-200',
};
const Pill = ({ status }: { status: string }) => (
  <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset', STATUS_TONE[status] || STATUS_TONE.superseded)}>{status}</span>
);

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */

export function PayrollPage() {
  const access = usePayrollAccess();
  const [tab, setTab] = useState('templates');
  return (
    <div className="space-y-6 p-1">
      <div>
        <h1 className="flex items-center gap-2 text-[24px] font-bold tracking-tight text-slate-900"><BadgeIndianRupee className="h-6 w-6 text-orange-500" /> Salary &amp; CTC</h1>
        <p className="text-sm text-slate-500">Salary structure templates, employee CTC, salary revisions with history, and salary rules</p>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="text-black h-auto flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          <TabsTrigger value="templates" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <Layers className="mr-2 h-4 w-4" /> Salary structures
          </TabsTrigger>
          <TabsTrigger value="employees" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <Users className="mr-2 h-4 w-4" /> Employees &amp; CTC
          </TabsTrigger>
          <TabsTrigger value="revision" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <Percent className="mr-2 h-4 w-4" /> Salary revision
          </TabsTrigger>
          <TabsTrigger value="rules" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <Settings2 className="mr-2 h-4 w-4" /> Salary rules
          </TabsTrigger>
        </TabsList>
        <TabsContent value="templates" className="pt-4">
          <SalaryTemplatesTab canEdit={access.structures} />
        </TabsContent>
        <TabsContent value="employees" className="pt-4">
          <EmployeesTab access={access} />
        </TabsContent>
        <TabsContent value="revision" className="pt-4">
          <SalaryRevisionTab canManage={access.structures} canApprove={access.approve} />
        </TabsContent>
        <TabsContent value="rules" className="pt-4">
          <RulesTab canEdit={access.settings} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default PayrollPage;

/* ------------------------------------------------------------------ */
/* employees                                                           */
/* ------------------------------------------------------------------ */

function EmployeesTab({ access }: { access: ReturnType<typeof usePayrollAccess> }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('active');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await getDataHandlerWithToken(ApiConfig.payrollEmployees, { status }, null, true);
      setRows(Array.isArray(res) ? res : []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to load employees'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.name} ${r.employeeId ?? ''} ${r.department ?? ''} ${r.role ?? ''}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const withCtc = rows.filter((r) => r.annualCtc);
  const totalMonthly = withCtc.reduce((s, r) => s + (r.grossMonthly || 0), 0);

  return (
    <div className="space-y-5">
      <KpiGrid cols={4}>
        <KpiCard icon={Users} tone="blue" label="Employees" value={rows.length} sub={status === 'all' ? 'all statuses' : status} />
        <KpiCard icon={CheckCircle2} tone="green" label="CTC set" value={withCtc.length} sub={`${rows.length - withCtc.length} without a structure`} />
        <KpiCard icon={BadgeIndianRupee} tone="orange" label="Monthly gross" value={inr(totalMonthly)} sub="current structures" />
        <KpiCard icon={AlertTriangle} tone="amber" label="Drafts to approve" value={rows.reduce((s, r) => s + (r.pendingDrafts || 0), 0)} />
      </KpiGrid>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, ID, department…" className="h-9 rounded-xl pl-8" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-9 w-36 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            {['active', 'probation', 'inactive', 'resigned', 'all'].map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="ml-auto h-9 rounded-xl">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Employee</th>
              <th className="px-4 py-3 font-semibold">Department</th>
              <th className="px-4 py-3 text-right font-semibold">Annual CTC</th>
              <th className="px-4 py-3 text-right font-semibold">Monthly gross</th>
              <th className="px-4 py-3 text-right font-semibold">Take-home</th>
              <th className="px-4 py-3 font-semibold">Effective from</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading && !rows.length ? (
              <tr><td colSpan={7} className="py-12 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-orange-500" /></td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={7} className="py-12 text-center text-slate-500">No employees found</td></tr>
            ) : (
              filtered.map((r) => (
                <tr key={r._id} className="cursor-pointer border-b border-slate-100 hover:bg-orange-50/40" onClick={() => setOpenId(r._id)}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-500">{[r.employeeId, r.role].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.department || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{r.annualCtc ? inr(r.annualCtc) : <span className="text-xs font-normal text-amber-600">Not set</span>}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.grossMonthly ? inr(r.grossMonthly) : '—'}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{r.netMonthly ? inr(r.netMonthly) : '—'}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {fmtDate(r.effectiveFrom)}
                    {r.pendingDrafts > 0 && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">{r.pendingDrafts} draft</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" size="sm" className="h-8 rounded-lg text-orange-600"><Eye className="mr-1 h-4 w-4" /> View</Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <EmployeeSalaryDialog employeeId={openId} onClose={() => setOpenId(null)} onChanged={load} access={access} />
    </div>
  );
}

function EmployeeSalaryDialog({ employeeId, onClose, onChanged, access }: { employeeId: string | null; onClose: () => void; onChanged: () => void; access: ReturnType<typeof usePayrollAccess> }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showRevise, setShowRevise] = useState(false);
  const [viewStructure, setViewStructure] = useState<any>(null);
  const [form, setForm] = useState({ annualCtc: '', effectiveFrom: todayKey(), ptState: '', pfApplicable: true, tdsMonthly: '', reason: '', insuranceAnnual: '', templateId: '' });
  const [templates, setTemplates] = useState<any[]>([]);
  const [custom, setCustom] = useState<SalaryComponent[] | null>(null);
  const [stat, setStat] = useState({ uan: '', pfNumber: '', esiNumber: '', dateOfJoining: '' });
  const [statSaving, setStatSaving] = useState(false);
  useEffect(() => {
    if (employeeId) hrApi.get('/payroll/templates').then((t: any) => setTemplates(Array.isArray(t) ? t : [])).catch(() => setTemplates([]));
  }, [employeeId]);
  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x._id === id);
    setCustom(null);
    setForm((f) => ({
      ...f,
      templateId: id === '__none' ? '' : id,
      ...(t
        ? {
            annualCtc: t.defaultAnnualCtc ? String(t.defaultAnnualCtc) : f.annualCtc,
            pfApplicable: t.pfApplicable !== false,
            tdsMonthly: t.tdsMonthly ? String(t.tdsMonthly) : '',
            insuranceAnnual: t.insuranceAnnual ? String(t.insuranceAnnual) : '',
            ptState: t.ptState || f.ptState,
          }
        : {}),
    }));
  };
  const saveStatutory = async () => {
    if (!employeeId) return;
    setStatSaving(true);
    try {
      const res: any = await hrApi.put(`/payroll/employees/${employeeId}/statutory`, stat);
      setStat({ uan: res?.uan || '', pfNumber: res?.pfNumber || '', esiNumber: res?.esiNumber || '', dateOfJoining: res?.dateOfJoining || '' });
      toast.success('Payslip details saved');
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not save'));
    } finally {
      setStatSaving(false);
    }
  };

  const load = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    try {
      const res: any = await getDataHandlerWithToken(ApiConfig.payrollEmployee(employeeId), null, null, true);
      setData(res);
      setViewStructure(res.current || res.structures?.[0] || null);
      setForm((f) => ({
        ...f,
        annualCtc: res.current?.annualCtc ? String(res.current.annualCtc) : '',
        ptState: res.current?.ptState || res.suggestedPtState || '',
        pfApplicable: res.current ? res.current.pfApplicable !== false : true,
        tdsMonthly: res.current?.tdsMonthly ? String(res.current.tdsMonthly) : '',
        insuranceAnnual: res.current?.insuranceAnnual ? String(res.current.insuranceAnnual) : '',
        templateId: res.current?.templateId ? String(res.current.templateId) : '',
      }));
      setCustom(res.current?.componentsCustomized && res.current?.rules?.components?.length ? res.current.rules.components.map((c: any) => ({ ...c })) : null);
      const sd = res.statutoryDetails || {};
      setStat({ uan: sd.uan || '', pfNumber: sd.pfNumber || '', esiNumber: sd.esiNumber || '', dateOfJoining: sd.dateOfJoining || '' });
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to load salary profile'));
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    setShowRevise(false);
    setData(null);
    load();
  }, [load]);

  const preview = useCtcPreview(
    showRevise && Number(form.annualCtc) > 0
      ? {
          annualCtc: Number(form.annualCtc),
          // PT hidden for now: ptState: form.ptState || undefined,
          pfApplicable: form.pfApplicable,
          tdsMonthly: Number(form.tdsMonthly) || 0,
          insuranceAnnual: Number(form.insuranceAnnual) || 0,
          ...(form.templateId ? { templateId: form.templateId } : {}),
          ...(custom && splitTotal(custom) === 100 ? { customComponents: custom } : {}),
        }
      : null,
  );

  const submitRevision = async (approveNow: boolean) => {
    if (!employeeId || !(Number(form.annualCtc) > 0)) return toast.error('Enter the annual CTC');
    if (custom && splitTotal(custom) !== 100) return toast.error('The salary split must add up to 100%');
    setBusy(approveNow ? 'approve-new' : 'draft');
    try {
      const res: any = await postDataHandlerWithToken(
        ApiConfig.payrollRevisions,
        {
          employeeId,
          annualCtc: Number(form.annualCtc),
          effectiveFrom: form.effectiveFrom,
          // PT hidden for now: ...(form.ptState.trim() ? { ptState: form.ptState.trim() } : {}),
          pfApplicable: form.pfApplicable,
          tdsMonthly: Number(form.tdsMonthly) || 0,
          insuranceAnnual: Number(form.insuranceAnnual) || 0,
          ...(form.templateId ? { templateId: form.templateId } : {}),
          ...(custom ? { customComponents: custom } : {}),
          ...(form.reason.trim() ? { reason: form.reason.trim() } : {}),
        },
        true,
      );
      if (approveNow) await postDataHandlerWithToken(ApiConfig.payrollApproveStructure(res.structure._id), {}, true);
      toast.success(approveNow ? 'Salary revision approved' : 'Revision saved as draft – approve it to apply');
      setShowRevise(false);
      await load();
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not save the revision'));
    } finally {
      setBusy(null);
    }
  };

  const act = async (id: string, kind: 'approve' | 'cancel') => {
    setBusy(`${kind}-${id}`);
    try {
      await postDataHandlerWithToken(kind === 'approve' ? ApiConfig.payrollApproveStructure(id) : ApiConfig.payrollCancelStructure(id), {}, true);
      toast.success(kind === 'approve' ? 'Structure approved' : 'Draft cancelled');
      await load();
      onChanged();
    } catch (e: any) {
      toast.error(errMsg(e, 'Action failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={!!employeeId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[980px]">
        <DialogHeader>
          <DialogTitle className="text-xl">{data?.employee?.name || 'Salary profile'}</DialogTitle>
          <DialogDescription>
            {data?.current
              ? `Current CTC ${inr(data.current.annualCtc)} · effective ${fmtDate(data.current.effectiveFrom)}`
              : 'No approved salary structure yet'}
          </DialogDescription>
        </DialogHeader>

        {loading && !data ? (
          <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : data ? (
          <div className="space-y-5">
            {access.structures && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{data.current ? 'Revise salary' : 'Set CTC'}</p>
                    <p className="text-xs text-slate-500">Creates a new structure from the effective date; the old one stays in history.</p>
                  </div>
                  <Button variant={showRevise ? 'outline' : 'default'} size="sm" onClick={() => setShowRevise((v) => !v)} className={cn('rounded-lg', !showRevise && 'bg-orange-500 text-white hover:bg-orange-600')}>
                    {showRevise ? <><X className="mr-1 h-4 w-4" /> Close</> : <><TrendingUp className="mr-1 h-4 w-4" /> {data.current ? 'Revise' : 'Set CTC'}</>}
                  </Button>
                </div>
                {showRevise && (
                  <div className="mt-4 grid gap-4 lg:grid-cols-[280px_1fr]">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Salary structure template</Label>
                        <Select value={form.templateId || '__none'} onValueChange={applyTemplate}>
                          <SelectTrigger className="h-9 bg-white"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none">None (company rules)</SelectItem>
                            {templates.map((t) => <SelectItem key={t._id} value={t._id}>{t.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">New annual CTC (₹) *</Label>
                        <Input type="number" min={0} className="h-9 bg-white" value={form.annualCtc} onChange={(e) => setForm({ ...form, annualCtc: e.target.value })} />
                        {data.current && Number(form.annualCtc) > 0 && (
                          <p className="text-xs text-slate-500">
                            {(((Number(form.annualCtc) - data.current.annualCtc) / data.current.annualCtc) * 100).toFixed(1)}% vs current
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Effective from *</Label>
                        <Input type="date" className="h-9 bg-white" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
                      </div>
                      {/* Professional Tax – hidden for now
                      <div className="space-y-1">
                        <Label className="text-xs">State (Professional Tax)</Label>
                        <Input className="h-9 bg-white" value={form.ptState} onChange={(e) => setForm({ ...form, ptState: e.target.value })} />
                      </div>
                      */}
                      <div className="space-y-1">
                        <Label className="text-xs">Monthly TDS (₹)</Label>
                        <Input type="number" min={0} className="h-9 bg-white" value={form.tdsMonthly} onChange={(e) => setForm({ ...form, tdsMonthly: e.target.value })} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Insurance (₹/year) – optional</Label>
                        <Input type="number" min={0} className="h-9 bg-white" value={form.insuranceAnnual} onChange={(e) => setForm({ ...form, insuranceAnnual: e.target.value })} />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox checked={form.pfApplicable} onCheckedChange={(v) => setForm({ ...form, pfApplicable: v === true })} /> PF applicable
                      </label>
                      {!form.pfApplicable && !Number(form.tdsMonthly) && <p className="text-[11px] text-amber-700">PF not opted – automatic TDS (2% of gross) is deducted.</p>}
                      <div className="space-y-1">
                        <Label className="text-xs">Reason</Label>
                        <Input className="h-9 bg-white" value={form.reason} placeholder="e.g. Annual appraisal" onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Button onClick={() => submitRevision(false)} disabled={!!busy} variant="outline" className="rounded-lg">
                          {busy === 'draft' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save as draft
                        </Button>
                        {access.approve && (
                          <Button onClick={() => submitRevision(true)} disabled={!!busy} className="rounded-lg bg-emerald-600 text-white hover:bg-emerald-700">
                            {busy === 'approve-new' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save &amp; approve
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-3">
                      <ComponentSplitEditor base={preview.data?.components} value={custom} onChange={setCustom} />
                      <CtcBreakdownTable breakup={preview.data} loading={preview.loading} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {access.structures && (
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-800"><IdCard className="h-4 w-4 text-orange-500" /> Payslip details</p>
                <div className="grid gap-3 sm:grid-cols-5">
                  <div className="space-y-1"><Label className="text-xs">PF UAN</Label><Input className="h-9" value={stat.uan} onChange={(e) => setStat({ ...stat, uan: e.target.value })} /></div>
                  <div className="space-y-1"><Label className="text-xs">PF A/c No.</Label><Input className="h-9" value={stat.pfNumber} onChange={(e) => setStat({ ...stat, pfNumber: e.target.value })} /></div>
                  <div className="space-y-1"><Label className="text-xs">ESI No.</Label><Input className="h-9" value={stat.esiNumber} onChange={(e) => setStat({ ...stat, esiNumber: e.target.value })} /></div>
                  <div className="space-y-1"><Label className="text-xs">Date of joining</Label><Input type="date" className="h-9" value={stat.dateOfJoining} onChange={(e) => setStat({ ...stat, dateOfJoining: e.target.value })} /></div>
                  <div className="flex items-end"><Button onClick={saveStatutory} disabled={statSaving} variant="outline" className="h-9 w-full rounded-lg">{statSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save</Button></div>
                </div>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {viewStructure ? `Breakup · ${viewStructure.status} · from ${fmtDate(viewStructure.effectiveFrom)}` : 'Breakup'}
                </p>
                {viewStructure ? <CtcBreakdownTable breakup={viewStructure.breakup} /> : <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">No salary structure yet</p>}
              </div>
              <div className="space-y-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><History className="h-3.5 w-3.5" /> Structures</p>
                  <div className="space-y-2">
                    {(data.structures || []).length === 0 && <p className="text-sm text-slate-400">None</p>}
                    {(data.structures || []).map((s: any) => (
                      <div
                        key={s._id}
                        onClick={() => setViewStructure(s)}
                        className={cn('cursor-pointer rounded-lg border p-2.5 text-sm transition-colors', viewStructure?._id === s._id ? 'border-orange-300 bg-orange-50/50' : 'border-slate-200 hover:bg-slate-50')}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold tabular-nums">{inr(s.annualCtc)}</span>
                          <Pill status={s.status} />
                        </div>
                        <p className="text-xs text-slate-500">
                          From {fmtDate(s.effectiveFrom)} · {s.source}{s.templateName ? ` · ${s.templateName}` : ''}{s.componentsCustomized ? ' (custom split)' : ''}
                          {data.current?._id === s._id && <span className="ml-1 font-semibold text-emerald-700">· current</span>}
                        </p>
                        {s.status === 'draft' && (access.approve || access.structures) && (
                          <div className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
                            {access.approve && (
                              <Button size="sm" className="h-7 rounded-md bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700" disabled={!!busy} onClick={() => act(s._id, 'approve')}>
                                {busy === `approve-${s._id}` ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Approve'}
                              </Button>
                            )}
                            {access.structures && (
                              <Button size="sm" variant="outline" className="h-7 rounded-md px-2 text-xs" disabled={!!busy} onClick={() => act(s._id, 'cancel')}>
                                Cancel
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Revisions</p>
                  <div className="space-y-1.5">
                    {(data.revisions || []).length === 0 && <p className="text-sm text-slate-400">None</p>}
                    {(data.revisions || []).map((r: any) => (
                      <div key={r._id} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 text-xs">
                        <div>
                          <p className="font-medium text-slate-700">
                            {r.oldAnnualCtc ? `${inr(r.oldAnnualCtc)} → ` : ''}{inr(r.newAnnualCtc)}
                            {r.changePercent !== null && r.changePercent !== undefined && (
                              <span className={cn('ml-1', r.changePercent >= 0 ? 'text-emerald-600' : 'text-red-600')}>({r.changePercent > 0 ? '+' : ''}{r.changePercent}%)</span>
                            )}
                          </p>
                          <p className="text-slate-400">{fmtDate(r.effectiveFrom)}{r.reason ? ` · ${r.reason}` : ''}{r.approvedBy?.name ? ` · by ${r.approvedBy.name}` : ''}</p>
                        </div>
                        <Pill status={r.status} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* rules                                                               */
/* ------------------------------------------------------------------ */

const slug = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'component';

function RulesTab({ canEdit }: { canEdit: boolean }) {
  const [rules, setRules] = useState<any>(null);
  const [saved, setSaved] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [testCtc, setTestCtc] = useState('600000');
  const [testState, setTestState] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await getDataHandlerWithToken(ApiConfig.payrollSettings, null, null, true);
      setRules(JSON.parse(JSON.stringify(res)));
      setSaved(res);
    } catch (e: any) {
      toast.error(errMsg(e, 'Failed to load salary rules'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const test = useCtcPreview(Number(testCtc) > 0 ? { annualCtc: Number(testCtc), /* ptState: testState || undefined – PT hidden for now */ } : null);

  if (loading || !rules) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>;

  const total = Math.round(rules.components.reduce((s: number, c: any) => s + (Number(c.percent) || 0), 0) * 100) / 100;
  const dirty = JSON.stringify(rules) !== JSON.stringify(saved);
  const ro = !canEdit;

  const setComp = (i: number, patch: any) =>
    setRules((r: any) => ({ ...r, components: r.components.map((c: any, idx: number) => (idx === i ? { ...c, ...patch } : patch.balancing ? { ...c, balancing: false } : c)) }));
  const setStat = (group: 'pf' | 'esi' | 'pt' | 'tds', patch: any) => setRules((r: any) => ({ ...r, statutory: { ...r.statutory, [group]: { ...r.statutory[group], ...patch } } }));
  const setPtState = (i: number, patch: any) => setStat('pt', { states: rules.statutory.pt.states.map((s: any, idx: number) => (idx === i ? { ...s, ...patch } : s)) });

  const save = async () => {
    setSaving(true);
    setErrors([]);
    try {
      const res: any = await hrApi.put('/payroll/settings', { components: rules.components, statutory: rules.statutory });
      setRules(JSON.parse(JSON.stringify(res)));
      setSaved(res);
      toast.success(`Salary rules saved (version ${res.version})`);
    } catch (e: any) {
      const list = e?.errors || e?.data?.errors;
      setErrors(Array.isArray(list) ? list : [errMsg(e, 'Could not save')]);
      toast.error(errMsg(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  const numInput = (value: any, onChange: (v: string) => void, extra = '') => (
    <Input type="number" min={0} step="any" value={value ?? ''} disabled={ro} onChange={(e) => onChange(e.target.value)} className={cn('h-9', extra)} />
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-sm font-semibold text-slate-800">Rules version {saved?.version}</p>
          <p className="text-xs text-slate-500">
            Changes apply to new salary structures. Approved structures keep the rules they were calculated with.
            {saved?.updatedAt && ` Last changed ${fmtDate(saved.updatedAt)}.`}
          </p>
        </div>
        {canEdit ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setRules(JSON.parse(JSON.stringify(saved)))} disabled={!dirty || saving} className="rounded-lg">Discard</Button>
            <Button onClick={save} disabled={!dirty || saving || total !== 100} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Save rules
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-500">View only – you need “Edit salary rules” permission to change them.</span>
        )}
      </div>

      {errors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <ul className="list-disc pl-5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}

      {/* Components */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Salary components ({rules.statutory.pf.includedInCtc !== false ? '% of gross salary' : '% of CTC'})</p>
            <p className="text-xs text-slate-500">
              {rules.statutory.pf.includedInCtc !== false
                ? 'Gross salary = CTC − employer PF (or the full CTC when there is no PF). The components must add up to exactly 100% of gross.'
                : 'Total gross salary must be exactly 100% of CTC.'}
            </p>
          </div>
          <span className={cn('rounded-full px-3 py-1 text-sm font-bold', total === 100 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>Total {total}%</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-semibold">Component</th>
                <th className="w-32 px-4 py-2 font-semibold">{rules.statutory.pf.includedInCtc !== false ? '% of gross' : '% of CTC'}</th>
                <th className="px-4 py-2 font-semibold">PF eligible</th>
                <th className="px-4 py-2 font-semibold" title="Takes the rupee rounding difference">Rounding</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {rules.components.map((c: any, i: number) => (
                <tr key={i} className="border-b border-slate-100">
                  <td className="px-4 py-2">
                    <Input value={c.name} disabled={ro} className="h-9" onChange={(e) => setComp(i, { name: e.target.value, ...(c._new ? { key: slug(e.target.value) } : {}) })} />
                  </td>
                  <td className="px-4 py-2">{numInput(c.percent, (v) => setComp(i, { percent: v === '' ? '' : Number(v) }))}</td>
                  <td className="px-4 py-2"><Checkbox checked={!!c.pfEligible} disabled={ro} onCheckedChange={(v) => setComp(i, { pfEligible: v === true })} /></td>
                  <td className="px-4 py-2"><input type="radio" name="balancing" checked={!!c.balancing} disabled={ro} onChange={() => setComp(i, { balancing: true })} className="h-4 w-4 accent-orange-500" /></td>
                  <td className="px-4 py-2 text-right">
                    {!ro && (
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-400 hover:text-red-600" onClick={() => setRules((r: any) => ({ ...r, components: r.components.filter((_: any, idx: number) => idx !== i) }))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!ro && (
          <div className="px-4 py-3">
            <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setRules((r: any) => ({ ...r, components: [...r.components, { key: `component_${r.components.length + 1}`, name: '', percent: 0, pfEligible: false, balancing: false, _new: true }] }))}>
              <Plus className="mr-1 h-4 w-4" /> Add component
            </Button>
          </div>
        )}
      </div>

      {/* Statutory */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">Employee PF</p>
            <Switch checked={rules.statutory.pf.enabled} disabled={ro} onCheckedChange={(v) => setStat('pf', { enabled: v })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Employee % of PF wage</Label>{numInput(rules.statutory.pf.employeeRate, (v) => setStat('pf', { employeeRate: Number(v) }))}</div>
            <div className="space-y-1"><Label className="text-xs">Employer %</Label>{numInput(rules.statutory.pf.employerRate, (v) => setStat('pf', { employerRate: Number(v) }))}</div>
            <div className="space-y-1"><Label className="text-xs">Minimum Basic for PF (₹/month)</Label>{numInput(rules.statutory.pf.minBasic ?? 15000, (v) => setStat('pf', { minBasic: v === '' ? 0 : Number(v) }))}</div>
            <div className="space-y-1"><Label className="text-xs">PF wage cap (₹/month)</Label>{numInput(rules.statutory.pf.wageCeiling, (v) => setStat('pf', { wageCeiling: Number(v) }))}</div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={rules.statutory.pf.capAtCeiling} disabled={ro} onCheckedChange={(v) => setStat('pf', { capAtCeiling: v === true })} /> PF only up to the cap</label>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={rules.statutory.pf.includedInCtc !== false} disabled={ro} onCheckedChange={(v) => setStat('pf', { includedInCtc: v === true })} /> Employer PF included in CTC</label>
          </div>
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-slate-500">
            <li>PF wage = PF-eligible components (normally Basic). The rule is chosen from the resulting monthly Basic.</li>
            <li>Basic below the minimum: no PF, the automatic TDS below applies instead.</li>
            <li>Basic from the minimum up to the cap: PF on the actual Basic. Above the cap: PF on the cap only.</li>
            <li>{rules.statutory.pf.includedInCtc !== false ? 'Employer PF is taken out of the CTC: Gross = CTC − employer PF.' : 'Old method: employer PF is paid on top of the CTC.'}</li>
          </ul>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">Employee ESI</p>
            <Switch checked={rules.statutory.esi.enabled} disabled={ro} onCheckedChange={(v) => setStat('esi', { enabled: v })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Employee % of gross</Label>{numInput(rules.statutory.esi.employeeRate, (v) => setStat('esi', { employeeRate: Number(v) }))}</div>
            <div className="space-y-1"><Label className="text-xs">Employer %</Label>{numInput(rules.statutory.esi.employerRate, (v) => setStat('esi', { employerRate: Number(v) }))}</div>
            <div className="col-span-2 space-y-1"><Label className="text-xs">Applies when monthly gross is at most (₹)</Label>{numInput(rules.statutory.esi.grossLimit, (v) => setStat('esi', { grossLimit: Number(v) }))}</div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Automatic TDS when there is no PF</p>
            <p className="text-xs text-slate-500">Applies when the monthly Basic is below the PF minimum, or PF is switched off in the employee’s salary structure (never together with PF). A monthly TDS amount entered for an employee replaces it.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-24">{numInput(rules.statutory.tds?.noPfPercent ?? 2, (v) => setStat('tds', { noPfPercent: v === '' ? 0 : Number(v) }))}</div>
            <span className="text-sm text-slate-500">{rules.statutory.pf.includedInCtc !== false ? '% of Basic' : '% of gross'}</span>
          </div>
        </div>
      </div>

      {/* PROFESSIONAL TAX (by state) – hidden for now, uncomment to bring it back
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-slate-800">Professional Tax (by state)</p>
            <p className="text-xs text-slate-500">Monthly gross slabs per state. Employees whose state has no rule use the default state (or no PT).</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label className="text-xs">Default state</Label>
              <Select value={rules.statutory.pt.defaultState || '__none'} onValueChange={(v) => setStat('pt', { defaultState: v === '__none' ? '' : v })} disabled={ro}>
                <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">None (no PT)</SelectItem>
                  {rules.statutory.pt.states.filter((s: any) => s.state).map((s: any) => <SelectItem key={s.state} value={s.state}>{s.state}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Switch checked={rules.statutory.pt.enabled} disabled={ro} onCheckedChange={(v) => setStat('pt', { enabled: v })} />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {rules.statutory.pt.states.map((st: any, i: number) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex items-center gap-2">
                <Input value={st.state} placeholder="State" disabled={ro} className="h-9 font-medium" onChange={(e) => setPtState(i, { state: e.target.value })} />
                {!ro && (
                  <Button variant="ghost" size="sm" className="h-9 w-9 shrink-0 p-0 text-slate-400 hover:text-red-600" onClick={() => setStat('pt', { states: rules.statutory.pt.states.filter((_: any, idx: number) => idx !== i) })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
              <table className="w-full text-xs">
                <thead className="text-slate-500"><tr><th className="pb-1 text-left font-medium">Gross from</th><th className="pb-1 text-left font-medium">to (blank = no limit)</th><th className="pb-1 text-left font-medium">PT / month</th><th /></tr></thead>
                <tbody>
                  {st.slabs.map((sl: any, j: number) => {
                    const setSlab = (patch: any) => setPtState(i, { slabs: st.slabs.map((x: any, k: number) => (k === j ? { ...x, ...patch } : x)) });
                    return (
                      <tr key={j}>
                        <td className="pr-1 pb-1">{numInput(sl.min, (v) => setSlab({ min: Number(v) }), 'h-8')}</td>
                        <td className="pr-1 pb-1">{numInput(sl.max ?? '', (v) => setSlab({ max: v === '' ? null : Number(v) }), 'h-8')}</td>
                        <td className="pr-1 pb-1">{numInput(sl.amount, (v) => setSlab({ amount: Number(v) }), 'h-8')}</td>
                        <td className="pb-1">{!ro && <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => setPtState(i, { slabs: st.slabs.filter((_: any, k: number) => k !== j) })}><X className="h-3.5 w-3.5" /></button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="mt-2 flex items-center justify-between gap-2">
                {!ro ? (
                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setPtState(i, { slabs: [...st.slabs, { min: 0, max: null, amount: 0 }] })}><Plus className="mr-1 h-3 w-3" /> Slab</Button>
                ) : <span />}
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-500">February PT</span>
                  <div className="w-20">{numInput(st.februaryAmount ?? '', (v) => setPtState(i, { februaryAmount: v === '' ? null : Number(v) }), 'h-8')}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
        {!ro && (
          <Button variant="outline" size="sm" className="mt-3 rounded-lg" onClick={() => setStat('pt', { states: [...rules.statutory.pt.states, { state: '', slabs: [{ min: 0, max: null, amount: 0 }], februaryAmount: null }] })}>
            <Plus className="mr-1 h-4 w-4" /> Add state
          </Button>
        )}
      </div>
      */}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Try the saved rules</p>
            <p className="text-xs text-slate-500">TDS and other deductions are set per employee.{dirty && ' Save your changes to test them.'}</p>
          </div>
          <div className="ml-auto flex gap-2">
            <Input type="number" className="h-9 w-36" value={testCtc} onChange={(e) => setTestCtc(e.target.value)} placeholder="Annual CTC" />
            {/* Professional Tax – hidden for now
            <Input className="h-9 w-36" value={testState} onChange={(e) => setTestState(e.target.value)} placeholder="State (PT)" />
            */}
          </div>
        </div>
        <CtcBreakdownTable breakup={test.data} loading={test.loading} />
      </div>
    </div>
  );
}
