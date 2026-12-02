import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Download, Loader2 } from 'lucide-react';
import { Letterhead, Sheet } from '@/components/letters/Letterhead';
import { buildLetterPdf, downloadBlob } from '@/lib/letterPdf';
import logo from '@/assets/logo.png';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { errMsg, fmtDate, hrApi } from '@/lib/hrApi';

const money = (n?: number) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nz = (n?: number) => Math.round(Number(n) || 0) !== 0;

/**
 * Payslip (same information as the client's salary slip, new Upskillab
 * design). Rows / columns / sections whose values are all 0 are not shown.
 */
export function PayslipDocument({ slip }: { slip: any }) {
  const e = slip.employee || {};
  const earnings = (slip.earnings || []).filter((l: any) => nz(l.amount) || nz(l.arrear));
  const deductions = (slip.deductions || []).filter((l: any) => nz(l.amount));
  const employer = (slip.employerContributions || []).filter((l: any) => nz(l.amount));
  const statutory = (slip.otherStatutory || []).filter((l: any) => nz(l.projected) || nz(l.ytd) || nz(l.balance));
  const showRef = earnings.some((l: any) => nz(l.reference) && l.reference !== l.amount);
  const showArrear = earnings.some((l: any) => nz(l.arrear));
  const t = slip.totals || {};

  const info: [string, any][] = [
    ['Employee ID', e.code],
    ['Employee Name', e.name],
    ['Designation', e.designation],
    ['Department', e.department],
    ['Date of Birth', e.dateOfBirth ? fmtDate(e.dateOfBirth) : null],
    ['Date of Joining', e.dateOfJoining ? fmtDate(e.dateOfJoining) : null],
    ['Bank Name', e.bankName],
    ['Bank A/C No.', e.accountMasked],
    ['PAN No.', e.pan],
    ['PF A/c No.', e.pfNumber],
    ['PF UAN', e.uan],
    ['ESI No.', e.esiNumber],
    ['Days / Paid Days / LOP', `${slip.days?.daysInMonth ?? '-'} / ${slip.days?.payableDays ?? '-'} / ${slip.days?.lopDays ?? 0}`],
  ];
  const infoShown = info.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '');

  return (
    <div id="payslip-print" className="payslip mx-auto w-full max-w-[860px] bg-white text-[13px] text-slate-800">
      {/* header band */}
      <div className="flex items-center justify-between gap-4 rounded-t-2xl bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-5 text-white">
        <div className="flex items-center gap-3">
          <img src={logo} alt="Upskillab" className="h-12 w-12 rounded-xl bg-white p-1" />
          <div>
            <p className="text-xl font-bold tracking-tight">{slip.company?.name || 'Upskillab'}</p>
            {slip.company?.address && <p className="text-xs text-orange-50">{slip.company.address}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.2em] text-orange-100">Salary Slip</p>
          <p className="text-lg font-semibold">{slip.monthLabel}</p>
          <p className="text-[11px] text-orange-100">{slip.payslipNumber}</p>
        </div>
      </div>

      <div className="space-y-5 rounded-b-2xl border border-t-0 border-slate-200 px-6 py-5">
        {/* employee details */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl bg-orange-50/50 p-4 sm:grid-cols-3">
          {infoShown.map(([k, v]) => (
            <div key={k}>
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">{k}</p>
              <p className="font-medium text-slate-900">{v}</p>
            </div>
          ))}
        </div>

        {/* earnings & deductions */}
        <div className="grid gap-4 md:grid-cols-[1.35fr_1fr]">
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Earnings</th>
                  {showRef && <th className="px-3 py-2 text-right font-semibold">Reference</th>}
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  {showArrear && <th className="px-3 py-2 text-right font-semibold">Arrear</th>}
                  <th className="px-3 py-2 text-right font-semibold">Year to Date</th>
                </tr>
              </thead>
              <tbody>
                {earnings.map((l: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{l.name}</td>
                    {showRef && <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{nz(l.reference) ? money(l.reference) : ''}</td>}
                    <td className="px-3 py-1.5 text-right tabular-nums">{nz(l.amount) ? money(l.amount) : ''}</td>
                    {showArrear && <td className="px-3 py-1.5 text-right tabular-nums">{nz(l.arrear) ? money(l.arrear) : ''}</td>}
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{money(l.ytd)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-orange-50/60 font-semibold">
                <tr className="border-t border-slate-200">
                  <td className="px-3 py-2">Gross Earnings</td>
                  {showRef && <td className="px-3 py-2 text-right tabular-nums text-slate-500">{money(t.referenceGross)}</td>}
                  <td className="px-3 py-2 text-right tabular-nums">{money((t.gross || 0) - (t.arrears || 0))}</td>
                  {showArrear && <td className="px-3 py-2 text-right tabular-nums">{money(t.arrears)}</td>}
                  <td className="px-3 py-2 text-right tabular-nums">{money(t.grossYtd)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Deductions</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  <th className="px-3 py-2 text-right font-semibold">Year to Date</th>
                </tr>
              </thead>
              <tbody>
                {deductions.length === 0 && (
                  <tr><td colSpan={3} className="px-3 py-3 text-center text-xs text-slate-400">No deductions</td></tr>
                )}
                {deductions.map((l: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{l.name}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(l.amount)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{money(l.ytd)}</td>
                  </tr>
                ))}
              </tbody>
              {deductions.length > 0 && (
                <tfoot className="bg-orange-50/60 font-semibold">
                  <tr className="border-t border-slate-200">
                    <td className="px-3 py-2">Gross Deductions</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(t.deductions)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(t.deductionsYtd)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* net pay */}
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">Net Pay (Gross Earnings − Gross Deductions)</p>
            <p className="text-2xl font-bold text-emerald-700">₹ {money(t.net)}</p>
          </div>
          <div className="sm:max-w-[55%] sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Net Pay in Words</p>
            <p className="font-medium text-slate-800">{slip.netPayInWords}</p>
          </div>
        </div>

        {/* employer contribution + CTC */}
        {employer.length > 0 && (
          <div className="grid gap-4 md:grid-cols-[1.35fr_1fr]">
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Employer Contribution</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                    <th className="px-3 py-2 text-right font-semibold">Year to Date</th>
                  </tr>
                </thead>
                <tbody>
                  {employer.map((l: any, i: number) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-3 py-1.5">{l.name}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money(l.amount)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{money(l.ytd)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-orange-50/60 font-semibold">
                  <tr className="border-t border-slate-200">
                    <td className="px-3 py-2">Sub Total</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(t.employer)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(t.employerYtd)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="flex flex-col justify-center rounded-xl border border-orange-200 bg-orange-50/60 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-orange-700">Total CTC (Gross Earnings + Employer Contribution)</p>
              <p className="text-2xl font-bold text-orange-700">₹ {money(t.totalCtc)}</p>
            </div>
          </div>
        )}

        {/* other statutory */}
        {statutory.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Other Statutory Deductions</th>
                  <th className="px-3 py-2 text-right font-semibold">Projected (year)</th>
                  <th className="px-3 py-2 text-right font-semibold">Year to Date</th>
                  <th className="px-3 py-2 text-right font-semibold">Balance</th>
                </tr>
              </thead>
              <tbody>
                {statutory.map((l: any, i: number) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{l.name}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(l.projected)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(l.ytd)}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money(l.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-3 text-[11px] text-slate-400">
          <span>This is a computer-generated payslip and does not require a signature.</span>
          <span>
            {slip.payment?.paidAt ? `Paid ${fmtDate(slip.payment.paidAt)}${slip.payment.reference ? ` · Ref ${slip.payment.reference}` : ''} · ` : ''}
            Generated {fmtDate(slip.generatedAt)}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Shrinks its content (if needed) so it fits the 640 x 860 letterhead body. */
function FitToBody({ children, height = 860, width = 640 }: { children: ReactNode; height?: number; width?: number }) {
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const fit = () => {
      const h = el.scrollHeight;
      setScale(h > height ? Math.max(0.6, height / h) : 1);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [height]);
  return (
    <div style={{ width, height, overflow: 'hidden' }}>
      <div ref={inner} style={{ width: width / scale, transform: `scale(${scale})`, transformOrigin: '0 0' }}>{children}</div>
    </div>
  );
}

/** The payslip on the Upskillab letterhead (same design as the offer / relieving letters). */
export function LetterheadPayslip({ slip }: { slip: any }) {
  const e = slip.employee || {};
  const earnings = (slip.earnings || []).filter((l: any) => nz(l.amount) || nz(l.arrear));
  const deductions = (slip.deductions || []).filter((l: any) => nz(l.amount));
  const employer = (slip.employerContributions || []).filter((l: any) => nz(l.amount));
  const showArrear = earnings.some((l: any) => nz(l.arrear));
  const t = slip.totals || {};
  const info: [string, any][] = [
    ['Employee ID', e.code],
    ['Employee Name', e.name],
    ['Designation', e.designation],
    ['Department', e.department],
    ['Date of Joining', e.dateOfJoining ? fmtDate(e.dateOfJoining) : null],
    ['PAN No.', e.pan],
    ['Bank Name', e.bankName],
    ['Bank A/C No.', e.accountMasked],
    ['PF UAN', e.uan],
    ['PF A/c No.', e.pfNumber],
    ['ESI No.', e.esiNumber],
    ['Days / Paid / LOP', `${slip.days?.daysInMonth ?? '-'} / ${slip.days?.payableDays ?? '-'} / ${slip.days?.lopDays ?? 0}`],
  ];
  const shown = info.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '');
  return (
    <FitToBody>
      <div className="lh-slip">
        <p className="ttl">SALARY SLIP</p>
        <p className="sub">{slip.monthLabel}{slip.payslipNumber ? ` · ${slip.payslipNumber}` : ''}</p>
        <div className="info">
          {shown.map(([k, v]) => (
            <div key={k}><b>{k}</b>{v}</div>
          ))}
        </div>
        <div className="cols">
          <table>
            <thead>
              <tr><th>Earnings</th><th className="n">Amount</th>{showArrear && <th className="n">Arrear</th>}<th className="n">YTD</th></tr>
            </thead>
            <tbody>
              {earnings.map((l: any, i: number) => (
                <tr key={i}>
                  <td>{l.name}</td>
                  <td className="n">{nz(l.amount) ? money(l.amount) : ''}</td>
                  {showArrear && <td className="n">{nz(l.arrear) ? money(l.arrear) : ''}</td>}
                  <td className="n">{money(l.ytd)}</td>
                </tr>
              ))}
              <tr className="total">
                <td>Gross Earnings</td>
                <td className="n">{money((t.gross || 0) - (t.arrears || 0))}</td>
                {showArrear && <td className="n">{money(t.arrears)}</td>}
                <td className="n">{money(t.grossYtd)}</td>
              </tr>
            </tbody>
          </table>
          <table>
            <thead>
              <tr><th>Deductions</th><th className="n">Amount</th><th className="n">YTD</th></tr>
            </thead>
            <tbody>
              {deductions.length === 0 && <tr><td colSpan={3} style={{ textAlign: 'center', color: '#8a847b' }}>No deductions</td></tr>}
              {deductions.map((l: any, i: number) => (
                <tr key={i}><td>{l.name}</td><td className="n">{money(l.amount)}</td><td className="n">{money(l.ytd)}</td></tr>
              ))}
              {deductions.length > 0 && (
                <tr className="total"><td>Gross Deductions</td><td className="n">{money(t.deductions)}</td><td className="n">{money(t.deductionsYtd)}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="net">
          <div>
            <b style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: '.05em', color: '#15803d' }}>Net Pay</b>
            <div className="amt">₹ {money(t.net)}</div>
          </div>
          <div className="words"><b style={{ fontSize: 9, textTransform: 'uppercase', color: '#8a847b' }}>In words</b><div>{slip.netPayInWords}</div></div>
        </div>
        {employer.length > 0 && (
          <div className="cols">
            <table>
              <thead><tr><th>Employer Contribution</th><th className="n">Amount</th><th className="n">YTD</th></tr></thead>
              <tbody>
                {employer.map((l: any, i: number) => (
                  <tr key={i}><td>{l.name}</td><td className="n">{money(l.amount)}</td><td className="n">{money(l.ytd)}</td></tr>
                ))}
                <tr className="total"><td>Sub Total</td><td className="n">{money(t.employer)}</td><td className="n">{money(t.employerYtd)}</td></tr>
              </tbody>
            </table>
            <div style={{ padding: '9px 12px', border: '1px solid #fde0cc', background: '#fff7f1', borderRadius: 6 }}>
              <b style={{ fontSize: 9, textTransform: 'uppercase', color: '#c2410c' }}>Total CTC (month)</b>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#c2410c' }}>₹ {money(t.totalCtc)}</div>
            </div>
          </div>
        )}
        <div className="foot">
          <span>This is a computer-generated payslip and does not require a signature.</span>
          <span>
            {slip.payment?.paidAt ? `Paid ${fmtDate(slip.payment.paidAt)}${slip.payment.reference ? ` · Ref ${slip.payment.reference}` : ''}` : ''}
          </span>
        </div>
      </div>
    </FitToBody>
  );
}

/** Dialog that loads a payslip by entry id, on the letterhead, with Download PDF. */
export function PayslipDialog({ entryId, onClose }: { entryId: string | null; onClose: () => void }) {
  const [slip, setSlip] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!entryId) return;
    setSlip(null);
    setLoading(true);
    hrApi
      .get(`/payroll/payslips/${entryId}`)
      .then(setSlip)
      .catch((e) => {
        toast.error(errMsg(e, 'Could not load the payslip'));
        onClose();
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  const pageRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    if (!slip) return;
    setDownloading(true);
    try {
      const blob = await buildLetterPdf([pageRef.current]);
      downloadBlob(blob, `Payslip_${slip.employee?.code || ''}_${slip.month}.pdf`);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not create the PDF'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Dialog open={!!entryId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] overflow-y-auto sm:max-w-[920px]">
        <DialogHeader className="flex-row items-center justify-between gap-2 space-y-0 pr-8">
          <DialogTitle>{slip ? `${slip.employee?.name} – ${slip.monthLabel}` : 'Payslip'}</DialogTitle>
          {slip && (
            <Button size="sm" onClick={download} disabled={downloading} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
              {downloading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />} Download PDF
            </Button>
          )}
        </DialogHeader>
        {loading || !slip ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
        ) : (
          <div className="rounded-xl bg-[#eceae6] p-3 sm:p-5">
            <Sheet>
              <Letterhead ref={pageRef}>
                <LetterheadPayslip slip={slip} />
              </Letterhead>
            </Sheet>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
