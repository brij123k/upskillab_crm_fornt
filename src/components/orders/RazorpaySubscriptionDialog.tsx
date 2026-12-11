import { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getDataHandlerWithToken, postDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { extractApiError, type OrderFinancials, type SubscriptionEntry } from '@/lib/orderPayments';
import { OverdueInstallmentLinks } from '@/components/orders/OverdueInstallmentLinks';

interface RazorpayInstallment {
  installmentNo: number;
  dueDate: string;
  amount: number;
  isPaid: boolean;
  paidAt?: string;
  failureReason?: string;
}

interface RazorpaySubscriptionDoc {
  _id: string;
  orderSubscriptionEntryId: string;
  subscriptionId: string;
  status: string;
  authLink?: string;
  nextChargeAt?: string;
  installments: RazorpayInstallment[];
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = (d?: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const statusTone = (status?: string) => {
  const s = String(status || '').toUpperCase();
  if (['ACTIVE', 'AUTHENTICATED', 'COMPLETED'].includes(s)) return 'bg-emerald-100 text-emerald-700';
  if (['PENDING', 'HALTED', 'CANCELLED', 'EXPIRED'].includes(s)) return 'bg-red-100 text-red-700';
  return 'bg-amber-100 text-amber-700';
};

/**
 * Razorpay autopay of an order's subscription plans: status, mandate link and
 * installment schedule. Admins can create (or retry) the Razorpay subscription.
 */
export function RazorpaySubscriptionDialog({
  order,
  isAdmin,
  onClose,
  onChanged,
  onOpenCashfree,
}: {
  order: { _id: string; studentName?: string; Approved?: boolean } | null;
  isAdmin: boolean;
  onClose: () => void;
  onChanged?: () => void;
  /** Legacy plans linked to Cashfree keep the old auth link dialog. */
  onOpenCashfree?: (sessionId: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [entries, setEntries] = useState<SubscriptionEntry[]>([]);
  const [docs, setDocs] = useState<RazorpaySubscriptionDoc[]>([]);

  const load = useCallback(async () => {
    if (!order) return;
    try {
      setLoading(true);
      const subsRes: any = await getDataHandlerWithToken(ApiConfig.razorpaySubscriptions(order._id), null, null, true);
      const list: any[] = Array.isArray(subsRes) ? subsRes : subsRes?.data || [];
      setDocs(list);
      // Order financials need team access; users with "all orders access" fall back to the Razorpay records.
      let fin: OrderFinancials | null = null;
      try {
        fin = await getDataHandlerWithToken(ApiConfig.getOrderFinancials(order._id), null, null, true);
      } catch {
        fin = null;
      }
      setEntries(
        fin?.subscriptions ||
          list.map((d: any) => ({
            _id: d.orderSubscriptionEntryId,
            gateway: 'Razorpay',
            authLink: d.authLink,
            status: d.status,
            installmentAmount: d.installmentAmount,
            numberOfInstallments: d.numberOfInstallments,
            totalReceived: (d.installments || []).filter((i: any) => i.isPaid).reduce((t: number, i: any) => t + Number(i.amount || 0), 0),
          })),
      );
    } catch (error: any) {
      toast({ title: 'Error', description: extractApiError(error, 'Failed to load the subscription').message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [order]);

  useEffect(() => {
    setEntries([]);
    setDocs([]);
    if (order) void load();
  }, [order, load]);

  const create = async () => {
    if (!order) return;
    try {
      setCreating(true);
      const res: any = await postDataHandlerWithToken(ApiConfig.razorpaySubscriptions(order._id), {}, true);
      const results: any[] = res?.results || res?.data?.results || [];
      const failed = results.filter(r => r.status === 'failed');
      const created = results.filter(r => r.status === 'created');
      if (failed.length || res?.ok === false) {
        toast({
          title: 'Razorpay subscription not created',
          description: failed.map(r => r.message).join('; ') || res?.message,
          variant: 'destructive',
        });
      } else {
        toast({
          title: created.length ? 'Razorpay autopay created' : 'Nothing to create',
          description: created.length ? 'Razorpay sent the mandate link to the student.' : res?.message || 'Every plan is already linked.',
        });
      }
      await load();
      onChanged?.();
    } catch (error: any) {
      toast({ title: 'Error', description: extractApiError(error, 'Failed to create the Razorpay subscription').message, variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const copy = (link: string) => {
    navigator.clipboard.writeText(link);
    toast({ title: 'Copied!', description: 'Autopay link copied — share it with the student.' });
  };

  const unlinked = entries.filter(e => !e.gatewaySubscriptionId && !e.cashfreeSubscriptionId);
  const now = Date.now();

  return (
    <Dialog open={!!order} onOpenChange={o => !o && !creating && onClose()}>
      <DialogContent className="rounded-2xl max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Subscription autopay</DialogTitle>
          <DialogDescription>
            {order?.studentName} — Razorpay charges each installment automatically once the student sets up the mandate.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
        ) : (
          <div className="space-y-4 py-2">
            {!entries.length && <p className="text-sm text-slate-500">This order has no subscription plan.</p>}
            {entries.map((entry, i) => {
              const doc = docs.find(d => d.orderSubscriptionEntryId === entry._id);
              const isRazorpay = entry.gateway === 'Razorpay' || !!doc;
              const link = doc?.authLink || entry.authLink;
              return (
                <div key={entry._id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-slate-800">
                      Plan #{i + 1} · {inr(entry.installmentAmount)} × {entry.numberOfInstallments}
                    </p>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{isRazorpay ? 'Razorpay' : entry.cashfreeSubscriptionId ? 'Cashfree' : 'Not linked'}</Badge>
                      {(doc?.status || entry.status) && (isRazorpay || entry.cashfreeSubscriptionId) && (
                        <span className={`text-xs px-2 py-0.5 rounded-full ${statusTone(doc?.status || entry.status)}`}>
                          {doc?.status || entry.status}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    Received {inr(entry.totalReceived || 0)} of {inr(entry.installmentAmount * entry.numberOfInstallments)}
                    {doc?.nextChargeAt ? ` · next charge ${day(doc.nextChargeAt)}` : ''}
                  </p>

                  {isRazorpay && link && (
                    <div className="flex items-center gap-2">
                      <input readOnly value={link} className="flex-1 font-mono text-xs rounded-lg border border-slate-200 px-2 py-1.5 bg-slate-50" />
                      <Button size="sm" variant="outline" className="rounded-lg" onClick={() => copy(link)}><Copy className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="outline" className="rounded-lg" onClick={() => window.open(link, '_blank')}><ExternalLink className="h-3.5 w-3.5" /></Button>
                    </div>
                  )}

                  {!isRazorpay && entry.cashfreeSubscriptionId && onOpenCashfree && (
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => onOpenCashfree(entry.cashfreeSubscriptionId!)}>
                      <ExternalLink className="mr-2 h-3.5 w-3.5" /> Open Cashfree auth link
                    </Button>
                  )}

                  {doc && <OverdueInstallmentLinks doc={doc as any} onChanged={() => void load()} />}

                  {doc?.installments?.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="text-slate-500">
                          <tr className="text-left">
                            <th className="py-1 pr-2">#</th><th className="pr-2">Due</th><th className="pr-2">Amount</th><th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {doc.installments.map(inst => {
                            const overdue = !inst.isPaid && new Date(inst.dueDate).getTime() < now;
                            return (
                              <tr key={inst.installmentNo} className="border-t border-slate-100">
                                <td className="py-1 pr-2">{inst.installmentNo}</td>
                                <td className="pr-2">{day(inst.dueDate)}</td>
                                <td className="pr-2">{inr(inst.amount)}</td>
                                <td className={inst.isPaid ? 'text-emerald-600' : overdue ? 'text-red-600' : 'text-slate-500'}>
                                  {inst.isPaid ? `Paid ${day(inst.paidAt)}${(inst as any).paidVia === 'payment_link' ? ' (link)' : ''}` : overdue ? `Overdue${inst.failureReason ? ` – ${inst.failureReason}` : ''}` : 'Upcoming'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => void load()} disabled={loading || creating}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          {isAdmin && order?.Approved && unlinked.length > 0 && (
            <Button onClick={create} disabled={creating || loading} className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl">
              {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create Razorpay autopay ({unlinked.length})
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
