import { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { postDataHandlerWithToken } from '@/config/services';

export interface BreakupLine {
  key: string;
  name: string;
  percent?: number;
  monthly: number;
  annual: number;
  note?: string;
  /** Employer contribution that is part of the CTC (employer PF). */
  inCtc?: boolean;
}

/** pf = PF on actual Basic · pf_capped = PF on the capped Basic · tds = no PF, TDS instead · none */
export type PfCategory = 'pf' | 'pf_capped' | 'tds' | 'none';

export interface SalaryBreakup {
  annualCtc: number;
  monthlyCtc: number;
  earnings: BreakupLine[];
  grossMonthly: number;
  grossAnnual: number;
  deductions: BreakupLine[];
  totalDeductionsMonthly: number;
  totalDeductionsAnnual: number;
  netMonthly: number;
  netAnnual: number;
  employerContributions: BreakupLine[];
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptState: string | null;
  rulesVersion: number;
  pfWageMonthly?: number;
  tdsAuto?: boolean;
  /** Set by the server from the resulting Basic (structures made before this have none). */
  pfCategory?: PfCategory;
  employerPfInCtc?: boolean;
  tdsBasis?: 'basic' | 'gross';
  basicMonthly?: number;
  totalCtcMonthly?: number;
  totalCtcAnnual?: number;
  categoryNote?: string;
  /** % split used for this preview (template / company / custom). */
  components?: SalaryComponent[];
  componentsCustomized?: boolean;
}

export interface SalaryComponent {
  key: string;
  name: string;
  percent: number;
  pfEligible?: boolean;
  balancing?: boolean;
}

export const splitTotal = (list?: SalaryComponent[] | null) =>
  Math.round((list || []).reduce((s, c) => s + (Number(c.percent) || 0), 0) * 100) / 100;

export interface SalaryInput {
  annualCtc: number;
  ptState?: string;
  pfApplicable?: boolean;
  esiApplicable?: boolean | 'auto';
  tdsMonthly?: number;
  otherDeductions?: { name: string; amount: number }[];
  insuranceAnnual?: number;
  templateId?: string;
  /** Per-employee % split – overrides the template for this employee only. */
  customComponents?: SalaryComponent[];
}

/**
 * Lets HR change the % split for one employee after choosing a template.
 * `value` null = use the template / company split (`base`).
 */
export function ComponentSplitEditor({
  base,
  value,
  onChange,
}: {
  base?: SalaryComponent[] | null;
  value: SalaryComponent[] | null;
  onChange: (v: SalaryComponent[] | null) => void;
}) {
  const lastBase = useRef<SalaryComponent[] | null>(null);
  if (!value && base?.length) lastBase.current = base;
  const source = value || lastBase.current;
  const total = splitTotal(value);
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <Checkbox
          checked={!!value}
          disabled={!source?.length}
          onCheckedChange={(v) => onChange(v === true && lastBase.current ? lastBase.current.map((c) => ({ ...c })) : null)}
        />
        Change salary split for this employee only
      </label>
      {!value ? (
        <p className="text-[11px] text-slate-500">{source?.length ? 'Using the template / company split. Tick to adjust the % for this employee – the template itself is not changed.' : 'Enter the CTC to load the split.'}</p>
      ) : (
        <>
          <div className="space-y-1.5">
            {value.map((c, i) => (
              <div key={c.key} className="flex items-center gap-2">
                <span className="flex-1 truncate text-xs text-slate-700" title={c.name}>{c.name}</span>
                <div className="relative w-20">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    className="h-8 pr-5 text-right text-xs"
                    value={c.percent}
                    onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, percent: e.target.value === '' ? 0 : Number(e.target.value) } : x)))}
                  />
                  <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">%</span>
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
            <span className={cn('font-semibold', total === 100 ? 'text-emerald-700' : 'text-red-600')}>Total {total}%{total !== 100 && ' (must be 100%)'}</span>
            <button type="button" className="flex items-center gap-1 text-slate-500 hover:text-orange-600" onClick={() => onChange(null)}>
              <RotateCcw className="h-3 w-3" /> Use template split
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export const inr = (n?: number | null) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** Live breakup from the server rules (debounced). */
export function useCtcPreview(input: SalaryInput | null) {
  const [data, setData] = useState<SalaryBreakup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const key = JSON.stringify(input);

  useEffect(() => {
    if (!input || !(Number(input.annualCtc) > 0)) {
      setData(null);
      setError('');
      return;
    }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res: any = await postDataHandlerWithToken(ApiConfig.payrollPreview, input, true);
        if (id === seq.current) {
          setData(res);
          setError('');
        }
      } catch (e: any) {
        if (id === seq.current) setError(e?.message || 'Could not calculate the breakup');
      } finally {
        if (id === seq.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data, loading, error };
}

const CATEGORY_LABEL: Record<PfCategory, { label: string; cls: string }> = {
  pf: { label: 'PF on actual Basic', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  pf_capped: { label: 'PF capped Basic', cls: 'bg-violet-50 text-violet-700 border-violet-200' },
  tds: { label: 'No PF · TDS on Basic', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  none: { label: 'No PF', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

type Tone = 'red' | 'muted' | 'bold' | 'green' | 'total';

function Row({ name, note, percent, monthly, annual, tone }: { name: string; note?: string; percent?: string; monthly: number; annual: number; tone?: Tone }) {
  const num = cn(
    'px-3 py-2 text-right tabular-nums',
    tone === 'red' && 'text-red-600',
    tone === 'muted' && 'text-slate-500',
    tone === 'green' && 'text-emerald-800',
  );
  return (
    <tr
      className={cn(
        'border-b border-slate-100',
        (tone === 'bold' || tone === 'total') && 'font-semibold text-slate-900',
        tone === 'total' && 'bg-orange-50/60',
        tone === 'green' && 'bg-emerald-50 font-bold',
      )}
    >
      <td className="px-3 py-2">
        <span className={cn(tone === 'green' ? 'text-emerald-800' : tone === 'red' ? 'text-slate-700' : '')}>{name}</span>
        {percent && <span className="ml-1.5 text-[11px] font-normal text-slate-400">({percent})</span>}
        {note && <p className="text-[11px] font-normal text-slate-400">{note}</p>}
      </td>
      <td className={num}>{tone === 'red' ? `− ${inr(monthly)}` : inr(monthly)}</td>
      <td className={num}>{tone === 'red' ? `− ${inr(annual)}` : inr(annual)}</td>
    </tr>
  );
}

/**
 * CTC breakup: components (% of gross) → Gross → Employer PF → Total CTC →
 * Employee PF / TDS / other deductions → Net take-home. Every amount comes
 * from the server (payroll-calc) – nothing is calculated here.
 */
export function CtcBreakdownTable({ breakup, loading, compact }: { breakup: SalaryBreakup | null; loading?: boolean; compact?: boolean }) {
  if (!breakup) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 py-8 text-sm text-slate-400">
        {loading ? <Loader2 className="h-5 w-5 animate-spin text-orange-500" /> : 'Enter the annual CTC to see the salary breakup'}
      </div>
    );
  }
  const inCtc = breakup.employerPfInCtc === true;
  const ctcEmployer = breakup.employerContributions.filter((c) => inCtc && c.inCtc);
  const otherEmployer = breakup.employerContributions.filter((c) => !(inCtc && c.inCtc));
  const totalCtcMonthly = breakup.totalCtcMonthly ?? breakup.monthlyCtc;
  const totalCtcAnnual = breakup.totalCtcAnnual ?? totalCtcMonthly * 12;
  const category = breakup.pfCategory ? CATEGORY_LABEL[breakup.pfCategory] : null;
  const deductionName = (l: BreakupLine) => (l.key === 'pf' ? 'Employee PF Deduction' : l.name);

  return (
    <div className={cn('overflow-hidden rounded-xl border border-slate-200 bg-white', loading && 'opacity-60')}>
      {!compact && (
        <div className="grid grid-cols-1 divide-y divide-slate-100 border-b border-slate-200 bg-gradient-to-r from-orange-50 to-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            ['Annual CTC', breakup.annualCtc, 'text-emerald-700 text-xl'],
            ['Monthly CTC', breakup.monthlyCtc, 'text-slate-900 text-lg'],
            ['Monthly take-home', breakup.netMonthly, 'text-slate-900 text-lg'],
          ].map(([l, v, c]) => (
            <div key={l as string} className="px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">{l}</p>
              <p className={cn('font-bold tabular-nums', c as string)}>{inr(v as number)}</p>
            </div>
          ))}
        </div>
      )}
      {(category || breakup.categoryNote) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2 text-xs text-slate-600">
          {category && <span className={cn('rounded-full border px-2 py-0.5 text-[11px] font-semibold', category.cls)}>{category.label}</span>}
          {breakup.categoryNote && <span>{breakup.categoryNote}</span>}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 text-left font-semibold">Salary component</th>
              <th className="px-3 py-2 text-right font-semibold">Monthly</th>
              <th className="px-3 py-2 text-right font-semibold">Annual</th>
            </tr>
          </thead>
          <tbody>
            {breakup.earnings.map((l) => (
              <Row key={l.key} name={l.name} note={l.note} percent={l.percent !== undefined ? `${l.percent}%` : undefined} monthly={l.monthly} annual={l.annual} />
            ))}
            <Row name="Gross Salary" monthly={breakup.grossMonthly} annual={breakup.grossAnnual} tone="bold" />
            {ctcEmployer.map((l) => (
              <Row key={l.key} name={l.name} note={l.note} monthly={l.monthly} annual={l.annual} />
            ))}
            {inCtc && <Row name="Total CTC" monthly={totalCtcMonthly} annual={totalCtcAnnual} tone="total" />}
            {breakup.deductions.map((l) => (
              <Row key={l.key} name={deductionName(l)} note={l.note} monthly={l.monthly} annual={l.annual} tone="red" />
            ))}
            {breakup.deductions.length > 1 && (
              <Row name="Total deductions" monthly={breakup.totalDeductionsMonthly} annual={breakup.totalDeductionsAnnual} tone="red" />
            )}
            <Row name="Net Take-Home" monthly={breakup.netMonthly} annual={breakup.netAnnual} tone="green" />
            {otherEmployer.length > 0 && (
              <>
                <tr className="bg-slate-50">
                  <th colSpan={3} className="px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Employer contributions {inCtc ? 'paid on top of the CTC' : '(paid by company, not deducted)'}
                  </th>
                </tr>
                {otherEmployer.map((l) => (
                  <Row key={l.key} name={l.name} note={l.note} monthly={l.monthly} annual={l.annual} tone="muted" />
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      <p className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
        Rules v{breakup.rulesVersion}
        {inCtc ? ' · Components are % of gross · Employer PF included in CTC' : ' · Components are % of CTC'}
        {/* Professional Tax – hidden for now
        {breakup.ptState ? ` · PT: ${breakup.ptState}` : ' · No PT rule for this state'}
        */}
        {breakup.esiApplicable ? ' · ESI applies' : ' · ESI not applicable'}
      </p>
    </div>
  );
}
