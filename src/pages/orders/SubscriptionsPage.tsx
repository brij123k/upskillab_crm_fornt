import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, IndianRupee, Loader2, Receipt, RefreshCw, Repeat, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SearchableDropdown } from '@/components/ui/searchable-dropdown';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken } from '@/config/services';
import { hasPermission } from '@/utils/permissions';
import { extractApiError, formatDateShort, formatINR } from '@/lib/orderPayments';
import { RazorpaySubscriptionDialog } from '@/components/orders/RazorpaySubscriptionDialog';

type Tab = 'payments' | 'subscriptions';

interface PaymentRow {
  _id: string;
  orderId: string;
  gateway: string;
  subscriptionId: string;
  paymentId?: string;
  paymentType?: string;
  amount: number;
  installmentNo?: number;
  installmentDueDate?: string;
  receivedAt: string;
  studentName: string;
  mobile?: string;
  courseName?: string;
  counsellorName?: string;
}

interface SubscriptionRow {
  _id: string;
  orderId: string;
  gateway: string;
  subscriptionId: string;
  status: string;
  studentName: string;
  mobile?: string;
  installmentAmount: number;
  numberOfInstallments: number;
  paidInstallments: number;
  receivedAmount: number;
  nextDueDate?: string;
  overdueInstallments: number;
  courseName?: string;
  counsellorName?: string;
}

const STATUS_OPTIONS = ['CREATED', 'AUTHENTICATED', 'ACTIVE', 'PENDING', 'HALTED', 'COMPLETED', 'CANCELLED'];

const statusTone = (status?: string) => {
  const s = String(status || '').toUpperCase();
  if (['ACTIVE', 'AUTHENTICATED', 'COMPLETED'].includes(s)) return 'bg-emerald-100 text-emerald-700';
  if (['PENDING', 'HALTED', 'CANCELLED', 'EXPIRED', 'ON_HOLD'].includes(s)) return 'bg-red-100 text-red-700';
  return 'bg-amber-100 text-amber-700';
};

const dateTime = (v?: string) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

/**
 * Subscriptions page (admin + BD panels).
 * Admin / orders:read_all → every order; orders:create → only the user's own orders (enforced by the API).
 */
export function SubscriptionsPage({ panel = 'bd' }: { panel?: 'admin' | 'bd' }) {
  const permissions = JSON.parse(localStorage.getItem('permissions') || '[]');
  const isAdmin = panel === 'admin';
  const seesAll = isAdmin || hasPermission(permissions, 'orders', 'read_all');
  const canOpen = seesAll || hasPermission(permissions, 'orders', 'create');

  const [tab, setTab] = useState<Tab>('payments');
  const [filters, setFilters] = useState({
    search: '',
    gateway: 'all',
    counsellorId: 'all',
    fromDate: '',
    toDate: '',
    status: 'all',
    overdue: false,
  });
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const limit = 20;
  const [loading, setLoading] = useState(false);
  const [payments, setPayments] = useState<{ data: PaymentRow[]; total: number; totalAmount: number; totalPages: number }>({
    data: [], total: 0, totalAmount: 0, totalPages: 0,
  });
  const [subs, setSubs] = useState<{ data: SubscriptionRow[]; total: number; totalReceived: number; overdueSubscriptions: number; totalPages: number }>({
    data: [], total: 0, totalReceived: 0, overdueSubscriptions: 0, totalPages: 0,
  });
  const [counsellors, setCounsellors] = useState<{ _id: string; name: string }[]>([]);
  const [openOrder, setOpenOrder] = useState<{ _id: string; studentName?: string; Approved?: boolean } | null>(null);

  const setFilter = (key: keyof typeof filters, value: any) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  // Debounced search box
  useEffect(() => {
    const t = setTimeout(() => setFilter('search', searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    if (!canOpen) return;
    const params: Record<string, any> = { page, limit };
    if (filters.search) params.search = filters.search;
    if (filters.gateway !== 'all') params.gateway = filters.gateway;
    if (seesAll && filters.counsellorId !== 'all') params.counsellorId = filters.counsellorId;
    try {
      setLoading(true);
      if (tab === 'payments') {
        if (filters.fromDate) params.fromDate = filters.fromDate;
        if (filters.toDate) params.toDate = filters.toDate;
        const res: any = await getDataHandlerWithToken(ApiConfig.subscriptionReportPayments, params, null, true);
        const body = res?.data && !Array.isArray(res.data) ? res.data : res;
        setPayments({
          data: body?.data || [],
          total: body?.total || 0,
          totalAmount: body?.totalAmount || 0,
          totalPages: body?.totalPages || 0,
        });
      } else {
        if (filters.status !== 'all') params.status = filters.status;
        if (filters.overdue) params.overdue = 'true';
        const res: any = await getDataHandlerWithToken(ApiConfig.subscriptionReportSubscriptions, params, null, true);
        const body = res?.data && !Array.isArray(res.data) ? res.data : res;
        setSubs({
          data: body?.data || [],
          total: body?.total || 0,
          totalReceived: body?.totalReceived || 0,
          overdueSubscriptions: body?.overdueSubscriptions || 0,
          totalPages: body?.totalPages || 0,
        });
        // Creator list for the filter: taken from an unfiltered load so it keeps every name.
        if (seesAll && filters.counsellorId === 'all' && Array.isArray(body?.counsellors)) {
          setCounsellors(body.counsellors.filter((c: any) => c?._id));
        }
      }
    } catch (error: any) {
      toast({ title: 'Error', description: extractApiError(error, 'Failed to load subscriptions').message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [tab, page, filters, seesAll, canOpen]);

  useEffect(() => {
    void load();
  }, [load]);

  // Fill the creator filter on first open (the payments tab has no creator list of its own).
  useEffect(() => {
    if (!seesAll || !canOpen) return;
    getDataHandlerWithToken(ApiConfig.subscriptionReportSubscriptions, { page: 1, limit: 1 }, null, true)
      .then((res: any) => {
        const body = res?.data && !Array.isArray(res.data) ? res.data : res;
        if (Array.isArray(body?.counsellors)) setCounsellors(body.counsellors.filter((c: any) => c?._id));
      })
      .catch(() => {});
  }, [seesAll, canOpen]);

  if (!canOpen) {
    return (
      <div className="p-6">
        <Card className="p-8 text-center text-slate-500">You need the "Create Order" permission to see subscriptions.</Card>
      </div>
    );
  }

  const totalPages = tab === 'payments' ? payments.totalPages : subs.totalPages;

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-800 flex items-center gap-2">
            <Repeat className="h-6 w-6 text-orange-500" /> Subscriptions
          </h1>
          <p className="text-sm text-slate-500">
            {seesAll ? 'All orders' : 'Your orders only'} — every installment received through autopay.
          </p>
        </div>
        <Button variant="outline" className="rounded-xl" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn('mr-2 h-4 w-4', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl bg-slate-100 p-1">
        {([
          ['payments', 'Payments received'],
          ['subscriptions', 'Subscriptions'],
        ] as [Tab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => { setTab(id); setPage(1); }}
            className={cn('px-4 py-1.5 text-sm rounded-lg transition', tab === id ? 'bg-white shadow text-slate-900 font-medium' : 'text-slate-500')}
          >
            {label}
          </button>
        ))}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tab === 'payments' ? (
          <>
            <Card className="p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" /> Amount received</p><p className="text-2xl font-semibold text-emerald-600">{formatINR(payments.totalAmount)}</p></Card>
            <Card className="p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><Receipt className="h-3.5 w-3.5" /> Payments</p><p className="text-2xl font-semibold">{payments.total}</p></Card>
          </>
        ) : (
          <>
            <Card className="p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><Repeat className="h-3.5 w-3.5" /> Subscriptions</p><p className="text-2xl font-semibold">{subs.total}</p></Card>
            <Card className="p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><IndianRupee className="h-3.5 w-3.5" /> Received so far</p><p className="text-2xl font-semibold text-emerald-600">{formatINR(subs.totalReceived)}</p></Card>
            <Card className="p-4"><p className="text-xs text-slate-500 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> With overdue installments</p><p className="text-2xl font-semibold text-red-600">{subs.overdueSubscriptions}</p></Card>
          </>
        )}
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <Label className="text-xs text-slate-500">Search</Label>
            <div className="relative mt-1.5">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Student, mobile, email, course, creator…" className="pl-9 rounded-xl" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-slate-500">Gateway</Label>
            <Select value={filters.gateway} onValueChange={(v) => setFilter('gateway', v)}>
              <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All gateways</SelectItem>
                <SelectItem value="Razorpay">Razorpay</SelectItem>
                <SelectItem value="Cashfree">Cashfree</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {seesAll && (
            <div>
              <Label className="text-xs text-slate-500">Order created by</Label>
              <SearchableDropdown
                options={[{ value: 'all', label: 'Everyone' }, ...counsellors.map((c) => ({ value: String(c._id), label: c.name || '—' }))]}
                value={filters.counsellorId}
                onValueChange={(v) => setFilter('counsellorId', v || 'all')}
                placeholder="Everyone"
                searchPlaceholder="Search by name..."
                emptyMessage="No one found"
                className="mt-1.5"
              />
            </div>
          )}
          {tab === 'payments' ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-slate-500">From</Label>
                <Input type="date" value={filters.fromDate} onChange={(e) => setFilter('fromDate', e.target.value)} className="mt-1.5 rounded-xl" />
              </div>
              <div>
                <Label className="text-xs text-slate-500">To</Label>
                <Input type="date" value={filters.toDate} onChange={(e) => setFilter('toDate', e.target.value)} className="mt-1.5 rounded-xl" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-slate-500">Status</Label>
                <Select value={filters.status} onValueChange={(v) => setFilter('status', v)}>
                  <SelectTrigger className="mt-1.5 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {STATUS_OPTIONS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-600 mt-6">
                <input type="checkbox" checked={filters.overdue} onChange={(e) => setFilter('overdue', e.target.checked)} />
                Overdue only
              </label>
            </div>
          )}
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-x-auto">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : tab === 'payments' ? (
          <Table className="min-w-[1100px]">
            <TableHeader>
              <TableRow>
                <TableHead>Received on</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Installment</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Gateway / Method</TableHead>
                <TableHead>Payment ID</TableHead>
                <TableHead>Created by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!payments.data.length && (
                <TableRow><TableCell colSpan={8} className="text-center text-slate-500 py-10">No subscription payments received yet.</TableCell></TableRow>
              )}
              {payments.data.map((p) => (
                <TableRow key={p._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenOrder({ _id: p.orderId, studentName: p.studentName, Approved: true })}>
                  <TableCell className="whitespace-nowrap">{dateTime(p.receivedAt)}</TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-800">{p.studentName}</p>
                    <p className="text-xs text-slate-500">{p.mobile}</p>
                  </TableCell>
                  <TableCell className="text-sm">{p.courseName || '—'}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {p.installmentNo ? `#${p.installmentNo}` : '—'}
                    {p.installmentDueDate && <span className="text-xs text-slate-500"> · due {formatDateShort(p.installmentDueDate)}</span>}
                  </TableCell>
                  <TableCell className="text-right font-medium text-emerald-600 whitespace-nowrap">{formatINR(p.amount)}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    <Badge variant="outline">{p.gateway}</Badge>
                    {p.paymentType && <span className="text-xs text-slate-500 ml-1 uppercase">{p.paymentType}</span>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{p.paymentId || '—'}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{p.counsellorName || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Table className="min-w-[1100px]">
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead>Next due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!subs.data.length && (
                <TableRow><TableCell colSpan={8} className="text-center text-slate-500 py-10">No subscriptions found.</TableCell></TableRow>
              )}
              {subs.data.map((s) => (
                <TableRow key={s._id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenOrder({ _id: s.orderId, studentName: s.studentName, Approved: true })}>
                  <TableCell>
                    <p className="font-medium text-slate-800">{s.studentName}</p>
                    <p className="text-xs text-slate-500">{s.mobile}</p>
                  </TableCell>
                  <TableCell className="text-sm">{s.courseName || '—'}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{formatINR(s.installmentAmount)} × {s.numberOfInstallments}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {s.paidInstallments} / {s.numberOfInstallments}
                    {s.overdueInstallments > 0 && <span className="ml-2 text-xs text-red-600">{s.overdueInstallments} overdue</span>}
                  </TableCell>
                  <TableCell className="text-right font-medium text-emerald-600 whitespace-nowrap">{formatINR(s.receivedAmount)}</TableCell>
                  <TableCell className={cn('text-sm whitespace-nowrap', s.overdueInstallments > 0 && 'text-red-600')}>{s.nextDueDate ? formatDateShort(s.nextDueDate) : '—'}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="outline" className="mr-1">{s.gateway}</Badge>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full', statusTone(s.status))}>{s.status}</span>
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{s.counsellorName || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-sm text-slate-600">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}

      <RazorpaySubscriptionDialog
        order={openOrder}
        isAdmin={isAdmin}
        onClose={() => setOpenOrder(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}
