import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Layers, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CtcBreakdownTable, useCtcPreview } from '@/components/payroll/CtcBreakdown';
import { Empty, Spinner, StatusPill } from '@/components/hr/HrUI';
import { errMsg, hrApi, inr } from '@/lib/hrApi';
import { cn } from '@/lib/utils';

const slug = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, '').trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'component';

/**
 * Salary structure templates – reusable CTC set-ups chosen when approving an
 * onboarding (or setting / revising a CTC). Values can still be changed after
 * a template is chosen.
 */
export function SalaryTemplatesTab({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/payroll/templates', { includeInactive: 'true' });
      setRows(Array.isArray(res) ? res : []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load salary structures'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (t: any) => {
    try {
      await hrApi.put(`/payroll/templates/${t._id}`, { isActive: !t.isActive });
      toast.success(t.isActive ? 'Template deactivated' : 'Template activated');
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not update'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-sm font-semibold text-slate-800">Salary structure templates</p>
          <p className="text-xs text-slate-500">Create templates once (e.g. “Sales Executive”, “Trainer”) and pick one when approving an onboarding. Everything can still be changed after choosing it.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">{loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}</Button>
          {canEdit && <Button size="sm" onClick={() => setEdit({})} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600"><Plus className="mr-1 h-4 w-4" /> New template</Button>}
        </div>
      </div>

      {loading && !rows.length ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text="No salary structure templates yet" icon={Layers} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => (
            <div key={t._id} className={cn('rounded-xl border bg-white p-4 shadow-sm', t.isActive ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{t.name}</p>
                  {t.description && <p className="text-xs text-slate-500">{t.description}</p>}
                </div>
                <StatusPill status={t.isActive ? 'active' : 'inactive'} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div><p className="text-slate-400">Default CTC</p><p className="font-semibold text-slate-800">{t.defaultAnnualCtc ? `${inr(t.defaultAnnualCtc)}/yr` : '—'}</p></div>
                <div><p className="text-slate-400">Employees</p><p className="font-semibold text-slate-800">{t.employees || 0}</p></div>
                <div><p className="text-slate-400">PF</p><p className="font-semibold text-slate-800">{t.pfApplicable ? 'Yes' : 'No (auto TDS)'}</p></div>
                <div><p className="text-slate-400">Insurance</p><p className="font-semibold text-slate-800">{t.insuranceAnnual ? `${inr(t.insuranceAnnual)}/yr` : '—'}</p></div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {(t.components?.length ? t.components : []).map((c: any) => (
                  <span key={c.key} className="rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] text-orange-700">{c.name} {c.percent}%</span>
                ))}
                {!t.components?.length && <span className="text-[11px] text-slate-400">Uses the company salary rules split</span>}
              </div>
              {canEdit && (
                <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
                  <Button size="sm" variant="ghost" className="h-8 rounded-lg" onClick={() => toggle(t)}>{t.isActive ? 'Deactivate' : 'Activate'}</Button>
                  <Button size="sm" variant="outline" className="h-8 rounded-lg" onClick={() => setEdit(t)}><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <TemplateDialog template={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />
    </div>
  );
}

function TemplateDialog({ template, onClose, onSaved }: { template: any; onClose: () => void; onSaved: () => void }) {
  const isNew = template && !template._id;
  const [form, setForm] = useState<any>(null);
  const [ownSplit, setOwnSplit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [companyRules, setCompanyRules] = useState<any[]>([]);

  useEffect(() => {
    if (!template) return;
    setForm({
      name: template.name || '',
      description: template.description || '',
      defaultAnnualCtc: template.defaultAnnualCtc ? String(template.defaultAnnualCtc) : '',
      pfApplicable: template.pfApplicable !== false,
      esiApplicable: template.esiApplicable || 'auto',
      insuranceAnnual: template.insuranceAnnual ? String(template.insuranceAnnual) : '',
      tdsMonthly: template.tdsMonthly ? String(template.tdsMonthly) : '',
      ptState: template.ptState || '',
      components: template.components?.length ? template.components.map((c: any) => ({ ...c })) : [],
    });
    setOwnSplit(!!template.components?.length);
    hrApi.get('/payroll/settings').then((s: any) => setCompanyRules(s?.components || [])).catch(() => setCompanyRules([]));
  }, [template]);

  const preview = useCtcPreview(
    form && Number(form.defaultAnnualCtc || 0) > 0 && (!ownSplit || template?._id)
      ? {
          annualCtc: Number(form.defaultAnnualCtc),
          pfApplicable: form.pfApplicable,
          esiApplicable: form.esiApplicable === 'auto' ? 'auto' : form.esiApplicable === 'true',
          tdsMonthly: Number(form.tdsMonthly) || 0,
          insuranceAnnual: Number(form.insuranceAnnual) || 0,
          // PT hidden for now: ptState: form.ptState || undefined,
          ...(ownSplit && template?._id ? { templateId: template._id } : {}),
        }
      : null,
  );

  if (!template || !form) return null;
  const total = Math.round(form.components.reduce((s: number, c: any) => s + (Number(c.percent) || 0), 0) * 100) / 100;
  const setComp = (i: number, patch: any) =>
    setForm((f: any) => ({ ...f, components: f.components.map((c: any, idx: number) => (idx === i ? { ...c, ...patch } : patch.balancing ? { ...c, balancing: false } : c)) }));

  const save = async () => {
    if (!form.name.trim()) return toast.error('Give the template a name');
    if (ownSplit && total !== 100) return toast.error(`Components must add up to 100% (now ${total}%)`);
    setBusy(true);
    const body = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      defaultAnnualCtc: Number(form.defaultAnnualCtc) || 0,
      pfApplicable: form.pfApplicable,
      esiApplicable: form.esiApplicable,
      insuranceAnnual: Number(form.insuranceAnnual) || 0,
      tdsMonthly: Number(form.tdsMonthly) || 0,
      // PT hidden for now: ptState: form.ptState.trim() || undefined,
      components: ownSplit ? form.components.map(({ _new, ...c }: any) => ({ ...c, percent: Number(c.percent) || 0 })) : [],
    };
    try {
      if (isNew) await hrApi.post('/payroll/templates', body);
      else await hrApi.put(`/payroll/templates/${template._id}`, body);
      toast.success(isNew ? 'Template created' : 'Template updated');
      onSaved();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not save the template'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!template} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-[980px]">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New salary structure template' : `Edit – ${template.name}`}</DialogTitle>
          <DialogDescription>Existing employees keep their approved structures; changes apply when the template is used next.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <div className="space-y-3">
            <div className="space-y-1"><Label className="text-xs">Template name *</Label><Input className="h-9" value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sales Executive" /></div>
            <div className="space-y-1"><Label className="text-xs">Description</Label><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label className="text-xs">Default annual CTC (₹)</Label><Input type="number" min={0} className="h-9" value={form.defaultAnnualCtc} onChange={(e) => setForm({ ...form, defaultAnnualCtc: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs">Insurance (₹/year) – optional</Label><Input type="number" min={0} className="h-9" value={form.insuranceAnnual} onChange={(e) => setForm({ ...form, insuranceAnnual: e.target.value })} /></div>
              <div className="space-y-1"><Label className="text-xs">Monthly TDS (₹)</Label><Input type="number" min={0} className="h-9" value={form.tdsMonthly} placeholder="Auto" onChange={(e) => setForm({ ...form, tdsMonthly: e.target.value })} /></div>
              {/* Professional Tax – hidden for now
              <div className="space-y-1"><Label className="text-xs">State (PT)</Label><Input className="h-9" value={form.ptState} placeholder="Employee's state" onChange={(e) => setForm({ ...form, ptState: e.target.value })} /></div>
              */}
              <div className="space-y-1">
                <Label className="text-xs">ESI</Label>
                <Select value={form.esiApplicable} onValueChange={(v) => setForm({ ...form, esiApplicable: v })}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="auto">Auto (by gross limit)</SelectItem><SelectItem value="true">Always</SelectItem><SelectItem value="false">Never</SelectItem></SelectContent>
                </Select>
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm"><Checkbox checked={form.pfApplicable} onCheckedChange={(v) => setForm({ ...form, pfApplicable: v === true })} /> Employer PF / PF opted</label>
            </div>
            {!form.pfApplicable && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">PF not opted – TDS (2% of gross by default, see Salary rules) is deducted automatically unless a monthly TDS is entered.</p>}

            <div className="rounded-lg border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <div><p className="text-sm font-medium text-slate-800">Own salary split</p><p className="text-[11px] text-slate-500">Off = company salary rules (% of gross salary)</p></div>
                <Switch
                  checked={ownSplit}
                  onCheckedChange={(v) => {
                    setOwnSplit(v);
                    if (v && !form.components.length) setForm((f: any) => ({ ...f, components: companyRules.map((c) => ({ ...c })) }));
                  }}
                />
              </div>
              {ownSplit && (
                <div className="mt-3 space-y-2">
                  {form.components.map((c: any, i: number) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <Input className="h-8 flex-1 text-xs" value={c.name} placeholder="Component" onChange={(e) => setComp(i, { name: e.target.value, ...(c._new ? { key: slug(e.target.value) } : {}) })} />
                      <Input type="number" className="h-8 w-16 text-xs" value={c.percent} onChange={(e) => setComp(i, { percent: e.target.value === '' ? '' : Number(e.target.value) })} />
                      <span className="text-xs text-slate-400">%</span>
                      <label title="PF eligible" className="flex items-center gap-1 text-[11px] text-slate-500"><Checkbox checked={!!c.pfEligible} onCheckedChange={(v) => setComp(i, { pfEligible: v === true })} />PF</label>
                      <label title="Takes rounding difference" className="flex items-center gap-1 text-[11px] text-slate-500"><input type="radio" name="tpl-balancing" className="accent-orange-500" checked={!!c.balancing} onChange={() => setComp(i, { balancing: true })} />±</label>
                      <button className="text-slate-400 hover:text-red-600" onClick={() => setForm((f: any) => ({ ...f, components: f.components.filter((_: any, idx: number) => idx !== i) }))}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between">
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setForm((f: any) => ({ ...f, components: [...f.components, { key: `component_${f.components.length + 1}`, name: '', percent: 0, pfEligible: false, _new: true }] }))}><Plus className="mr-1 h-3 w-3" /> Component</Button>
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-bold', total === 100 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>Total {total}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Breakup preview {Number(form.defaultAnnualCtc) > 0 ? `at ${inr(Number(form.defaultAnnualCtc))}/yr` : ''}</p>
            {ownSplit && !template._id ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">Save the template to preview its own split.</p>
            ) : Number(form.defaultAnnualCtc) > 0 ? (
              <CtcBreakdownTable breakup={preview.data} loading={preview.loading} />
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-400">Enter a default CTC to see the breakup.</p>
            )}
            {ownSplit && template._id && <p className="mt-2 text-[11px] text-slate-400">Preview uses the last saved split.</p>}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save template</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
