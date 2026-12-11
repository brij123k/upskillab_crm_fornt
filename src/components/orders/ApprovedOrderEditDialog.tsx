import { useEffect, useState } from 'react';
import { Loader2, Lock, PencilLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { patchTokenDataHandler } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { extractApiError } from '@/lib/orderPayments';

export interface ApprovedEditableOrder {
  _id: string;
  studentName?: string;
  fatherName?: string;
  dob?: string;
  education?: string;
  address?: string;
  city?: string;
  state?: string;
  mobile?: string;
  email?: string;
  remarks?: string;
  lms?: { status?: string } | null;
}

const FIELDS = ['studentName', 'fatherName', 'dob', 'education', 'address', 'city', 'state', 'mobile', 'email', 'remarks'] as const;
type Field = (typeof FIELDS)[number];

const toForm = (o: ApprovedEditableOrder | null): Record<Field, string> => {
  const form = {} as Record<Field, string>;
  for (const f of FIELDS) {
    const v: any = o?.[f];
    form[f] = f === 'dob' ? (v ? String(v).slice(0, 10) : '') : v ?? '';
  }
  return form;
};

/**
 * Restricted edit of an approved order: only the student's details. Fee,
 * course, dates, creator and payments stay locked (payments → Payments & Credits).
 * Email is locked once the student has an Upskillab LMS login.
 */
export function ApprovedOrderEditDialog({
  order,
  onClose,
  onSaved,
}: {
  order: ApprovedEditableOrder | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<Record<Field, string>>(toForm(null));
  const [saving, setSaving] = useState(false);
  const emailLocked = order?.lms?.status === 'sent';

  useEffect(() => setForm(toForm(order)), [order]);

  const set = (f: Field, v: string) => setForm((prev) => ({ ...prev, [f]: v }));

  const save = async () => {
    if (!order) return;
    const original = toForm(order);
    const changes: Record<string, any> = {};
    for (const f of FIELDS) {
      if (f === 'email' && emailLocked) continue;
      if (form[f].trim() !== String(original[f]).trim()) changes[f] = form[f].trim();
    }
    if (!Object.keys(changes).length) {
      onClose();
      return;
    }
    if (changes.studentName === '') {
      toast({ title: 'Student name is required', variant: 'destructive' });
      return;
    }
    try {
      setSaving(true);
      await patchTokenDataHandler(ApiConfig.updateOrder(order._id), changes, true);
      toast({ title: 'Order updated', description: `${Object.keys(changes).length} field(s) changed.` });
      onSaved();
      onClose();
    } catch (error: any) {
      toast({ title: 'Not saved', description: extractApiError(error, 'Failed to update the order').message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const field = (f: Field, label: string, type = 'text') => (
    <div>
      <Label className="text-xs text-slate-500">{label}</Label>
      <Input type={type} value={form[f]} onChange={(e) => set(f, e.target.value)} className="mt-1 rounded-lg" />
    </div>
  );

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="rounded-2xl max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PencilLine className="h-5 w-5 text-orange-500" /> Edit approved order
          </DialogTitle>
          <DialogDescription>Only the student's details can be changed after approval.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          {field('studentName', 'Student name *')}
          {field('fatherName', "Father's name")}
          {field('mobile', 'Mobile')}
          <div>
            <Label className="text-xs text-slate-500 flex items-center gap-1">
              Email {emailLocked && <Lock className="h-3 w-3" />}
            </Label>
            <Input
              type="email"
              value={form.email}
              disabled={emailLocked}
              onChange={(e) => set('email', e.target.value)}
              className="mt-1 rounded-lg"
            />
            {emailLocked && <p className="text-[11px] text-slate-400 mt-1">Locked: it is the student's Upskillab LMS login.</p>}
          </div>
          {field('dob', 'Date of birth', 'date')}
          {field('education', 'Education')}
          {field('city', 'City')}
          {field('state', 'State')}
          <div className="sm:col-span-2">{field('address', 'Address')}</div>
          <div className="sm:col-span-2">
            <Label className="text-xs text-slate-500">Remarks</Label>
            <Textarea value={form.remarks} onChange={(e) => set('remarks', e.target.value)} className="mt-1 rounded-lg" rows={2} />
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
          <p className="font-medium text-slate-700 flex items-center gap-1"><Lock className="h-3.5 w-3.5" /> Locked after approval</p>
          <p>Fee, discount, GST, course, order / deposit dates and the creator cannot be changed here.</p>
          <p>
            Payments go through <b>Payments &amp; Credits</b>. A subscription plan can be changed there only while the student has not set
            up autopay yet; Razorpay then sends a new link. Plans with autopay set up, payments or Cashfree links stay locked.
          </p>
          <p>Name / mobile / email changes are also updated on the subscription records.</p>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="rounded-xl" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white" onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
