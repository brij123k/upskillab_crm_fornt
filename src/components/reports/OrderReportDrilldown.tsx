import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

/** Which number was clicked. */
export type DrillMetric =
  | 'registrations'
  | 'admissions'
  | 'booked'
  | 'realised'
  | 'unrealised'
  | 'lastMonthRealised'
  | 'achievementPct';

export interface DrillRequest {
  metric: DrillMetric;
  /** Person / team row; empty = every row of the view. */
  userId?: string;
  parentId?: string;
  title: string;
  month: string;
  level: number;
  team: boolean;
}

interface DrillOrder {
  orderId: string;
  counsellorName: string;
  studentName: string;
  email: string;
  mobile: string;
  courseName: string;
  leadId: number | null;
  orderType: string;
  registrationDate: string | null;
  admissionDate: string | null;
  finalFee: number;
  registrationAmount: number;
  totalReceived: number;
  paymentStatus: string;
  kind: 'registration' | 'admission' | 'lastMonth';
  booked: number;
  /** money of this month that this order adds to Realised */
  realised: number;
  receivedBefore: number;
  unrealised: number;
  regRevenue: number;
  lastMonthRealised: number;
}

/** A lead moved to Registration Done / Admission Done this month (Leads section). */
interface DrillLead {
  id: string;
  leadId: number | null;
  name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  source: string;
  kind: 'registration' | 'admission';
  movedBy: string;
  assignedTo: string;
  stageDate: string;
  currentStage: string;
  status: string;
}

interface DrillSummary {
  registrations: number;
  admissions: number;
  target: number;
  booked: number;
  /** everything realised this month */
  realised: number;
  /** realised on this month's admissions only */
  admissionRealised: number;
  receivedBefore: number;
  unrealised: number;
  regRevenue: number;
  lastMonthRealised: number;
  achievementPct: number | null;
}

interface DrillData {
  monthLabel: string;
  previousMonthLabel: string;
  orders: DrillOrder[];
  leads: DrillLead[];
  summary: DrillSummary;
}

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr = (v: number) => `₹ ${money.format(Math.round(v || 0))}`;
const day = (v: string | null) =>
  v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const dayTime = (v: string | null) =>
  v
    ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—';
const pct = (v: number | null) => (v === null || v === undefined ? '–' : `${Number(v).toFixed(2)}%`);

const LEAD_METRICS: Partial<Record<DrillMetric, { label: string; kind: DrillLead['kind']; stage: string }>> = {
  registrations: { label: 'Registration leads', kind: 'registration', stage: 'Registration Done' },
  admissions: { label: 'Admission Done leads', kind: 'admission', stage: 'Admission Done' },
};

const ORDER_METRICS: Partial<Record<DrillMetric, { label: string; kinds: DrillOrder['kind'][] }>> = {
  booked: { label: 'Booked revenue', kinds: ['admission', 'registration'] },
  realised: { label: 'Realised revenue', kinds: ['admission', 'registration', 'lastMonth'] },
  unrealised: { label: 'Unrealised revenue', kinds: ['admission', 'registration'] },
  lastMonthRealised: { label: 'Till date realised in last month', kinds: ['lastMonth'] },
  achievementPct: { label: 'Achievement % breakdown', kinds: ['admission', 'registration', 'lastMonth'] },
};

const KIND_LABEL: Record<DrillOrder['kind'], string> = {
  registration: 'Registration',
  admission: 'Admission',
  lastMonth: 'Last month adm.',
};

const matches = (term: string, values: unknown[]) =>
  !term || values.some((v) => String(v ?? '').toLowerCase().includes(term));

export function OrderReportDrilldown({ request, onClose }: { request: DrillRequest | null; onClose: () => void }) {
  const [data, setData] = useState<DrillData | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!request) return;
    setData(null);
    setSearch('');
    (async () => {
      try {
        setLoading(true);
        const params: Record<string, any> = { month: request.month, level: request.level };
        if (request.team) params.team = true;
        if (request.parentId) params.parentId = request.parentId;
        if (request.userId) params.userId = request.userId;
        const res: DrillData = await getDataHandlerWithToken(ApiConfig.orderTargetReportOrders, params, null, true);
        setData(res);
      } catch (error: any) {
        toast({
          title: 'Error',
          description: error?.response?.data?.message || error?.message || 'Could not load the details',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [request]);

  const metric = request?.metric;
  const leadMeta = metric ? LEAD_METRICS[metric] : undefined;
  const orderMeta = metric ? ORDER_METRICS[metric] : undefined;
  const term = search.trim().toLowerCase();

  const leads = useMemo(() => {
    if (!data || !leadMeta) return [];
    return (data.leads || [])
      .filter((l) => l.kind === leadMeta.kind)
      .filter((l) => matches(term, [l.name, l.phone, l.email, l.leadId, l.city, l.movedBy, l.currentStage]));
  }, [data, leadMeta, term]);

  const orders = useMemo(() => {
    if (!data || !orderMeta || !metric) return [];
    return data.orders
      .filter((o) => orderMeta.kinds.includes(o.kind))
      .filter((o) => {
        // Money columns: only orders that add to the number.
        if (metric === 'realised' || metric === 'achievementPct') return o.realised > 0;
        if (metric === 'booked') return o.booked > 0;
        if (metric === 'unrealised') return o.unrealised > 0;
        if (metric === 'lastMonthRealised') return o.lastMonthRealised > 0;
        return true;
      })
      .filter((o) => matches(term, [o.studentName, o.email, o.mobile, o.courseName, o.counsellorName, o.leadId]));
  }, [data, orderMeta, metric, term]);

  const s = data?.summary;
  const listTotal = (k: keyof DrillOrder) => orders.reduce((sum, o) => sum + (Number(o[k]) || 0), 0);

  const columns: { key: string; label: string; render: (o: DrillOrder) => React.ReactNode; total?: number }[] = [];
  if (metric === 'lastMonthRealised') {
    columns.push({ key: 'admDate', label: 'Admission', render: (o) => day(o.admissionDate) });
    columns.push({ key: 'finalFee', label: 'Final fee', render: (o) => inr(o.finalFee) });
    columns.push({ key: 'lm', label: 'Received this month', render: (o) => inr(o.lastMonthRealised), total: listTotal('lastMonthRealised') });
    columns.push({ key: 'totalReceived', label: 'Received (all)', render: (o) => inr(o.totalReceived) });
  } else if (metric === 'realised' || metric === 'achievementPct') {
    columns.push({ key: 'kind', label: 'Counted as', render: (o) => KIND_LABEL[o.kind] });
    columns.push({ key: 'date', label: 'Date', render: (o) => day(o.kind === 'registration' ? o.registrationDate : o.admissionDate) });
    columns.push({ key: 'finalFee', label: 'Final fee', render: (o) => inr(o.finalFee) });
    columns.push({ key: 'before', label: 'Received earlier', render: (o) => inr(o.receivedBefore), total: listTotal('receivedBefore') });
    columns.push({ key: 'realised', label: 'Realised this month', render: (o) => inr(o.realised), total: listTotal('realised') });
    if (metric === 'achievementPct' && s?.target) {
      columns.push({ key: 'share', label: '% of target', render: (o) => pct(Math.round((o.realised / s.target) * 10000) / 100) });
    }
  } else {
    columns.push({ key: 'kind', label: 'Counted as', render: (o) => KIND_LABEL[o.kind] });
    columns.push({ key: 'date', label: 'Date', render: (o) => day(o.kind === 'registration' ? o.registrationDate : o.admissionDate) });
    columns.push({ key: 'booked', label: 'Booked (fee)', render: (o) => inr(o.booked), total: listTotal('booked') });
    columns.push({ key: 'totalReceived', label: 'Received (all)', render: (o) => inr(o.totalReceived), total: listTotal('totalReceived') });
    columns.push({ key: 'unrealised', label: 'Unrealised', render: (o) => inr(o.unrealised), total: listTotal('unrealised') });
  }

  const title = leadMeta?.label || orderMeta?.label || '';
  const count = leadMeta ? leads.length : orders.length;

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] w-[96vw] max-w-6xl overflow-hidden p-0">
        <div className="flex max-h-[90vh] flex-col">
          <DialogHeader className="border-b border-slate-100 px-5 py-4">
            <DialogTitle className="text-lg">
              {title} · {request?.title}
            </DialogTitle>
            <DialogDescription>
              {data?.monthLabel || request?.month}
              {leadMeta
                ? ` · leads moved to “${leadMeta.stage}” this month (Leads section)`
                : metric === 'lastMonthRealised' && data
                  ? ` · ${data.previousMonthLabel} admissions collecting this month · approved orders only`
                  : ' · approved orders only'}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {loading || !data ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-7 w-7 animate-spin text-orange-400" />
              </div>
            ) : (
              <>
                {(metric === 'achievementPct' || metric === 'realised') && s && (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <p className="text-sm font-semibold text-slate-800">How realised revenue adds up</p>
                    <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
                      <Part label="This month's admissions" value={s.admissionRealised} target={s.target} tone="emerald" />
                      <Part label="Registrations" value={s.regRevenue} target={s.target} tone="violet" />
                      <Part label={`Till date from ${data.previousMonthLabel} admissions`} value={s.lastMonthRealised} target={s.target} tone="sky" />
                      <Part label="Realised revenue" value={s.realised} target={s.target} tone="orange" strong />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-slate-700">
                      <span>
                        Target: <b>{inr(s.target)}</b>
                      </span>
                      <span>
                        Achievement: <b>{inr(s.realised)}</b> ÷ <b>{inr(s.target)}</b> ={' '}
                        <b className="text-orange-600">{pct(s.achievementPct)}</b>
                      </span>
                      {s.target > s.realised && (
                        <span>
                          Still needed: <b className="text-rose-600">{inr(s.target - s.realised)}</b>
                        </span>
                      )}
                    </div>
                    {s.target > 0 && (
                      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="flex h-full">
                          <div className="bg-emerald-500" style={{ width: `${Math.min(100, (s.admissionRealised / s.target) * 100)}%` }} />
                          <div className="bg-violet-500" style={{ width: `${Math.min(100, (s.regRevenue / s.target) * 100)}%` }} />
                          <div className="bg-sky-500" style={{ width: `${Math.min(100, (s.lastMonthRealised / s.target) * 100)}%` }} />
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-slate-500">
                      Booked {inr(s.booked)} on this month's approved orders (registrations + admissions), {inr(s.unrealised)} still due.
                      Admissions: {inr(s.receivedBefore)} received before this month, {inr(s.admissionRealised)} this month.
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-600">
                    <b>{count}</b> {leadMeta ? 'lead(s)' : 'order(s)'}
                  </p>
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={leadMeta ? 'Search name, phone, lead ID…' : 'Search student, mobile, course…'}
                      className="h-9 pl-9 text-sm"
                    />
                  </div>
                </div>

                {leadMeta ? (
                  !leads.length ? (
                    <p className="py-10 text-center text-sm text-slate-400">No leads</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <Table className="min-w-[1000px]">
                        <TableHeader>
                          <TableRow className="bg-slate-50">
                            <TableHead className="whitespace-nowrap text-xs">Lead ID</TableHead>
                            <TableHead className="text-xs">Lead</TableHead>
                            <TableHead className="text-xs">Phone / Email</TableHead>
                            <TableHead className="text-xs">City / State</TableHead>
                            <TableHead className="text-xs">Source</TableHead>
                            <TableHead className="whitespace-nowrap text-xs">Moved to {leadMeta.stage}</TableHead>
                            <TableHead className="text-xs">Moved by</TableHead>
                            <TableHead className="whitespace-nowrap text-xs">Current stage</TableHead>
                            <TableHead className="text-xs">Assigned to</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {leads.map((l) => (
                            <TableRow key={l.id}>
                              <TableCell className="whitespace-nowrap align-top text-sm font-medium text-slate-700">
                                {l.leadId ? `#${l.leadId}` : '—'}
                              </TableCell>
                              <TableCell className="align-top text-sm font-medium text-slate-800">{l.name || '—'}</TableCell>
                              <TableCell className="align-top text-sm text-slate-700">
                                <div className="whitespace-nowrap">{l.phone || '—'}</div>
                                {l.email && <div className="text-xs text-slate-500">{l.email}</div>}
                              </TableCell>
                              <TableCell className="align-top text-sm text-slate-700">
                                {[l.city, l.state].filter(Boolean).join(', ') || '—'}
                              </TableCell>
                              <TableCell className="align-top text-xs capitalize text-slate-600">{l.source || '—'}</TableCell>
                              <TableCell className="whitespace-nowrap align-top text-sm text-slate-700">{dayTime(l.stageDate)}</TableCell>
                              <TableCell className="align-top text-sm text-slate-700">{l.movedBy || '—'}</TableCell>
                              <TableCell className="align-top">
                                <span
                                  className={cn(
                                    'inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
                                    l.currentStage === leadMeta.stage
                                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                      : 'bg-slate-50 text-slate-600 ring-slate-200',
                                  )}
                                >
                                  {l.currentStage || '—'}
                                </span>
                              </TableCell>
                              <TableCell className="align-top text-sm text-slate-700">{l.assignedTo || '—'}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )
                ) : !orders.length ? (
                  <p className="py-10 text-center text-sm text-slate-400">No orders</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <Table className="min-w-[900px]">
                      <TableHeader>
                        <TableRow className="bg-slate-50">
                          <TableHead className="text-xs">Student</TableHead>
                          <TableHead className="text-xs">Course</TableHead>
                          <TableHead className="text-xs">Counsellor</TableHead>
                          {columns.map((c) => (
                            <TableHead key={c.key} className="whitespace-nowrap text-right text-xs">
                              {c.label}
                            </TableHead>
                          ))}
                          <TableHead className="text-xs">Payment</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((o) => (
                          <TableRow key={`${o.kind}-${o.orderId}`}>
                            <TableCell className="align-top">
                              <div className="font-medium text-slate-800">{o.studentName || '—'}</div>
                              <div className="text-xs text-slate-500">
                                {[o.mobile, o.leadId ? `Lead #${o.leadId}` : ''].filter(Boolean).join(' · ')}
                              </div>
                            </TableCell>
                            <TableCell className="align-top text-sm text-slate-700">{o.courseName || '—'}</TableCell>
                            <TableCell className="align-top text-sm text-slate-700">{o.counsellorName || '—'}</TableCell>
                            {columns.map((c) => (
                              <TableCell key={c.key} className="whitespace-nowrap text-right align-top text-sm tabular-nums">
                                {c.render(o)}
                              </TableCell>
                            ))}
                            <TableCell className="align-top text-xs text-slate-600">{o.paymentStatus || '—'}</TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="bg-slate-50 font-semibold">
                          <TableCell colSpan={3}>Total</TableCell>
                          {columns.map((c) => (
                            <TableCell key={c.key} className="whitespace-nowrap text-right text-sm tabular-nums">
                              {c.total !== undefined ? inr(c.total) : ''}
                            </TableCell>
                          ))}
                          <TableCell />
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Part({
  label,
  value,
  target,
  tone,
  strong,
}: {
  label: string;
  value: number;
  target: number;
  tone: 'emerald' | 'violet' | 'sky' | 'orange';
  strong?: boolean;
}) {
  const dot = { emerald: 'bg-emerald-500', violet: 'bg-violet-500', sky: 'bg-sky-500', orange: 'bg-orange-500' }[tone];
  return (
    <div className={cn('rounded-lg border bg-white p-3', strong ? 'border-orange-200' : 'border-slate-200')}>
      <div className="flex items-center gap-1.5 text-xs text-slate-500">
        <span className={cn('h-2 w-2 rounded-full', dot)} />
        {label}
      </div>
      <div className={cn('mt-1 text-base tabular-nums', strong ? 'font-bold text-orange-600' : 'font-semibold text-slate-800')}>
        {inr(value)}
      </div>
      <div className="text-xs text-slate-500">{target > 0 ? `${((value / target) * 100).toFixed(2)}% of target` : 'No target'}</div>
    </div>
  );
}
