import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import ApiConfig from '@/config/apiConfig';
import { patchTokenDataHandler } from '@/config/services';
import { extractApiError } from '@/lib/orderPayments';
import { refreshOrderWorkflow } from '@/lib/orderWorkflow';

export type DecisionAction = 'reject' | 'send_back';

interface Props {
  order: { _id: string; studentName?: string } | null;
  action: DecisionAction;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}

/** Reject / Send back for correction – remarks are mandatory and go to the counsellor. */
export function OrderDecisionDialog({ order, action, open, onOpenChange, onDone }: Props) {
  const { toast } = useToast();
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const isReject = action === 'reject';

  const submit = async () => {
    if (!order) return;
    if (remarks.trim().length < 3) {
      toast({ title: 'Remarks required', description: 'Tell the counsellor what is wrong or what to correct.', variant: 'destructive' });
      return;
    }
    try {
      setSaving(true);
      const url = isReject ? ApiConfig.rejectOrder(order._id) : ApiConfig.sendBackOrder(order._id);
      await patchTokenDataHandler(url, { remarks: remarks.trim() }, true);
      toast({
        title: isReject ? 'Order rejected' : 'Sent back for correction',
        description: 'The counsellor has been notified with your remarks.',
      });
      setRemarks('');
      onOpenChange(false);
      refreshOrderWorkflow();
      onDone?.();
    } catch (e: any) {
      const { message } = extractApiError(e, 'Could not save the decision');
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isReject ? 'Reject order' : 'Send back for correction'}</DialogTitle>
          <DialogDescription>
            {order?.studentName ? `${order.studentName} – ` : ''}
            {isReject
              ? 'The order will be marked Rejected. The counsellor can still correct and resubmit it.'
              : 'The order goes back to the counsellor to correct and resubmit.'}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          rows={4}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder={isReject ? 'Reason for rejection (visible to the counsellor)…' : 'What needs to be corrected? (visible to the counsellor)…'}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={saving}
            className={isReject ? 'bg-rose-600 hover:bg-rose-700' : 'bg-orange-600 hover:bg-orange-700'}
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isReject ? 'Reject order' : 'Send back'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default OrderDecisionDialog;
