import { useCallback, useEffect, useRef, useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LeadHistoryModal } from '@/components/modal/LeadHistory';
import { OrderDetailsDialog } from '@/components/orders/OrderDetailsDialog';
import { getDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';

export interface OrderLeadRef {
  leadId?: number | string | null;
  studentName?: string;
  orderId?: string;
  courseName?: string;
  mobile?: string;
}

/**
 * The lead's full history (calls, stage changes, order steps), opened from an order
 * (MOM 2026-12-19, point 11/15: click the student name on an order).
 */
export function OrderLeadHistory({ order, onClose }: { order: OrderLeadRef | null; onClose: () => void }) {
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewOrder, setViewOrder] = useState<string | null>(null);
  const leadId = order?.leadId ? String(order.leadId) : '';
  // the parent may pass a new function every render; only react to a new order
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const load = useCallback(async () => {
    if (!leadId) return;
    try {
      setLoading(true);
      const res = await getDataHandlerWithToken(ApiConfig.leadHistory(leadId), null, null, true);
      // same order as the Leads page timeline
      setHistory(Array.isArray(res) ? res : []);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.response?.data?.message || 'Could not load the lead history',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    if (!order) return;
    if (!leadId) {
      toast({
        title: 'No lead linked',
        description: 'This order was punched before orders were linked to leads, so there is no lead history to show.',
      });
      closeRef.current();
      return;
    }
    setHistory([]);
    load();
  }, [order, leadId, load]);

  return (
    <>
      <LeadHistoryModal
        open={!!order && !!leadId}
        onOpenChange={(o) => !o && onClose()}
        leadHistory={history}
        loadingHistory={loading}
        selectedLeadName={order?.studentName ? `${order.studentName} (lead #${leadId})` : `lead #${leadId}`}
        onRefresh={load}
        details={
          order?.orderId ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 bg-orange-50/60 px-4 py-3">
              <div className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">{order.studentName}</span>
                {order.courseName ? <> · {order.courseName}</> : null}
                {order.mobile ? <span className="text-slate-500"> · {order.mobile}</span> : null}
              </div>
              <Button size="sm" variant="outline" className="h-8 rounded-lg text-xs" onClick={() => setViewOrder(order.orderId!)}>
                <ShoppingCart className="mr-1 h-3.5 w-3.5" /> View this order
              </Button>
            </div>
          ) : undefined
        }
      />
      <OrderDetailsDialog orderId={viewOrder} open={!!viewOrder} onOpenChange={(v) => !v && setViewOrder(null)} />
    </>
  );
}

export default OrderLeadHistory;
