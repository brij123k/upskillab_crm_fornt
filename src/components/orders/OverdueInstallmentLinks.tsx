import { useState } from 'react';
import { AlertTriangle, Copy, ExternalLink, Loader2, MessageCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { postDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { extractApiError } from '@/lib/orderPayments';

export interface InstallmentWithLink {
  installmentNo: number;
  dueDate: string;
  amount: number;
  isPaid: boolean;
  paidVia?: string;
  failureReason?: string;
  paymentLinkUrl?: string;
  paymentLinkStatus?: string;
  paymentLinkExpiresAt?: string;
}

export interface SubscriptionDocWithLinks {
  _id: string;
  studentName?: string;
  mobile?: string;
  email?: string;
  installments: InstallmentWithLink[];
}

const inr = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/** Unpaid installments whose due date has passed. */
export const overdueInstallments = (doc?: SubscriptionDocWithLinks | null) =>
  (doc?.installments || []).filter((i) => !i.isPaid && new Date(i.dueDate).getTime() < Date.now());

const isOpen = (i: InstallmentWithLink) =>
  !!i.paymentLinkUrl &&
  i.paymentLinkStatus === 'created' &&
  (!i.paymentLinkExpiresAt || new Date(i.paymentLinkExpiresAt).getTime() > Date.now());

const messageFor = (doc: SubscriptionDocWithLinks, inst: InstallmentWithLink, url: string) =>
  `Hi ${doc.studentName || ''},\n\n` +
  `Your installment ${inst.installmentNo} of ${inr(inst.amount)} was due on ${day(inst.dueDate)} and is still pending. ` +
  `Please complete it using this secure Razorpay payment link:\n${url}\n\nTeam Upskillab`;

/**
 * Overdue installments of one Razorpay subscription with a one-time payment
 * link the employee can create and share (copy / WhatsApp).
 */
export function OverdueInstallmentLinks({
  doc,
  onChanged,
}: {
  doc: SubscriptionDocWithLinks;
  onChanged?: () => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  // Links created in this session (shown before the parent reloads).
  const [fresh, setFresh] = useState<Record<number, string>>({});
  const overdue = overdueInstallments(doc);
  if (!overdue.length) return null;

  const phone = String(doc.mobile || '').replace(/\D/g, '').slice(-10);

  const getLink = async (inst: InstallmentWithLink, regenerate = false) => {
    try {
      setBusy(inst.installmentNo);
      const res: any = await postDataHandlerWithToken(
        ApiConfig.installmentPaymentLink(doc._id, inst.installmentNo),
        regenerate ? { regenerate: true } : {},
        true,
      );
      const url = res?.paymentLinkUrl || res?.data?.paymentLinkUrl;
      if (!url) throw new Error('Razorpay did not return a link');
      setFresh((f) => ({ ...f, [inst.installmentNo]: url }));
      try {
        await navigator.clipboard.writeText(url);
        toast({ title: 'Payment link ready', description: 'Link copied — share it with the student. Razorpay also sent it by SMS / email.' });
      } catch {
        toast({ title: 'Payment link ready', description: 'Share the link below with the student.' });
      }
      onChanged?.();
    } catch (error: any) {
      toast({ title: 'Could not create the payment link', description: extractApiError(error, 'Razorpay error').message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Copied!', description: `${what} copied.` });
    } catch {
      toast({ title: 'Could not copy', description: 'Select the text and copy it manually.', variant: 'destructive' });
    }
  };

  return (
    <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-3">
      <p className="text-sm font-medium text-red-700 flex items-center gap-1.5">
        <AlertTriangle className="h-4 w-4" /> Overdue installments — share a payment link
      </p>
      {overdue.map((inst) => {
        const url = fresh[inst.installmentNo] || (isOpen(inst) ? inst.paymentLinkUrl : undefined);
        const loading = busy === inst.installmentNo;
        return (
          <div key={inst.installmentNo} className="rounded-lg bg-white border border-red-100 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                <span className="font-medium">#{inst.installmentNo}</span> · {inr(inst.amount)} · due {day(inst.dueDate)}
                {inst.failureReason && <span className="text-xs text-red-600"> · {inst.failureReason}</span>}
              </span>
              {!url ? (
                <Button size="sm" className="rounded-lg bg-orange-600 hover:bg-orange-700 text-white" disabled={loading} onClick={() => getLink(inst)}>
                  {loading && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  Get payment link
                </Button>
              ) : (
                <Button size="sm" variant="ghost" className="rounded-lg text-xs text-slate-500" disabled={loading} title="Cancel this link and make a new one" onClick={() => getLink(inst, true)}>
                  {loading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-1 h-3 w-3" />}
                  New link
                </Button>
              )}
            </div>
            {url && (
              <>
                <div className="flex items-center gap-2">
                  <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="flex-1 font-mono text-xs rounded-lg border border-slate-200 px-2 py-1.5 bg-slate-50" />
                  <Button size="sm" variant="outline" className="rounded-lg" title="Open link" onClick={() => window.open(url, '_blank')}>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Button size="sm" className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => copy(url, 'Payment link')}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy link
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => copy(messageFor(doc, inst, url), 'Message with link')}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Message
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-lg text-green-700"
                    disabled={phone.length !== 10}
                    onClick={() => window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(messageFor(doc, inst, url))}`, '_blank')}
                  >
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" /> WhatsApp
                  </Button>
                </div>
                {inst.paymentLinkExpiresAt && !fresh[inst.installmentNo] && (
                  <p className="text-[11px] text-slate-400">Link valid till {day(inst.paymentLinkExpiresAt)}.</p>
                )}
              </>
            )}
          </div>
        );
      })}
      <p className="text-[11px] text-slate-500">
        Once paid, the installment is marked paid and the amount is added to the order automatically. If autopay collects it first, the link is cancelled.
      </p>
    </div>
  );
}
