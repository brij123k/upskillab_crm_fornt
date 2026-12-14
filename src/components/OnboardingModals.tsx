import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableDropdown } from '@/components/ui/searchable-dropdown';
import { MultiSelect } from '@/components/ui/multi-select';
import {
  Copy, ExternalLink, Link2, Loader2, Mail, RefreshCw, Unlock, Lock, CheckCircle2, AlertTriangle, Briefcase, FileText, Undo2,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken, patchTokenDataHandler, postDataHandlerWithToken } from '@/config/services';
import type { DepartmentType, OnboardingInfo, OnboardingStatus, PersonalDetails, PoolType, UserType } from '@/types/user';
import { PersonalDetailsForm, EMPTY_PERSONAL_DETAILS, toPersonalDetails, validatePersonalDetails } from './PersonalDetailsForm';
import { AddressForm } from './AddressForm';
import { BankDetailsForm } from './BankDetailsForm';
import { EducationalDetailsForm } from './EducationalDetailsForm';
import { DocumentsUpload } from './DocumentUpload';
import { ComponentSplitEditor, CtcBreakdownTable, splitTotal, useCtcPreview, type SalaryComponent } from './payroll/CtcBreakdown';
import { hrApi } from '@/lib/hrApi';

const errorMessage = (err: any, fallback: string) => {
  const msg = err?.message ?? err?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return typeof msg === 'string' && msg ? msg : fallback;
};

export const ONBOARDING_LABELS: Record<OnboardingStatus, string> = {
  not_shared: 'Not shared',
  pending: 'Link shared',
  submitted: 'Needs review',
  changes_requested: 'Sent back for correction',
  approved: 'Approved',
};

export function OnboardingBadge({ onboarding }: { onboarding?: OnboardingInfo }) {
  const status = onboarding?.status || 'not_shared';
  if (status === 'not_shared') return null;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        status === 'pending' && 'bg-sky-50 text-sky-700 ring-sky-200',
        status === 'submitted' && 'bg-amber-50 text-amber-700 ring-amber-200',
        status === 'changes_requested' && 'bg-orange-50 text-orange-700 ring-orange-200',
        status === 'approved' && 'bg-emerald-50 text-emerald-700 ring-emerald-200',
      )}
      title={onboarding?.linkActive ? 'Onboarding link is open' : 'Onboarding link is closed'}
    >
      {onboarding?.linkActive ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
      {ONBOARDING_LABELS[status]}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Share / manage link                                                 */
/* ------------------------------------------------------------------ */

interface ShareProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserType | null;
  onChanged?: () => void;
}

export function OnboardingLinkModal({ open, onOpenChange, user, onChanged }: ShareProps) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [info, setInfo] = useState<OnboardingInfo | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setInfo(null);
    setLoading(true);
    getDataHandlerWithToken(ApiConfig.getOnboarding(user._id), {}, null, true)
      .then((res: any) => setInfo(res.onboarding))
      .catch((e: any) => toast.error(errorMessage(e, 'Failed to load onboarding status')))
      .finally(() => setLoading(false));
  }, [open, user]);

  const link = info?.token ? `${window.location.origin}/onboarding/${info.token}` : '';

  const generate = async (opts: { regenerate?: boolean; sendEmail?: boolean }, key: string) => {
    if (!user) return;
    setBusy(key);
    try {
      const res: any = await postDataHandlerWithToken(
        ApiConfig.generateOnboardingLink(user._id),
        { ...opts, baseUrl: window.location.origin },
        true,
      );
      setInfo(res.onboarding);
      if (opts.sendEmail) {
        res.emailSent ? toast.success(`Link emailed to ${user.email}`) : toast.error('Link is active, but the email could not be sent');
      } else {
        toast.success(opts.regenerate ? 'New link generated — the old link no longer works' : 'Link is active');
      }
      onChanged?.();
    } catch (e: any) {
      toast.error(errorMessage(e, 'Failed to update link'));
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    if (!user) return;
    setBusy('revoke');
    try {
      const res: any = await patchTokenDataHandler(ApiConfig.revokeOnboardingLink(user._id), null, true);
      setInfo(res.onboarding);
      toast.success('Link deactivated');
      onChanged?.();
    } catch (e: any) {
      toast.error(errorMessage(e, 'Failed to deactivate link'));
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy — select the link and copy it manually');
    }
  };

  const shareWhatsApp = () => {
    const text = `Hi ${user?.name}, please complete your employee profile here: ${link}`;
    window.open(`https://wa.me/91${user?.number}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  if (!user) return null;
  const status = info?.status || 'not_shared';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] rounded-2xl border-slate-200 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-slate-100">
          <DialogTitle className="text-xl font-bold text-slate-800">Onboarding link</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            {user.name} opens this link, sees their registered details and fills in the rest. After they submit, the link locks until you re-open it.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5 space-y-4">
          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500">Status:</span>
                <OnboardingBadge onboarding={info || undefined} />
                {status === 'not_shared' && <span className="text-slate-600">Not shared yet</span>}
                {info?.submittedAt && (
                  <span className="text-xs text-slate-400">
                    Last submitted {new Date(info.submittedAt).toLocaleString()}
                  </span>
                )}
              </div>

              {!info?.token ? (
                <Button onClick={() => generate({}, 'generate')} disabled={!!busy} className="w-full bg-orange-500 hover:bg-orange-600 text-white rounded-lg">
                  {busy === 'generate' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                  Generate onboarding link
                </Button>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500">Employee link</Label>
                    <div className="flex gap-2">
                      <Input readOnly value={link} className={cn('h-9 text-xs font-mono', !info.linkActive && 'text-slate-400 line-through')} onFocus={(e) => e.target.select()} />
                      <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={copy} title="Copy link"><Copy className="h-4 w-4" /></Button>
                      <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => window.open(link, '_blank', 'noopener')} title="Open link"><ExternalLink className="h-4 w-4" /></Button>
                    </div>
                    {!info.linkActive && (
                      <p className="text-xs text-amber-700">
                        The link is closed. Re-open it so {user.name.split(' ')[0]} can add or update details with the same URL.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {info.linkActive ? (
                      <Button variant="outline" onClick={revoke} disabled={!!busy} className="rounded-lg text-red-600 hover:text-red-700">
                        {busy === 'revoke' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
                        Deactivate link
                      </Button>
                    ) : (
                      <Button onClick={() => generate({}, 'reopen')} disabled={!!busy} className="rounded-lg bg-orange-500 hover:bg-orange-600 text-white">
                        {busy === 'reopen' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />}
                        Re-open link
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => generate({ sendEmail: true }, 'email')} disabled={!!busy} className="rounded-lg">
                      {busy === 'email' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}
                      {info.linkActive ? 'Email link' : 'Re-open & email'}
                    </Button>
                    <Button variant="outline" onClick={shareWhatsApp} disabled={!!busy || !info.linkActive} className="rounded-lg">
                      Share on WhatsApp
                    </Button>
                    <Button variant="ghost" onClick={() => generate({ regenerate: true }, 'regen')} disabled={!!busy} className="rounded-lg text-slate-500">
                      {busy === 'regen' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                      New URL
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t border-slate-100">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-lg border-slate-200">Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Review & approve                                                    */
/* ------------------------------------------------------------------ */

interface ReviewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserType | null;
  onChanged?: () => void;
  departments?: DepartmentType[];
  pools?: PoolType[];
  /** Everyone the staff member can see – used as reporting-senior options. */
  users?: UserType[];
  /** Called after a successful approval (open the offer letter next). */
  onApproved?: (user: UserType) => void;
}

const EMPTY_ADDRESS = { addressLine1: '', addressLine2: '', city: '', state: '', country: '', pincode: '' };
const EMPTY_BANK = { accountHolderName: '', bankName: '', accountNumber: '', ifscCode: '', branchName: '', accountType: '' };
const EMPTY_DOCS = { aadhaarFront: '', aadhaarBack: '', panCard: '', passbook: '', educationalCertificates: [] as string[] };
const EMPTY_EMPLOYMENT = {
  departmentId: '',
  /** Annual CTC (₹) – split into the salary breakup by the payroll rules. */
  annualCtc: '',
  salaryEffectiveFrom: '',
  ptState: '',
  pfApplicable: true,
  tdsMonthly: '',
  /** Optional insurance premium per year. */
  insuranceAnnual: '',
  /** Salary structure template chosen at approval (values stay editable). */
  salaryTemplateId: '',
  reportingSeniorId: '',
  poolIds: [] as string[],
};

const idOf = (v: any) => (v && typeof v === 'object' ? v._id : v) || '';

export function OnboardingReviewModal({ open, onOpenChange, user, onChanged, onApproved, departments = [], pools = [], users = [] }: ReviewProps) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'reopen' | 'changes' | null>(null);
  const [info, setInfo] = useState<OnboardingInfo | null>(null);
  const [tab, setTab] = useState('employment');
  // The account is activated on the joining day (after the offer letter is accepted).
  const activateUser = false;
  const [experience, setExperience] = useState<any>(null);
  const [correcting, setCorrecting] = useState(false);
  const [note, setNote] = useState('');
  const [employment, setEmployment] = useState({ ...EMPTY_EMPLOYMENT });
  const [deptUsers, setDeptUsers] = useState<any[]>([]);
  const [loadingDeptUsers, setLoadingDeptUsers] = useState(false);
  const [form, setForm] = useState({
    profileImage: '',
    personalDetails: { ...EMPTY_PERSONAL_DETAILS } as PersonalDetails,
    address: { ...EMPTY_ADDRESS },
    currentAddress: { ...EMPTY_ADDRESS },
    bankDetails: { ...EMPTY_BANK },
    educationalDetails: [] as any[],
    documents: { ...EMPTY_DOCS },
  });

  useEffect(() => {
    if (!open || !user) return;
    setCorrecting(false);
    setNote('');
    setLoading(true);
    getDataHandlerWithToken(ApiConfig.getOnboarding(user._id), {}, null, true)
      .then((res: any) => {
        setInfo(res.onboarding);
        setTab(res.onboarding?.status === 'submitted' ? 'employment' : 'personal');
        const p = res.profile || {};
        setExperience(p.experience || null);
        setForm({
          profileImage: p.profileImage || '',
          personalDetails: toPersonalDetails(p.personalDetails),
          address: { ...EMPTY_ADDRESS, ...(p.address || {}) },
          currentAddress: { ...EMPTY_ADDRESS, ...(p.currentAddress || {}) },
          bankDetails: { ...EMPTY_BANK, ...(p.bankDetails || {}) },
          educationalDetails: p.educationalDetails || [],
          documents: { ...EMPTY_DOCS, ...(p.documents || {}) },
        });
        setEmployment({
          ...EMPTY_EMPLOYMENT,
          departmentId: idOf(p.departmentId),
          annualCtc: p.salary ? String(Number(p.salary) * 12) : '',
          // Defaults to the joining date; blank = follows the joining date once it is set.
          salaryEffectiveFrom: p.statutoryDetails?.dateOfJoining || (user as any)?.offerLetter?.joiningDate || '',
          ptState: p.currentAddress?.state || p.address?.state || '',
          reportingSeniorId: idOf(p.reportingSeniorId),
          poolIds: (p.poolIds || []).map(idOf).filter(Boolean),
        });
      })
      .catch((e: any) => toast.error(errorMessage(e, 'Failed to load submitted details')))
      .finally(() => setLoading(false));
  }, [open, user]);

  // Seniors from the chosen department are listed first.
  useEffect(() => {
    if (!open || !employment.departmentId) {
      setDeptUsers([]);
      return;
    }
    setLoadingDeptUsers(true);
    getDataHandlerWithToken(ApiConfig.getUserBydepId(employment.departmentId), null, null, true)
      .then((res: any) => setDeptUsers(Array.isArray(res) ? res : []))
      .catch(() => setDeptUsers([]))
      .finally(() => setLoadingDeptUsers(false));
  }, [open, employment.departmentId]);

  const seniorOptions = useMemo(() => {
    const seen = new Set<string>([user?._id || '']);
    const opts: { value: string; label: string }[] = [];
    for (const d of deptUsers) {
      const u = d?.userId;
      if (!u?._id || seen.has(u._id)) continue;
      seen.add(u._id);
      opts.push({ value: u._id, label: `${u.name}${u.employeeId ? ` (${u.employeeId})` : ''} · this department` });
    }
    for (const u of users) {
      if (!u?._id || seen.has(u._id) || u.status === 'resigned') continue;
      seen.add(u._id);
      opts.push({ value: u._id, label: `${u.name}${u.employeeId ? ` (${u.employeeId})` : ''}${u.role?.name ? ` · ${u.role.name}` : ''}` });
    }
    return opts;
  }, [deptUsers, users, user?._id]);

  const [salaryTemplates, setSalaryTemplates] = useState<any[]>([]);
  useEffect(() => {
    if (!open) return;
    hrApi.get('/payroll/templates').then((t: any) => setSalaryTemplates(Array.isArray(t) ? t : [])).catch(() => setSalaryTemplates([]));
  }, [open]);
  const [customSplit, setCustomSplit] = useState<SalaryComponent[] | null>(null);
  useEffect(() => {
    if (open) setCustomSplit(null);
  }, [open]);
  const chooseTemplate = (id: string) => {
    const t = salaryTemplates.find((x) => x._id === id);
    setCustomSplit(null);
    setEmployment((x) => ({
      ...x,
      salaryTemplateId: id === '__none' ? '' : id,
      ...(t
        ? {
            annualCtc: t.defaultAnnualCtc ? String(t.defaultAnnualCtc) : x.annualCtc,
            pfApplicable: t.pfApplicable !== false,
            tdsMonthly: t.tdsMonthly ? String(t.tdsMonthly) : '',
            insuranceAnnual: t.insuranceAnnual ? String(t.insuranceAnnual) : '',
            ptState: x.ptState || t.ptState || '',
          }
        : {}),
    }));
  };

  const ctcPreview = useCtcPreview(
    open && Number(employment.annualCtc) > 0
      ? {
          annualCtc: Number(employment.annualCtc),
          // PT hidden for now: ptState: employment.ptState.trim() || undefined,
          pfApplicable: employment.pfApplicable,
          tdsMonthly: Number(employment.tdsMonthly) || 0,
          insuranceAnnual: Number(employment.insuranceAnnual) || 0,
          ...(employment.salaryTemplateId ? { templateId: employment.salaryTemplateId } : {}),
          ...(customSplit && splitTotal(customSplit) === 100 ? { customComponents: customSplit } : {}),
        }
      : null,
  );

  const approve = async () => {
    if (!user) return;
    const missing = !employment.departmentId
      ? 'department'
      : !(Number(employment.annualCtc) > 0)
        ? 'annual CTC'
        : !employment.reportingSeniorId
          ? 'reporting senior'
          : null;
    if (missing) {
      setTab('employment');
      toast.error(`Please choose the ${missing} before approving`);
      return;
    }
    if (customSplit && splitTotal(customSplit) !== 100) {
      setTab('employment');
      toast.error('The salary split must add up to 100%');
      return;
    }
    const pdErr = validatePersonalDetails(form.personalDetails);
    if (pdErr) {
      setTab('personal');
      toast.error(pdErr);
      return;
    }
    setBusy('approve');
    try {
      const res: any = await patchTokenDataHandler(
        ApiConfig.approveOnboarding(user._id),
        {
          activateUser,
          departmentId: employment.departmentId,
          annualCtc: Number(employment.annualCtc),
          ...(employment.salaryEffectiveFrom ? { salaryEffectiveFrom: employment.salaryEffectiveFrom } : {}),
          // PT hidden for now: ...(employment.ptState.trim() ? { ptState: employment.ptState.trim() } : {}),
          pfApplicable: employment.pfApplicable,
          tdsMonthly: Number(employment.tdsMonthly) || 0,
          insuranceAnnual: Number(employment.insuranceAnnual) || 0,
          ...(employment.salaryTemplateId ? { salaryTemplateId: employment.salaryTemplateId } : {}),
          ...(customSplit ? { customComponents: customSplit } : {}),
          reportingSeniorId: employment.reportingSeniorId,
          poolIds: employment.poolIds,
          ...(form.profileImage ? { profileImage: form.profileImage } : {}),
          personalDetails: form.personalDetails,
          address: form.address,
          currentAddress: form.currentAddress,
          bankDetails: form.bankDetails,
          educationalDetails: form.educationalDetails.map((d) => ({ ...d, passingYear: Number(d.passingYear) || undefined })),
          documents: form.documents,
        },
        true,
      );
      toast.success(res?.message || 'Onboarding approved – now generate the offer letter');
      onChanged?.();
      onOpenChange(false);
      onApproved?.(user);
    } catch (e: any) {
      toast.error(errorMessage(e, 'Failed to approve'));
    } finally {
      setBusy(null);
    }
  };

  const reopen = async () => {
    if (!user) return;
    setBusy('reopen');
    try {
      const res: any = await postDataHandlerWithToken(ApiConfig.generateOnboardingLink(user._id), { baseUrl: window.location.origin }, true);
      setInfo(res.onboarding);
      try {
        await navigator.clipboard.writeText(`${window.location.origin}/onboarding/${res.onboarding.token}`);
      } catch {
        /* ignore */
      }
      toast.success('Link re-activated and copied — send it back to the employee for corrections');
      onChanged?.();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(errorMessage(e, 'Failed to re-activate link'));
    } finally {
      setBusy(null);
    }
  };

  const sendBack = async () => {
    if (!user) return;
    if (!note.trim()) {
      toast.error('Write what the employee has to correct');
      return;
    }
    setBusy('changes');
    try {
      const res: any = await patchTokenDataHandler(ApiConfig.requestOnboardingChanges(user._id), { note: note.trim(), baseUrl: window.location.origin }, true);
      setInfo(res.onboarding);
      if (res?.emailSent) toast.success('Sent back – the employee got an email with your note');
      else {
        try {
          await navigator.clipboard.writeText(res?.link || '');
        } catch {
          /* ignore */
        }
        toast.warning('Sent back, but the email failed – the link is copied, share it with the employee');
      }
      onChanged?.();
      onOpenChange(false);
    } catch (e: any) {
      toast.error(errorMessage(e, 'Could not send it back'));
    } finally {
      setBusy(null);
    }
  };

  if (!user) return null;
  const canApprove = info?.status === 'submitted';
  const disabled = !!busy || loading;
  const tabCls = 'data-[state=active]:bg-orange-500 data-[state=active]:text-white rounded-lg px-3 py-1.5 text-sm font-medium';
  const employmentReady = !!employment.departmentId && Number(employment.annualCtc) > 0 && !!employment.reportingSeniorId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[920px] rounded-2xl border-slate-200 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-slate-100">
          <DialogTitle className="text-xl font-bold text-slate-800 flex flex-wrap items-center gap-3">
            Review onboarding: {user.name}
            <OnboardingBadge onboarding={info || undefined} />
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Onboarding ID <strong>{user.employeeId ?? '—'}</strong>. Set the employment details, check what the employee submitted, then approve.
            {info?.submittedAt && <> Submitted {new Date(info.submittedAt).toLocaleString()}.</>}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 max-h-[62vh] overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-orange-500" /></div>
          ) : (
            <>
              {!canApprove && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {info?.status === 'approved'
                    ? 'This onboarding is already approved. Use Edit User to change details, or re-activate the link for the employee.'
                    : info?.status === 'changes_requested'
                      ? `Sent back to the employee for correction: “${info?.correctionNote || ''}”. You can approve once they submit again.`
                      : 'The employee has not submitted the form yet.'}
                </div>
              )}
              {form.profileImage && (
                <div className="mb-4 flex items-center gap-3">
                  <img src={form.profileImage} alt="" className="h-14 w-14 rounded-full object-cover border border-slate-200" />
                  <span className="text-sm text-slate-500">Profile photo</span>
                </div>
              )}
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="flex flex-wrap h-auto gap-1 bg-transparent border-b border-slate-200 pb-2 mb-4">
                  <TabsTrigger value="employment" className={tabCls}>
                    Employment
                    {canApprove && !employmentReady && <span className="ml-1.5 h-2 w-2 rounded-full bg-red-500" />}
                  </TabsTrigger>
                  <TabsTrigger value="personal" className={tabCls}>Personal</TabsTrigger>
                  <TabsTrigger value="address" className={tabCls}>Address</TabsTrigger>
                  <TabsTrigger value="bank" className={tabCls}>Bank</TabsTrigger>
                  <TabsTrigger value="education" className={tabCls}>Education</TabsTrigger>
                  <TabsTrigger value="documents" className={tabCls}>Documents</TabsTrigger>
                  <TabsTrigger value="experience" className={tabCls}>Experience</TabsTrigger>
                </TabsList>
                <TabsContent value="employment">
                  <div className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                      <Briefcase className="h-4 w-4 text-orange-500" />
                      <h4 className="text-sm font-semibold text-slate-800">Employment details</h4>
                      <span className="text-xs text-slate-400">Required before approval (pools optional)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label>Department <span className="text-red-500">*</span></Label>
                        <Select
                          value={employment.departmentId}
                          onValueChange={(v) =>
                            setEmployment((e) => ({ ...e, departmentId: v, reportingSeniorId: e.departmentId === v ? e.reportingSeniorId : '' }))
                          }
                          disabled={disabled}
                        >
                          <SelectTrigger className="h-10"><SelectValue placeholder="Select department" /></SelectTrigger>
                          <SelectContent>
                            {departments.map((d) => <SelectItem key={d._id} value={d._id}>{d.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Annual CTC (₹) <span className="text-red-500">*</span></Label>
                        <Input
                          type="number"
                          min={0}
                          className="h-10"
                          value={employment.annualCtc}
                          onChange={(e) => setEmployment((x) => ({ ...x, annualCtc: e.target.value }))}
                          placeholder="e.g. 600000"
                          disabled={disabled}
                        />
                        {Number(employment.annualCtc) > 0 && (
                          <p className="text-xs text-slate-500">≈ ₹{Math.round(Number(employment.annualCtc) / 12).toLocaleString('en-IN')} per month</p>
                        )}
                      </div>
                      <div className="space-y-1.5 md:col-span-2">
                        <Label>Reporting Senior <span className="text-red-500">*</span></Label>
                        <SearchableDropdown
                          options={seniorOptions}
                          value={employment.reportingSeniorId}
                          onValueChange={(v) => setEmployment((e) => ({ ...e, reportingSeniorId: v }))}
                          placeholder={employment.departmentId ? 'Select reporting senior' : 'Select a department first'}
                          searchPlaceholder="Search by name or ID…"
                          emptyMessage={loadingDeptUsers ? 'Loading…' : 'No users found'}
                          disabled={disabled || !employment.departmentId}
                          allowClear
                          onClear={() => setEmployment((e) => ({ ...e, reportingSeniorId: '' }))}
                          triggerClassName="h-10"
                        />
                      </div>
                      <div className="md:col-span-2 rounded-xl border border-orange-100 bg-orange-50/40 p-3">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-orange-700">Salary terms</p>
                        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-xs">Salary structure</Label>
                            <Select value={employment.salaryTemplateId || '__none'} onValueChange={chooseTemplate} disabled={disabled}>
                              <SelectTrigger className="h-9 bg-white"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none">None – company salary rules</SelectItem>
                                {salaryTemplates.map((t) => <SelectItem key={t._id} value={t._id}>{t.name}{t.defaultAnnualCtc ? ` · ₹${Number(t.defaultAnnualCtc).toLocaleString('en-IN')}` : ''}</SelectItem>)}
                              </SelectContent>
                            </Select>
                            <p className="text-[11px] text-slate-500">Fills CTC, PF, TDS and insurance – you can still change them.</p>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Insurance (₹/year) – optional</Label>
                            <Input type="number" min={0} className="h-9 bg-white" value={employment.insuranceAnnual} placeholder="0" disabled={disabled}
                              onChange={(e) => setEmployment((x) => ({ ...x, insuranceAnnual: e.target.value }))} />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div className="space-y-1">
                            <Label className="text-xs">Salary effective from</Label>
                            <Input type="date" className="h-9 bg-white" value={employment.salaryEffectiveFrom} disabled={disabled}
                              onChange={(e) => setEmployment((x) => ({ ...x, salaryEffectiveFrom: e.target.value }))} />
                            <p className="text-[11px] text-slate-500">
                              {employment.salaryEffectiveFrom ? 'Change it if the salary starts on another day.' : 'Leave blank to start on the joining date.'}
                            </p>
                          </div>
                          {/* Professional Tax – hidden for now
                          <div className="space-y-1">
                            <Label className="text-xs">State (Professional Tax)</Label>
                            <Input className="h-9 bg-white" value={employment.ptState} placeholder="e.g. Maharashtra" disabled={disabled}
                              onChange={(e) => setEmployment((x) => ({ ...x, ptState: e.target.value }))} />
                          </div>
                          */}
                          <div className="space-y-1">
                            <Label className="text-xs">Monthly TDS (₹)</Label>
                            <Input type="number" min={0} className="h-9 bg-white" value={employment.tdsMonthly} placeholder="0" disabled={disabled}
                              onChange={(e) => setEmployment((x) => ({ ...x, tdsMonthly: e.target.value }))} />
                          </div>
                          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
                            <Checkbox checked={employment.pfApplicable} disabled={disabled}
                              onCheckedChange={(v) => setEmployment((x) => ({ ...x, pfApplicable: v === true }))} />
                            PF applicable
                          </label>
                        </div>
                        {!employment.pfApplicable && !Number(employment.tdsMonthly) && (
                          <p className="mt-2 text-[11px] text-amber-700">PF not opted – automatic TDS (2% of gross) will be deducted.</p>
                        )}
                      </div>
                      <div className="md:col-span-2">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">CTC breakup</p>
                        <div className="mb-3">
                          <ComponentSplitEditor base={ctcPreview.data?.components} value={customSplit} onChange={setCustomSplit} />
                        </div>
                        <CtcBreakdownTable breakup={ctcPreview.data} loading={ctcPreview.loading} />
                        {ctcPreview.error && <p className="mt-1 text-xs text-red-600">{ctcPreview.error}</p>}
                      </div>
                      <div className="space-y-1.5 md:col-span-2">
                        <Label>Pools <span className="text-xs font-normal text-slate-400">(optional)</span></Label>
                        <MultiSelect
                          options={pools.filter((p) => p.isActive).map((p) => ({ value: p._id, label: p.name }))}
                          selected={employment.poolIds}
                          onChange={(poolIds: string[]) => setEmployment((e) => ({ ...e, poolIds }))}
                          placeholder="Select pools…"
                          disabled={disabled}
                          emptyMessage="No active pools"
                        />
                      </div>
                    </div>
                  </div>
                </TabsContent>
                <TabsContent value="personal">
                  <PersonalDetailsForm value={form.personalDetails} onChange={(personalDetails) => setForm({ ...form, personalDetails })} disabled={disabled} />
                </TabsContent>
                <TabsContent value="address" className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Permanent address</p>
                    <AddressForm value={form.address} onChange={(address) => setForm({ ...form, address })} disabled={disabled} />
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Current address</p>
                    <AddressForm value={form.currentAddress} onChange={(currentAddress) => setForm({ ...form, currentAddress })} disabled={disabled} />
                  </div>
                </TabsContent>
                <TabsContent value="bank">
                  <BankDetailsForm value={form.bankDetails} onChange={(bankDetails) => setForm({ ...form, bankDetails })} disabled={disabled} />
                </TabsContent>
                <TabsContent value="education">
                  <EducationalDetailsForm value={form.educationalDetails} onChange={(educationalDetails) => setForm({ ...form, educationalDetails })} disabled={disabled} />
                </TabsContent>
                <TabsContent value="documents">
                  <DocumentsUpload value={form.documents} onChange={(documents) => setForm({ ...form, documents })} disabled={disabled} />
                </TabsContent>
                <TabsContent value="experience">
                  <ExperienceView experience={experience} />
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>

        <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-white">
          {correcting ? (
            <div className="w-full space-y-2">
              <Label className="text-sm font-medium text-slate-700">What should the employee correct? <span className="text-red-500">*</span></Label>
              <Textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 2000))} rows={3} placeholder="e.g. The PAN card photo is blurred – please upload a clear copy. Add your 12th marksheet." />
              <p className="text-xs text-slate-500">The employee gets this note by email and sees it at the top of the same onboarding link, with everything they filled before.</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" onClick={() => setCorrecting(false)} disabled={disabled}>Cancel</Button>
                <Button onClick={sendBack} disabled={disabled || !note.trim()} className="rounded-lg bg-amber-500 text-white hover:bg-amber-600">
                  {busy === 'changes' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Undo2 className="mr-2 h-4 w-4" />}
                  Send back to employee
                </Button>
              </div>
            </div>
          ) : (
          <div className="flex w-full flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">After approval you generate the offer letter. The account is activated on the joining day.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {canApprove ? (
                <Button variant="outline" onClick={() => setCorrecting(true)} disabled={disabled} className="rounded-lg border-amber-300 text-amber-700 hover:bg-amber-50">
                  <Undo2 className="mr-2 h-4 w-4" /> Send back for correction
                </Button>
              ) : (
                <Button variant="outline" onClick={reopen} disabled={disabled} className="rounded-lg border-slate-200">
                  {busy === 'reopen' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlock className="mr-2 h-4 w-4" />}
                  Re-activate link
                </Button>
              )}
              <Button onClick={approve} disabled={disabled || !canApprove} className="rounded-lg bg-orange-500 hover:bg-orange-600 text-white">
                {busy === 'approve' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                Approve
              </Button>
            </div>
          </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Read-only view of the experience the employee submitted. */
function ExperienceView({ experience }: { experience: any }) {
  if (!experience || typeof experience.isFresher !== 'boolean') {
    return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No experience details (submitted before this section was added).</p>;
  }
  if (experience.isFresher) return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">Fresher – no previous employment.</p>;
  const doc = (url?: string, label?: string) =>
    url ? (
      <a key={label} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:underline">
        <FileText className="h-3.5 w-3.5" /> {label}
      </a>
    ) : (
      <span key={label} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-400">No {String(label).toLowerCase()}</span>
    );
  return (
    <div className="space-y-3">
      {(experience.companies || []).map((c: any, i: number) => (
        <div key={i} className="rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{i === 0 ? 'Most recent company' : 'Previous company'}</p>
          <p className="mt-1 text-sm font-semibold text-slate-800">{c.companyName || '—'}</p>
          <p className="text-sm text-slate-600">{c.designation || '—'} · CTC ₹{Number(c.ctc || 0).toLocaleString('en-IN')} / year</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {doc(c.offerLetter, 'Offer letter')}
            {doc(c.experienceLetter, 'Experience letter')}
            {doc(c.relievingLetter, 'Relieving letter')}
            {[0, 1, 2].map((j) => doc((c.salarySlips || [])[j], `Salary slip ${j + 1}`))}
          </div>
        </div>
      ))}
    </div>
  );
}
