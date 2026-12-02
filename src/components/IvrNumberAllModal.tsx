import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Phone, CheckCircle2, AlertTriangle, UserX, MinusCircle } from 'lucide-react';
import { getDataHandlerWithToken, postDataHandlerWithToken } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

interface DIDNumber {
  label: string;
  value: string;
  callerId: string;
  id: string;
}

interface Setting {
  callerId: string | null;
  did: string | null;
  alias: string | null;
  appliedAt: string | null;
  envFallback: string | null;
  totalUsers: number;
  ivrUsers: number; // IVR + active + not blocked
  skipped?: { notIvr: number; ivrNotActive: number; ivrBlocked: number; total: number };
}

interface Person {
  userId: string;
  name: string;
  number?: string;
  reason?: string;
}

interface ApplyResult {
  message: string;
  number: { id: string; did: string; alias: string };
  updated: number;
  failed: number;
  notOnSmartflo: number;
  skippedNotIvr: number;
  skippedNotActive?: number;
  skippedBlocked?: number;
  details: { updated: Person[]; failed: Person[]; notOnSmartflo: Person[] };
}

export function IvrNumberAllModal({ open, onOpenChange, onSuccess }: Props) {
  const [numbers, setNumbers] = useState<DIDNumber[]>([]);
  const [setting, setSetting] = useState<Setting | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<ApplyResult | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [nums, cur] = await Promise.all([
        getDataHandlerWithToken(ApiConfig.getMynumbers, null, null, true),
        getDataHandlerWithToken(ApiConfig.ivrNumberSetting, null, null, true),
      ]);
      setNumbers(Array.isArray(nums) ? nums : []);
      setSetting(cur || null);
      setSelected(cur?.callerId ? String(cur.callerId) : '');
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.response?.data?.message || 'Could not load IVR numbers from Smartflo',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setResult(null);
      setConfirming(false);
      load();
    }
  }, [open]);

  const chosen = numbers.find((n) => String(n.id) === selected);
  const skipped = setting?.skipped?.total ?? (setting ? Math.max(setting.totalUsers - setting.ivrUsers, 0) : 0);

  const apply = async () => {
    if (!selected) return;
    setApplying(true);
    try {
      const res: ApplyResult = await postDataHandlerWithToken(
        ApiConfig.ivrApplyNumberAll,
        { callerId: selected },
        true,
      );
      setResult(res);
      setConfirming(false);
      toast({
        title: res.updated > 0 ? 'Number applied' : 'Nothing updated',
        description: res.message,
        variant: res.updated > 0 ? undefined : 'destructive',
      });
      if (res.updated > 0) {
        onSuccess?.();
        const cur = await getDataHandlerWithToken(ApiConfig.ivrNumberSetting, null, null, true);
        setSetting(cur || null);
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.response?.data?.message || 'Failed to apply the number',
        variant: 'destructive',
      });
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !applying && onOpenChange(o)}>
      <DialogContent className="sm:max-w-[620px] rounded-2xl border-slate-200 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-slate-100">
          <DialogTitle className="text-xl font-bold text-slate-800">IVR Number for All Employees</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Pick one number. It is set on Smartflo for every IVR-registered employee and used for their
            click-to-call. Only active IVR employees are updated; non-IVR, inactive, probation,
            resigned and blocked users are skipped.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 max-h-[62vh] overflow-y-auto space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
            </div>
          ) : result ? (
            <ResultView result={result} />
          ) : (
            <>
              {/* Current state */}
              <div className="grid grid-cols-3 gap-3">
                <Stat label="Current number" value={setting?.did || (setting?.envFallback ? `${setting.envFallback} (default)` : 'Not set')} />
                <Stat label="Active IVR employees" value={String(setting?.ivrUsers ?? 0)} tone="green" />
                <Stat label="Will be skipped" value={String(skipped)} tone="slate" />
              </div>

              {setting?.skipped && skipped > 0 && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge variant="outline" className="rounded-full border-slate-200 text-slate-600">
                    No IVR: {setting.skipped.notIvr}
                  </Badge>
                  <Badge variant="outline" className="rounded-full border-slate-200 text-slate-600">
                    IVR but not active: {setting.skipped.ivrNotActive}
                  </Badge>
                  <Badge variant="outline" className="rounded-full border-slate-200 text-slate-600">
                    IVR but blocked: {setting.skipped.ivrBlocked}
                  </Badge>
                </div>
              )}

              {/* Number list */}
              <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                <h4 className="text-sm font-semibold text-slate-800 px-1 pb-1">Smartflo numbers</h4>
                {numbers.length === 0 && (
                  <div className="text-center py-6 text-sm text-slate-500">No numbers on the Smartflo account</div>
                )}
                {numbers.map((n) => {
                  const active = String(n.id) === selected;
                  const current = setting?.callerId && String(setting.callerId) === String(n.id);
                  return (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => {
                        setSelected(String(n.id));
                        setConfirming(false);
                      }}
                      disabled={applying}
                      className={cn(
                        'w-full flex items-center gap-3 p-2.5 rounded-lg border text-left transition-colors',
                        active ? 'border-orange-500 bg-orange-50' : 'border-transparent hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'h-4 w-4 rounded-full border flex items-center justify-center shrink-0',
                          active ? 'border-orange-500' : 'border-slate-300',
                        )}
                      >
                        {active && <span className="h-2 w-2 rounded-full bg-orange-500" />}
                      </span>
                      <Phone className="w-4 h-4 text-slate-400" />
                      <span className="font-medium text-slate-800 text-sm">{n.value}</span>
                      {n.label && <span className="text-xs text-slate-500">{n.label}</span>}
                      {current && (
                        <Badge className="ml-auto rounded-full bg-green-100 text-green-700 hover:bg-green-100 text-xs">
                          In use
                        </Badge>
                      )}
                    </button>
                  );
                })}
              </div>

              {confirming && chosen && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  This changes the outgoing number of <b>{setting?.ivrUsers ?? 0}</b> active IVR employee
                  {setting?.ivrUsers === 1 ? '' : 's'} to <b>{chosen.value}</b> on Smartflo and in the CRM.
                  Their numbers before this are replaced. Click <b>Confirm &amp; apply</b> to continue.
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-white">
          {result ? (
            <div className="flex gap-3 w-full sm:w-auto">
              <Button variant="outline" onClick={() => setResult(null)} className="rounded-lg border-slate-200">
                Back
              </Button>
              <Button onClick={() => onOpenChange(false)} className="rounded-lg bg-orange-500 hover:bg-orange-600 text-white">
                Done
              </Button>
            </div>
          ) : (
            <div className="flex gap-3 w-full sm:w-auto">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={applying} className="rounded-lg border-slate-200">
                Cancel
              </Button>
              <Button
                onClick={() => (confirming ? apply() : setConfirming(true))}
                disabled={!selected || applying || loading || (setting?.ivrUsers ?? 0) === 0}
                className="rounded-lg bg-orange-500 hover:bg-orange-600 text-white"
              >
                {applying ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Applying...
                  </>
                ) : confirming ? (
                  'Confirm & apply'
                ) : (
                  'Apply to all IVR employees'
                )}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value, tone = 'orange' }: { label: string; value: string; tone?: 'orange' | 'green' | 'slate' }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</div>
      <div
        className={cn(
          'mt-1 text-sm font-semibold truncate',
          tone === 'green' ? 'text-green-700' : tone === 'slate' ? 'text-slate-600' : 'text-orange-600',
        )}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}

function ResultView({ result }: { result: ApplyResult }) {
  const groups: { key: string; title: string; icon: any; cls: string; people: Person[]; count: number }[] = [
    { key: 'u', title: 'Updated', icon: CheckCircle2, cls: 'text-green-700', people: result.details.updated, count: result.updated },
    { key: 'f', title: 'Smartflo update failed', icon: AlertTriangle, cls: 'text-red-600', people: result.details.failed, count: result.failed },
    { key: 'n', title: 'IVR in CRM but not found on Smartflo', icon: UserX, cls: 'text-amber-700', people: result.details.notOnSmartflo, count: result.notOnSmartflo },
  ];
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 p-3 text-sm text-slate-700">
        Number <b>{result.number.did}</b>: {result.message}
      </div>
      {groups.map((g) =>
        g.count > 0 ? (
          <div key={g.key} className="rounded-xl border border-slate-200 p-3">
            <div className={cn('flex items-center gap-2 text-sm font-semibold', g.cls)}>
              <g.icon className="w-4 h-4" /> {g.title} ({g.count})
            </div>
            <ul className="mt-2 space-y-1 max-h-40 overflow-y-auto">
              {g.people.map((p) => (
                <li key={p.userId} className="text-xs text-slate-600 flex gap-2">
                  <span className="font-medium text-slate-800">{p.name}</span>
                  {p.number && <span>{p.number}</span>}
                  {p.reason && <span className="text-slate-500">· {p.reason}</span>}
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      <div className="flex items-start gap-2 text-xs text-slate-500">
        <MinusCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        <span>
          Skipped: {result.skippedNotIvr} without IVR
          {result.skippedNotActive != null && <>, {result.skippedNotActive} IVR but not active</>}
          {result.skippedBlocked != null && <>, {result.skippedBlocked} IVR but blocked</>}
        </span>
      </div>
    </div>
  );
}
