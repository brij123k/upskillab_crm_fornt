import { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, Link2, Mail, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import type { SubscriptionEntry } from '@/lib/orderPayments';
import { getDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { OverdueInstallmentLinks, type SubscriptionDocWithLinks } from '@/components/orders/OverdueInstallmentLinks';

export interface AutopayLinkOrder {
  _id: string;
  studentName?: string;
  mobile?: string;
  email?: string;
  courseName?: string;
  subscriptions?: SubscriptionEntry[];
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

/** Plans of the order that have a Razorpay autopay link. */
export const autopayLinksOf = (order?: AutopayLinkOrder | null) =>
  (order?.subscriptions || []).filter((s) => !!s.authLink?.trim());

const messageFor = (order: AutopayLinkOrder, entry: SubscriptionEntry) =>
  `Hi ${order.studentName || ''},\n\n` +
  `Please set up autopay for your ${order.courseName ? `${order.courseName} ` : ''}installments ` +
  `(${inr(entry.installmentAmount)} × ${entry.numberOfInstallments} months) using this secure Razorpay link:\n` +
  `${entry.authLink}\n\n` +
  `Each installment will then be paid automatically on its due date.\n\nTeam Upskillab`;

const copy = async (text: string, what: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast({ title: 'Copied!', description: `${what} copied — paste it to the student.` });
  } catch {
    toast({ title: 'Could not copy', description: 'Select the link and copy it manually.', variant: 'destructive' });
  }
};

/** Copy / share the Razorpay autopay (mandate) link of an approved order with the student. */
export function AutopayLinkDialog({ order, onClose }: { order: AutopayLinkOrder | null; onClose: () => void }) {
  const entries = autopayLinksOf(order);
  // Razorpay records (installments) for the overdue payment links.
  const [docs, setDocs] = useState<(SubscriptionDocWithLinks & { orderSubscriptionEntryId?: string })[]>([]);
  const loadDocs = useCallback(async () => {
    if (!order?._id) return;
    try {
      const res: any = await getDataHandlerWithToken(ApiConfig.razorpaySubscriptions(order._id), null, null, true);
      setDocs(Array.isArray(res) ? res : res?.data || []);
    } catch {
      setDocs([]);
    }
  }, [order?._id]);
  useEffect(() => {
    setDocs([]);
    void loadDocs();
  }, [loadDocs]);
  const phone = String(order?.mobile || '').replace(/\D/g, '').slice(-10);

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-2xl max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-emerald-600" /> Autopay link
          </DialogTitle>
          <DialogDescription>
            Share this link with {order?.studentName || 'the student'} to set up autopay for the installments.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {order && entries.map((entry, i) => {
            const message = messageFor(order, entry);
            return (
              <div key={entry._id} className="rounded-xl border border-slate-200 p-3 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">
                    {entries.length > 1 ? `Plan #${i + 1} · ` : ''}{inr(entry.installmentAmount)} × {entry.numberOfInstallments}
                  </span>
                  {entry.status && <span className="text-xs text-slate-500">{entry.status}</span>}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={entry.authLink}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 font-mono text-xs rounded-lg border border-slate-200 px-2 py-2 bg-slate-50"
                  />
                  <Button size="sm" variant="outline" className="rounded-lg" title="Open link" onClick={() => window.open(entry.authLink, '_blank')}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => copy(entry.authLink!, 'Autopay link')}>
                    <Copy className="mr-2 h-4 w-4" /> Copy link
                  </Button>
                  <Button variant="outline" className="rounded-lg" onClick={() => copy(message, 'Message with link')}>
                    <Copy className="mr-2 h-4 w-4" /> Copy message
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-lg text-green-700"
                    disabled={phone.length !== 10}
                    title={phone.length === 10 ? 'Open WhatsApp with the message' : 'No valid mobile number on the order'}
                    onClick={() => window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(message)}`, '_blank')}
                  >
                    <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-lg"
                    disabled={!order.email}
                    onClick={() =>
                      window.open(
                        `mailto:${order.email}?subject=${encodeURIComponent('Set up autopay for your installments')}&body=${encodeURIComponent(message)}`,
                      )
                    }
                  >
                    <Mail className="mr-2 h-4 w-4" /> Email
                  </Button>
                </div>
                {(() => {
                  const doc = docs.find((d) => d.orderSubscriptionEntryId === entry._id);
                  return doc ? <OverdueInstallmentLinks doc={doc} onChanged={() => void loadDocs()} /> : null;
                })()}
              </div>
            );
          })}
          <p className="text-xs text-slate-400">Razorpay has also sent this link to the student's email / SMS.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
