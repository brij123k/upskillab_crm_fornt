import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, Loader2, Search, XCircle } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { OrderDetailsDialog } from '@/components/orders/OrderDetailsDialog';
import { OrderLeadHistory, OrderLeadRef } from '@/components/orders/OrderLeadHistory';
import { Avatar } from '@/components/reports/ReportUI';
import { APPROVAL_TONE, ApprovalStatus } from '@/lib/orderWorkflow';
import { PAYMENT_MODE_BADGE } from '@/lib/orderPayments';

/** Which number was clicked. */
export type DrillMetric =
  | 'registrations'
  | 'admissions'
  | 'booked'
  | 'pendingRealised'
  | 'realised'
  | 'subvention'
  | 'unrealised'
  | 'netRealised'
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
  /** order filters of the report (order type, payment mode, course) */
  filters?: Record<string, string>;
  /** the "Upskillab (Company)" row: orders punched in the company's name */
  company?: boolean;
}

type Sources = { lumpsum: number; loan: number; subscription: number; credit: number };

interface DrillOrder {
  orderId: string;
  counsellorName: string;
  studentName: string;
  email: string;
  mobile: string;
  courseName: string;
  courseDuration?: number | null;
  leadId: number | null;
  orderType: string;
  orderDate: string | null;
  registrationDate: string | null;
  admissionDate: string | null;
  finalFee: number;
  totalFee?: number;
  discount?: number;
  GSTAmount?: number;
  GSTPercentage?: number;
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
  pendingRealised: number;
  subvention: number;
  netRealised: number;
  approved: boolean;
  managerApproved?: boolean;
  adminApproved?: boolean;
  approvalStatus?: string;
  createdByName?: string;
  punchedFor?: string;
  paymentModes?: string[];
  sources?: Sources;
}

interface DrillSummary {
  registrations: number;
  admissions: number;
  target: number;
  booked: number;
  realised: number;
  admissionRealised: number;
  receivedBefore: number;
  unrealised: number;
  regRevenue: number;
  lastMonthRealised: number;
  pendingRealised: number;
  subvention: number;
  netRealised: number;
  achievementPct: number | null;
  realisedSources?: Sources;
  approvedOrders?: number;
  pendingOrders?: number;
}

interface DrillData {
  monthLabel: string;
  previousMonthLabel: string;
  orders: DrillOrder[];
  companyOrders?: DrillOrder[];
  summary: DrillSummary;
}

const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr = (v: number) => `₹${money.format(Math.round(v || 0))}`;
const day = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${Number(v).toFixed(2)}%`);
const r2 = (v: number) => Math.round(v * 100) / 100;

const KIND_LABEL: Record<DrillOrder['kind'], string> = {
  registration: 'Registration',
  admission: 'Admission',
  lastMonth: 'Last month adm.',
};
const KIND_TONE: Record<DrillOrder['kind'], string> = {
  registration: 'bg-violet-50 text-violet-700 ring-violet-200',
  admission: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  lastMonth: 'bg-sky-50 text-sky-700 ring-sky-200',
};

/** Which orders are behind each number, and what the dialog says about them. */
const METRICS: Record<Exclude<DrillMetric, 'achievementPct'>, { label: string; note: (prev: string) => string; pick: (o: DrillOrder) => boolean }> = {
  registrations: {
    label: 'Registrations (Reg)',
    note: () => 'registration orders of the month that are still registrations · approved and unapproved',
    pick: (o) => o.kind === 'registration',
  },
  admissions: {
    label: 'Admissions (Adm)',
    note: () => 'Admission Done orders of the month · approved and unapproved',
    pick: (o) => o.kind === 'admission',
  },
  booked: {
    label: 'Booked revenue',
    note: () => "full fee of this month's orders · approved and unapproved (rejected left out)",
    pick: (o) => o.booked > 0,
  },
  pendingRealised: {
    label: 'Realised revenue (pending approval)',
    note: () => 'money received on orders still waiting for manager / admin approval',
    pick: (o) => !o.approved && o.pendingRealised > 0,
  },
  lastMonthRealised: {
    label: 'Till date realised in last month',
    note: (prev) => `money received this month on approved ${prev} admissions`,
    pick: (o) => o.lastMonthRealised > 0,
  },
  realised: {
    label: 'Realised revenue (include subvention amount)',
    note: () => 'approved orders · lumpsum / registration receipts + loans at the full loan amount + subscription instalments',
    pick: (o) => o.realised > 0,
  },
  subvention: {
    label: 'Subvention amount',
    note: () => 'loan amount − disbursed amount on approved orders (not counted as unrealised)',
    pick: (o) => o.subvention > 0,
  },
  unrealised: {
    label: 'Unrealised revenue',
    note: () => "fee still to be received on this month's orders",
    pick: (o) => o.unrealised > 0,
  },
  netRealised: {
    label: 'Net realised',
    note: () => 'realised − subvention (loans at the disbursed amount) · approved orders',
    pick: (o) => o.netRealised > 0 || o.subvention > 0,
  },
};

type Col = { key: string; label: string; render: (o: DrillOrder) => React.ReactNode; total?: (list: DrillOrder[]) => number };

const sumOf = (k: keyof DrillOrder) => (list: DrillOrder[]) => list.reduce((s, o) => s + (Number(o[k]) || 0), 0);
const sourceText = (s?: Sources) =>
  s
    ? [
        s.lumpsum ? `Lumpsum ${inr(s.lumpsum)}` : '',
        s.loan ? `Loan ${inr(s.loan)}` : '',
        s.subscription ? `Subscription ${inr(s.subscription)}` : '',
        s.credit ? `Credit ${inr(s.credit)}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

/** The amount column(s) for the clicked number, next to the Orders-page columns. */
function metricColumns(metric: DrillMetric): Col[] {
  const kind: Col = {
    key: 'kind',
    label: 'Counted as',
    render: (o) => (
      <span className={cn('inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', KIND_TONE[o.kind])}>
        {KIND_LABEL[o.kind]}
      </span>
    ),
  };
  const amount = (key: keyof DrillOrder, label: string, tone = 'text-slate-900', extra?: (o: DrillOrder) => React.ReactNode): Col => ({
    key: String(key),
    label,
    render: (o) => (
      <div>
        <span className={cn('font-semibold tabular-nums', tone)}>{inr(Number(o[key]) || 0)}</span>
        {extra?.(o)}
      </div>
    ),
    total: sumOf(key),
  });
  const split = (o: DrillOrder) => {
    const t = sourceText(o.sources);
    return t ? <div className="text-[11px] text-slate-400">{t}</div> : null;
  };
  switch (metric) {
    case 'registrations':
      return [
        { key: 'regDate', label: 'Registration date', render: (o) => day(o.registrationDate) },
        amount('registrationAmount', 'Registration amount', 'text-violet-700'),
      ];
    case 'admissions':
      return [
        { key: 'admDate', label: 'Admission date', render: (o) => day(o.admissionDate) },
        amount('receivedBefore', 'Received earlier', 'text-slate-600'),
        {
          key: 'thisMonth',
          label: 'Received this month',
          render: (o) => (
            <div>
              <span className={cn('font-semibold tabular-nums', o.approved ? 'text-emerald-700' : 'text-sky-700')}>
                {inr(o.approved ? o.realised : o.pendingRealised)}
              </span>
              {!o.approved && <div className="text-[11px] text-sky-600">pending approval</div>}
            </div>
          ),
          total: (list) => list.reduce((s, o) => s + (o.approved ? o.realised : o.pendingRealised), 0),
        },
      ];
    case 'booked':
      return [kind, amount('booked', 'Booked', 'text-slate-900')];
    case 'pendingRealised':
      return [kind, amount('pendingRealised', 'Received (pending approval)', 'text-sky-700', split)];
    case 'lastMonthRealised':
      return [
        { key: 'admDate', label: 'Admission date', render: (o) => day(o.admissionDate) },
        amount('lastMonthRealised', 'Received this month', 'text-sky-700', split),
      ];
    case 'realised':
      return [kind, amount('realised', 'Realised (incl. subvention)', 'text-emerald-700', split)];
    case 'subvention':
      return [kind, amount('realised', 'Realised (incl. subvention)', 'text-slate-700', split), amount('subvention', 'Subvention', 'text-rose-600')];
    case 'unrealised':
      return [kind, amount('totalReceived', 'Received (all time)', 'text-slate-700'), amount('unrealised', 'Unrealised', 'text-amber-700')];
    case 'netRealised':
    case 'achievementPct':
      return [
        kind,
        amount('realised', 'Realised (incl. subvention)', 'text-slate-700', split),
        amount('subvention', 'Subvention', 'text-rose-600'),
        amount('netRealised', 'Net realised', 'text-orange-600'),
      ];
  }
}

const matches = (term: string, values: unknown[]) => !term || values.some((v) => String(v ?? '').toLowerCase().includes(term));

function StatusBadge({ status, approved }: { status: string; approved: boolean }) {
  if (!approved) return <Badge variant="outline" className="border-yellow-200 bg-yellow-50 text-yellow-700">Pending Approval</Badge>;
  switch (status) {
    case 'Fully Paid':
      return <Badge className="border-green-200 bg-green-100 text-green-700">Fully Paid</Badge>;
    case 'Partially Paid':
      return <Badge variant="outline" className="border-blue-200 bg-blue-100 text-blue-700">Partially Paid</Badge>;
    case 'Pending':
    case 'Pending Payment':
      return <Badge variant="outline" className="border-orange-200 bg-orange-100 text-orange-700">{status}</Badge>;
    case 'Loan Processing':
      return <Badge variant="outline" className="border-violet-200 bg-violet-100 text-violet-700">Loan Processing</Badge>;
    case 'Cancelled':
      return <Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-600">Cancelled</Badge>;
    default:
      return <Badge variant="outline">{status || '—'}</Badge>;
  }
}

/** Same columns as the Orders page table, plus the amount(s) behind the clicked number. */
function OrdersTable({
  orders,
  cols,
  onView,
  onHistory,
}: {
  orders: DrillOrder[];
  cols: Col[];
  onView: (id: string) => void;
  onHistory: (ref: OrderLeadRef) => void;
}) {
  const th = 'h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500';
  if (!orders.length) return <p className="py-10 text-center text-sm text-slate-400">No orders</p>;
  return (
    <>
      <OrderCards orders={orders} cols={cols} onView={onView} onHistory={onHistory} />
    <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
      <Table className="min-w-[1500px]">
        <TableHeader>
          <TableRow className="bg-slate-50">
            <TableHead className={th}>Order ID</TableHead>
            <TableHead className={cn(th, 'sticky left-0 z-10 bg-slate-50')}>Student</TableHead>
            <TableHead className={th}>Course</TableHead>
            <TableHead className={th}>Created By</TableHead>
            <TableHead className={th}>Amount</TableHead>
            {cols.map((c) => (
              <TableHead key={c.key} className={cn(th, 'bg-orange-50/60 text-orange-700')}>
                {c.label}
              </TableHead>
            ))}
            <TableHead className={th}>Payment Mode</TableHead>
            <TableHead className={th}>Status</TableHead>
            <TableHead className={th}>Approval</TableHead>
            <TableHead className={th}>Order Date</TableHead>
            <TableHead className={cn(th, 'text-right')}>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((o) => {
            const st = (o.approvalStatus || '') as ApprovalStatus;
            const managerDone = o.managerApproved ?? o.approved;
            const adminDone = o.adminApproved ?? o.approved;
            return (
              <TableRow
                key={`${o.kind}-${o.orderId}`}
                className="group cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50/50"
                onClick={() => onView(o.orderId)}
              >
                <TableCell className="whitespace-nowrap py-3">
                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                    #{o.orderId.slice(-8)}
                  </span>
                </TableCell>
                <TableCell className="sticky left-0 z-[1] bg-white group-hover:bg-slate-50">
                  <div className="flex w-[200px] items-center gap-2.5">
                    <Avatar name={o.studentName} className="h-8 w-8 shrink-0 text-[11px]" />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onHistory({ leadId: o.leadId, studentName: o.studentName, orderId: o.orderId, courseName: o.courseName, mobile: o.mobile });
                        }}
                        title={o.leadId ? `Open lead #${o.leadId} history` : o.studentName}
                        className="block max-w-full truncate whitespace-nowrap text-left text-sm font-semibold text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-4 hover:text-orange-600 hover:decoration-orange-400"
                      >
                        {o.studentName || '—'}
                      </button>
                      <div className="whitespace-nowrap text-[11px] text-slate-400">{o.mobile}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="w-[190px]">
                    <div className="truncate whitespace-nowrap text-sm font-medium text-slate-800" title={o.courseName}>
                      {o.courseName || '—'}
                    </div>
                    {o.courseDuration ? <div className="whitespace-nowrap text-xs text-slate-400">{o.courseDuration} days</div> : null}
                  </div>
                </TableCell>
                <TableCell>
                  {o.counsellorName ? (
                    <div className="flex w-[160px] items-center gap-2" title={o.counsellorName}>
                      <Avatar name={o.counsellorName} className="h-7 w-7 shrink-0 text-[10px]" />
                      <span className="truncate whitespace-nowrap text-sm font-medium text-slate-700">{o.counsellorName}</span>
                    </div>
                  ) : (
                    <span className="text-sm text-slate-400">—</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <div className="text-sm font-bold tabular-nums text-slate-900">{inr(o.finalFee)}</div>
                  {!!o.discount && !!o.totalFee && <div className="text-xs text-slate-400 line-through">{inr(o.totalFee)}</div>}
                  {!!o.GSTAmount && (
                    <div className="text-xs text-slate-400">
                      +GST{o.GSTPercentage ? ` ${o.GSTPercentage}%` : ''}: {inr(o.GSTAmount)}
                    </div>
                  )}
                </TableCell>
                {cols.map((c) => (
                  <TableCell key={c.key} className="whitespace-nowrap bg-orange-50/20 text-sm">
                    {c.render(o)}
                  </TableCell>
                ))}
                <TableCell>
                  <div className="flex w-[150px] flex-wrap gap-1">
                    {(o.paymentModes?.length ? o.paymentModes : ['—']).map((mode) => (
                      <span
                        key={mode}
                        className={cn('inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-medium', PAYMENT_MODE_BADGE[mode] || PAYMENT_MODE_BADGE.Mixed)}
                      >
                        {mode}
                      </span>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <StatusBadge status={o.paymentStatus} approved={!!adminDone} />
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    {o.orderType === 'Registration' && (
                      <span className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                        Registration · {inr(o.registrationAmount || 0)}
                      </span>
                    )}
                    {[
                      { label: 'Manager', done: !!managerDone },
                      { label: 'Admin', done: !!adminDone },
                    ].map((step) => (
                      <span
                        key={step.label}
                        className={cn(
                          'inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                          step.done ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200',
                        )}
                      >
                        {step.done ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {step.label} {step.done ? 'approved' : 'pending'}
                      </span>
                    ))}
                    {(st === 'Sent Back' || st === 'Rejected') && (
                      <span className={cn('inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset', APPROVAL_TONE[st])}>{st}</span>
                    )}
                    {o.createdByName && o.createdByName !== o.counsellorName && (
                      <span className="text-[11px] text-slate-500">Punched by {o.createdByName}</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm text-slate-600">{day(o.orderDate)}</TableCell>
                <TableCell className="text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onView(o.orderId);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-orange-50 hover:text-orange-600"
                    title="View order"
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </button>
                </TableCell>
              </TableRow>
            );
          })}
          <TableRow className="bg-slate-50 font-semibold">
            <TableCell colSpan={4} className="text-sm">
              Total · {orders.length} order{orders.length === 1 ? '' : 's'}
            </TableCell>
            <TableCell className="whitespace-nowrap text-sm tabular-nums">{inr(sumOf('finalFee')(orders))}</TableCell>
            {cols.map((c) => (
              <TableCell key={c.key} className="whitespace-nowrap bg-orange-50/40 text-sm tabular-nums">
                {c.total ? inr(c.total(orders)) : ''}
              </TableCell>
            ))}
            <TableCell colSpan={5} />
          </TableRow>
        </TableBody>
      </Table>
    </div>
    </>
  );
}

/** Phones / small tablets: one card per order with the same information as the table. */
function OrderCards({
  orders,
  cols,
  onView,
  onHistory,
}: {
  orders: DrillOrder[];
  cols: Col[];
  onView: (id: string) => void;
  onHistory: (ref: OrderLeadRef) => void;
}) {
  return (
    <div className="space-y-2.5 md:hidden">
      {orders.map((o) => {
        const st = (o.approvalStatus || '') as ApprovalStatus;
        const managerDone = o.managerApproved ?? o.approved;
        const adminDone = o.adminApproved ?? o.approved;
        return (
          <div
            key={`${o.kind}-${o.orderId}`}
            role="button"
            tabIndex={0}
            onClick={() => onView(o.orderId)}
            onKeyDown={(e) => e.key === 'Enter' && onView(o.orderId)}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm active:bg-slate-50"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={o.studentName} className="h-9 w-9 shrink-0 text-[11px]" />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onHistory({ leadId: o.leadId, studentName: o.studentName, orderId: o.orderId, courseName: o.courseName, mobile: o.mobile });
                    }}
                    className="block max-w-full truncate text-left text-sm font-semibold text-slate-900 underline decoration-slate-300 decoration-dotted underline-offset-4"
                  >
                    {o.studentName || '—'}
                  </button>
                  <div className="truncate text-[11px] text-slate-400">
                    {o.mobile} · <span className="font-mono">#{o.orderId.slice(-8)}</span>
                  </div>
                </div>
              </div>
              <span className={cn('shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset', KIND_TONE[o.kind])}>
                {KIND_LABEL[o.kind]}
              </span>
            </div>

            <div className="mt-2 truncate text-xs text-slate-600">
              {o.courseName || '—'}
              {o.counsellorName ? <span className="text-slate-400"> · {o.counsellorName}</span> : null}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Final fee</div>
                <div className="text-sm font-bold tabular-nums text-slate-900">{inr(o.finalFee)}</div>
                {!!o.GSTAmount && <div className="text-[10px] text-slate-400">incl. GST {o.GSTPercentage ? `${o.GSTPercentage}%` : ''}</div>}
              </div>
              {cols
                .filter((c) => c.key !== 'kind')
                .map((c) => (
                  <div key={c.key} className="min-w-0 break-words text-sm">
                    <div className="text-[10px] uppercase tracking-wide text-orange-600">{c.label}</div>
                    {c.render(o)}
                  </div>
                ))}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1">
              <StatusBadge status={o.paymentStatus} approved={!!adminDone} />
              {[
                { label: 'Manager', done: !!managerDone },
                { label: 'Admin', done: !!adminDone },
              ].map((step) => (
                <span
                  key={step.label}
                  className={cn(
                    'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                    step.done ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-700 ring-amber-200',
                  )}
                >
                  {step.done ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                  {step.label}
                </span>
              ))}
              {(st === 'Sent Back' || st === 'Rejected') && (
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset', APPROVAL_TONE[st])}>{st}</span>
              )}
              {(o.paymentModes || []).map((mode) => (
                <span key={mode} className={cn('rounded-lg border px-1.5 py-0.5 text-[10px] font-medium', PAYMENT_MODE_BADGE[mode] || PAYMENT_MODE_BADGE.Mixed)}>
                  {mode}
                </span>
              ))}
            </div>

            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>
                {day(o.orderDate)}
                {o.createdByName && o.createdByName !== o.counsellorName ? ` · punched by ${o.createdByName}` : ''}
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-orange-600">
                <Eye className="h-3.5 w-3.5" /> View
              </span>
            </div>
          </div>
        );
      })}

      <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3">
        <div className="mb-1 text-xs font-semibold text-slate-700">
          Total · {orders.length} order{orders.length === 1 ? '' : 's'}
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Final fee</div>
            <div className="font-semibold tabular-nums">{inr(sumOf('finalFee')(orders))}</div>
          </div>
          {cols
            .filter((c) => c.total)
            .map((c) => (
              <div key={c.key} className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-orange-600">{c.label}</div>
                <div className="font-semibold tabular-nums">{inr(c.total!(orders))}</div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

/** One line of the calculation: label ........ amount. */
function Line({ label, hint, value, sign, strong, tone }: { label: string; hint?: string; value: string; sign?: '+' | '−' | '=' | '÷'; strong?: boolean; tone?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1.5', strong && 'border-t border-slate-200 pt-2')}>
      <div className="min-w-0 break-words">
        <span className={cn('text-sm', strong ? 'font-semibold text-slate-900' : 'text-slate-700')}>
          {sign && <span className="mr-2 inline-block w-3 text-center font-mono text-slate-400">{sign}</span>}
          {label}
        </span>
        {hint && <div className={cn('text-xs text-slate-400', sign && 'ml-5')}>{hint}</div>}
      </div>
      <span className={cn('shrink-0 tabular-nums', strong ? 'text-sm font-bold sm:text-base' : 'text-sm font-semibold', tone || 'text-slate-900')}>{value}</span>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-700">{n}</span>
        <p className="text-sm font-semibold text-slate-800">{title}</p>
      </div>
      {children}
    </div>
  );
}

/** Achievement % explained step by step. */
function AchievementBreakdown({ s, prev, company }: { s: DrillSummary; prev: string; company?: boolean }) {
  const src = s.realisedSources || { lumpsum: s.realised, loan: 0, subscription: 0, credit: 0 };
  const loanDisbursed = Math.max(0, src.loan - s.subvention);
  const hasTarget = s.target > 0;
  const achieved = hasTarget ? r2((s.netRealised / s.target) * 100) : null;
  const needed = Math.max(0, s.target - s.netRealised);
  const bar = (v: number) => (hasTarget ? `${Math.min(100, Math.max(0, (v / s.target) * 100))}%` : '0%');
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 p-3 sm:p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-orange-700">Achievement</p>
        <div className="mt-1 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
          <span className="text-sm text-slate-700">
            Net Realised <b>{inr(s.netRealised)}</b> ÷ Target <b>{hasTarget ? inr(s.target) : '—'}</b> × 100 =
          </span>
          <b className="text-xl text-orange-600 sm:text-2xl">{hasTarget ? pct(achieved) : company ? 'No target (company)' : 'No target set'}</b>
        </div>
        {hasTarget && (
          <>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-white ring-1 ring-orange-100">
              <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: bar(s.netRealised) }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-600">
              {needed > 0 ? (
                <>
                  Still needed to reach the target: <b className="text-rose-600">{inr(needed)}</b>
                </>
              ) : (
                <b className="text-emerald-700">Target reached 🎉</b>
              )}
            </p>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Step n={1} title="Realised revenue (include subvention) — where it came from">
          <Line sign="+" label="Lumpsum / registration receipts" value={inr(src.lumpsum)} />
          <Line sign="+" label="Loans (full loan amount)" hint="counted once the loan is disbursed" value={inr(src.loan)} />
          <Line sign="+" label="Subscription instalments paid" value={inr(src.subscription)} />
          {src.credit > 0 && <Line sign="+" label="Credits paid" value={inr(src.credit)} />}
          <Line sign="=" label="Realised revenue (include subvention)" value={inr(s.realised)} strong tone="text-emerald-700" />
          <p className="mt-1 text-xs text-slate-400">Approved orders only{s.approvedOrders !== undefined ? ` · ${s.approvedOrders} order(s)` : ''}.</p>
        </Step>

        <Step n={2} title="The same realised revenue, by order type">
          <Line sign="+" label="This month's admissions" hint="received this month (registration paid in an earlier month left out)" value={inr(s.admissionRealised)} />
          <Line sign="+" label="Registrations of this month" value={inr(s.regRevenue)} />
          <Line sign="+" label={`Till date realised in last month (${prev})`} hint={`${prev} admissions, paid this month`} value={inr(s.lastMonthRealised)} />
          <Line sign="=" label="Realised revenue (include subvention)" value={inr(s.realised)} strong tone="text-emerald-700" />
        </Step>

        <Step n={3} title="Remove the subvention → Net realised">
          <Line label="Realised revenue (include subvention)" value={inr(s.realised)} />
          <Line sign="−" label="Subvention amount" hint={`loan amount ${inr(src.loan)} − disbursed ${inr(loanDisbursed)}`} value={inr(s.subvention)} tone="text-rose-600" />
          <Line sign="=" label="Net realised" hint="loans now count at the disbursed amount" value={inr(s.netRealised)} strong tone="text-orange-600" />
        </Step>

        <Step n={4} title="Achievement %">
          <Line label="Net realised" value={inr(s.netRealised)} />
          <Line sign="÷" label="Target" value={hasTarget ? inr(s.target) : '—'} />
          <Line sign="=" label="Achievement" value={hasTarget ? pct(achieved) : '–'} strong tone="text-orange-600" />
        </Step>
      </div>

      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3 sm:p-4">
        <p className="mb-1 text-sm font-semibold text-slate-700">Not counted in the achievement</p>
        <Line label="Realised revenue (pending approval)" hint={`counts once the order is approved${s.pendingOrders ? ` · ${s.pendingOrders} unapproved order(s)` : ''}`} value={inr(s.pendingRealised)} tone="text-sky-700" />
        <Line label="Unrealised revenue" hint="fee still to be received (subvention is not unrealised)" value={inr(s.unrealised)} tone="text-amber-700" />
        <Line label="Booked revenue" hint="full fee of this month's orders, approved and unapproved" value={inr(s.booked)} tone="text-slate-700" />
      </div>
    </div>
  );
}

/** Totals of a list (used for the company row, which has no server summary). */
function summarise(list: DrillOrder[], base?: DrillSummary): DrillSummary {
  const sum = (k: keyof DrillOrder) => list.reduce((s, o) => s + (Number(o[k]) || 0), 0);
  const src: Sources = { lumpsum: 0, loan: 0, subscription: 0, credit: 0 };
  for (const o of list) {
    if (!o.approved || !o.sources) continue;
    (Object.keys(src) as (keyof Sources)[]).forEach((k) => (src[k] += Number(o.sources?.[k]) || 0));
  }
  const realised = sum('realised');
  const regRevenue = sum('regRevenue');
  const lastMonthRealised = sum('lastMonthRealised');
  const netRealised = sum('netRealised');
  const target = base?.target || 0;
  return {
    registrations: list.filter((o) => o.kind === 'registration').length,
    admissions: list.filter((o) => o.kind === 'admission').length,
    target,
    booked: sum('booked'),
    realised,
    admissionRealised: realised - regRevenue - lastMonthRealised,
    receivedBefore: sum('receivedBefore'),
    unrealised: sum('unrealised'),
    regRevenue,
    lastMonthRealised,
    pendingRealised: sum('pendingRealised'),
    subvention: sum('subvention'),
    netRealised,
    achievementPct: target > 0 ? r2((netRealised / target) * 100) : null,
    realisedSources: src,
    approvedOrders: list.filter((o) => o.approved).length,
    pendingOrders: list.filter((o) => !o.approved).length,
  };
}

export function OrderReportDrilldown({ request, onClose }: { request: DrillRequest | null; onClose: () => void }) {
  const [data, setData] = useState<DrillData | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [viewOrderId, setViewOrderId] = useState<string | null>(null);
  const [historyRef, setHistoryRef] = useState<OrderLeadRef | null>(null);

  useEffect(() => {
    if (!request) return;
    setData(null);
    setSearch('');
    (async () => {
      try {
        setLoading(true);
        const params: Record<string, any> = { month: request.month, level: request.level, ...(request.filters || {}) };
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
  const isAchievement = metric === 'achievementPct';
  const meta = metric && !isAchievement ? METRICS[metric] : undefined;
  const term = search.trim().toLowerCase();
  const prev = data?.previousMonthLabel || 'last month';

  const source = useMemo(() => (data ? (request?.company ? data.companyOrders || [] : data.orders) : []), [data, request?.company]);
  const summary = useMemo(
    () => (data ? (request?.company ? summarise(source) : { ...summarise(source, data.summary), ...data.summary }) : null),
    [data, source, request?.company],
  );

  const orders = useMemo(() => {
    if (!metric) return [];
    const pick = isAchievement ? (o: DrillOrder) => o.approved && (o.netRealised > 0 || o.subvention > 0) : meta?.pick || (() => true);
    return source
      .filter(pick)
      .filter((o) => matches(term, [o.studentName, o.email, o.mobile, o.courseName, o.counsellorName, o.createdByName, o.leadId, o.orderId]));
  }, [source, metric, meta, isAchievement, term]);

  const cols = useMemo(() => {
    if (!metric) return [];
    const list = metricColumns(metric);
    const target = summary?.target || 0;
    if (isAchievement && target > 0) {
      list.push({ key: 'share', label: '% of target', render: (o) => pct(r2((o.netRealised / target) * 100)) });
    }
    return list;
  }, [metric, isAchievement, summary?.target]);

  const title = isAchievement ? 'Achievement % — how it is calculated' : meta?.label || '';

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-auto sm:max-h-[92vh] sm:w-[96vw] sm:rounded-2xl sm:max-w-[1400px]">
        <div className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className="shrink-0 border-b border-slate-100 px-4 py-3 pr-12 text-left sm:px-5 sm:py-4">
            <DialogTitle className="break-words text-base leading-snug sm:text-lg">
              {title} · {request?.title}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {data?.monthLabel || request?.month}
              {meta ? ` · ${meta.note(prev)}` : ''}
              {request?.company ? ' · punched in the company name' : ''}
              {request?.filters && Object.keys(request.filters).length ? ` · filtered: ${Object.values(request.filters).join(', ')}` : ''}
              <span className="hidden sm:inline">{' · click an order for its full details, or the student name for the lead history'}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4">
            {loading || !data || !summary ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-7 w-7 animate-spin text-orange-400" />
              </div>
            ) : (
              <>
                {isAchievement && <AchievementBreakdown s={summary} prev={prev} company={request?.company} />}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-600">
                    {isAchievement ? (
                      <>
                        <b>Orders behind the net realised</b> · {orders.length} approved order(s)
                      </>
                    ) : (
                      <>
                        <b>{orders.length}</b> order(s)
                      </>
                    )}
                  </p>
                  <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search student, mobile, course, order ID…"
                      className="h-9 pl-9 text-sm"
                    />
                  </div>
                </div>

                <OrdersTable orders={orders} cols={cols} onView={setViewOrderId} onHistory={setHistoryRef} />
              </>
            )}
          </div>
        </div>
      </DialogContent>
      <OrderDetailsDialog orderId={viewOrderId} open={!!viewOrderId} onOpenChange={(o) => !o && setViewOrderId(null)} />
      <OrderLeadHistory order={historyRef} onClose={() => setHistoryRef(null)} />
    </Dialog>
  );
}
