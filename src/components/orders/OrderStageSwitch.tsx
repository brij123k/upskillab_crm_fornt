import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { GraduationCap, Lock, UserPlus } from 'lucide-react';
import { LUMPSUM_PAYMENT_MODES, MONEY_EPSILON, formatINR, toMoney } from '@/lib/orderPayments';

export type OrderStage = 'Registration' | 'Admission';

export interface RegistrationInput {
  registrationAmount: number;
  /** yyyy-MM-dd */
  registrationDate: string;
  registrationMode: string;
}

/**
 * Registration / Admission tabs shown at the top of the payment section.
 * Registration = only the registration amount is taken now; Admission = full
 * payment structure (lumpsum / loan / subscription / credit = final fee).
 */
export function OrderStageSwitch({
  value,
  onChange,
  disabled,
  lockedReason,
}: {
  value: OrderStage;
  onChange: (stage: OrderStage) => void;
  disabled?: boolean;
  /** When set, the switch is fixed on its current value and this text explains why. */
  lockedReason?: string;
}) {
  const options: { stage: OrderStage; label: string; hint: string; icon: any }[] = [
    { stage: 'Registration', label: 'Registration', hint: 'Only the registration amount', icon: UserPlus },
    { stage: 'Admission', label: 'Admission', hint: 'Full payment plan', icon: GraduationCap },
  ];
  return (
    <div className="w-full space-y-1.5 sm:w-auto">
      {/* Two equal tabs: full width on phones, compact on larger screens */}
      <div role="tablist" className="grid w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-grid sm:w-auto">
        {options.map((o) => {
          const active = value === o.stage;
          const blocked = disabled || (!!lockedReason && !active);
          return (
            <button
              key={o.stage}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={blocked}
              onClick={() => !active && onChange(o.stage)}
              className={cn(
                'flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-2 text-left transition-colors sm:justify-start sm:px-4',
                active ? 'bg-white text-orange-700 shadow-sm ring-1 ring-orange-200' : 'text-slate-600 hover:text-slate-800',
                blocked && !active && 'cursor-not-allowed opacity-50',
              )}
            >
              <o.icon className={cn('h-4 w-4 shrink-0', active ? 'text-orange-600' : 'text-slate-400')} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{o.label}</span>
                <span className="hidden truncate text-[11px] font-normal text-slate-500 sm:block">{o.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
      {lockedReason && (
        <p className="flex items-start gap-1 text-xs text-slate-500">
          <Lock className="mt-0.5 h-3 w-3 shrink-0" /> <span>{lockedReason}</span>
        </p>
      )}
    </div>
  );
}

/** Registration amount, date and mode (Registration stage). */
export function RegistrationFields({
  value,
  onChange,
  finalFee,
  disabled,
  locked,
}: {
  value: RegistrationInput;
  onChange: (next: RegistrationInput) => void;
  finalFee: number;
  disabled?: boolean;
  /** Amount + date are frozen once the registration was punched (MOM 2026-12-19). */
  locked?: boolean;
}) {
  const balance = Math.max(0, toMoney(finalFee) - toMoney(value.registrationAmount));
  return (
    <div className="rounded-xl border border-orange-100 bg-orange-50/40 p-3 sm:p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        <div>
          <Label className="text-xs font-semibold uppercase text-slate-500">Registration amount *</Label>
          <Input
            type="number"
            min={0}
            value={value.registrationAmount || ''}
            onChange={(e) => onChange({ ...value, registrationAmount: toMoney(e.target.value) })}
            placeholder="e.g. 5000"
            disabled={disabled || locked}
            title={locked ? 'The registration amount is locked once punched' : undefined}
            className="mt-1.5 rounded-xl border-slate-200 bg-white"
          />
        </div>
        <div>
          <Label className="text-xs font-semibold uppercase text-slate-500">Registration date *</Label>
          <Input
            type="date"
            value={value.registrationDate}
            onChange={(e) => onChange({ ...value, registrationDate: e.target.value })}
            disabled={disabled || locked}
            className="mt-1.5 rounded-xl border-slate-200 bg-white"
          />
        </div>
        <div>
          <Label className="text-xs font-semibold uppercase text-slate-500">Payment mode</Label>
          <Select
            value={value.registrationMode || 'UPI'}
            onValueChange={(v) => onChange({ ...value, registrationMode: v })}
            disabled={disabled}
          >
            <SelectTrigger className="mt-1.5 rounded-xl bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LUMPSUM_PAYMENT_MODES.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-600">
        Balance of <span className="font-semibold">{formatINR(balance)}</span> is planned later: when you create the
        order again for this student (search the lead), it opens as the admission with this registration already in
        Lumpsum #1. The registration is approved by the manager and admin now, and the admission is approved again.
      </p>
    </div>
  );
}

/** Client checks for the Registration stage (the API re-checks). */
export function registrationErrors(value: RegistrationInput, finalFee: number): string[] {
  const errors: string[] = [];
  if (!(toMoney(finalFee) > 0)) errors.push('Final fee must be greater than 0');
  if (!(toMoney(value.registrationAmount) > 0)) errors.push('Registration amount must be greater than 0');
  else if (toMoney(value.registrationAmount) - toMoney(finalFee) > MONEY_EPSILON)
    errors.push(`Registration amount cannot be more than the final fee (${formatINR(finalFee)})`);
  if (!value.registrationDate) errors.push('Registration date is required');
  return errors;
}
