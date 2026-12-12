import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Briefcase, Building2, Camera, CheckCircle2, ClipboardList, Clock,
  FileText, GraduationCap, HeartPulse, IdCard, Landmark, Loader2, Lock, Mail, MapPin, Pencil, Plus,
  Send, ShieldCheck, Trash2, UserRound, AlertTriangle, BriefcaseBusiness, Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { getDataHandler, postDataHandler } from '@/config/services';
import { BLOOD_GROUPS, EMERGENCY_RELATIONS, EMPTY_PERSONAL_DETAILS, toPersonalDetails } from '@/components/PersonalDetailsForm';
import { FileField } from '@/components/onboarding/FileField';
import { PortalShell as Shell } from '@/components/onboarding/PortalShell';
import type { PersonalDetails } from '@/types/user';
import logo from '@/assets/logo.png';

/* ------------------------------------------------------------------ */
/* types & constants                                                   */
/* ------------------------------------------------------------------ */

type RegisteredInfo = {
  name: string;
  email?: string;
  number?: string;
  employeeId?: number;
  onboardingId?: number;
  role?: string;
  department?: string;
  reportingSenior?: string;
  joinedAt?: string;
};

type OnboardingResponse = {
  linkActive: boolean;
  status: 'not_shared' | 'pending' | 'submitted' | 'changes_requested' | 'approved';
  submittedAt?: string;
  hrEmail?: string;
  /** HR sent the form back: what to correct. */
  correctionNote?: string;
  correctionRequestedAt?: string;
  user: RegisteredInfo;
  profile?: any;
};

type AddressT = { addressLine1: string; addressLine2: string; city: string; state: string; country: string; pincode: string };
type BankT = { accountHolderName: string; bankName: string; accountNumber: string; ifscCode: string; branchName: string; accountType: string };
type EduT = { qualification: string; instituteName: string; boardOrUniversity: string; passingYear: string; percentageOrCGPA: string; certificate: string };
type DocsT = { aadhaarFront: string; aadhaarBack: string; panCard: string; passbook: string; educationalCertificates: string[] };
type CompanyT = {
  companyName: string;
  designation: string;
  ctc: string;
  offerLetter: string;
  experienceLetter: string;
  relievingLetter: string;
  salarySlips: [string, string, string];
};
/** null = not answered yet. */
type ExperienceT = { isFresher: boolean | null; companies: CompanyT[] };

type FormState = {
  profileImage: string;
  personalDetails: PersonalDetails;
  address: AddressT;
  currentAddress: AddressT;
  sameAsPermanent: boolean;
  bankDetails: BankT;
  confirmAccountNumber: string;
  education: EduT[];
  documents: DocsT;
  experience: ExperienceT;
};

type Errors = Record<string, string>;

const DEFAULT_HR_EMAIL = 'hr@upskillab.com';
const EMPTY_ADDRESS: AddressT = { addressLine1: '', addressLine2: '', city: '', state: '', country: 'India', pincode: '' };
const DEFAULT_BANK_NAME = 'HDFC';
const EMPTY_BANK: BankT = { accountHolderName: '', bankName: DEFAULT_BANK_NAME,accountNumber: '', ifscCode: '', branchName: '', accountType: '' };
const EMPTY_DOCS: DocsT = { aadhaarFront: '', aadhaarBack: '', panCard: '', passbook: '', educationalCertificates: [] };

/** Mandatory rows, always shown first and in this order. */
const REQUIRED_EDU = [
  { qualification: '10th', title: '10th / Secondary (SSC)', board: 'Board', institute: 'School name' },
  { qualification: '12th', title: '12th / Higher Secondary (HSC)', board: 'Board', institute: 'School / College name' },
  { qualification: "Bachelor's", title: "Bachelor's Degree", board: 'University', institute: 'College name' },
];
const OPTIONAL_QUALIFICATIONS = ['Diploma', "Master's", 'PhD', 'Certification', 'Other'];

const MAX_COMPANIES = 2;
const emptyCompany = (): CompanyT => ({
  companyName: '', designation: '', ctc: '', offerLetter: '', experienceLetter: '', relievingLetter: '', salarySlips: ['', '', ''],
});
const toExperience = (saved: any): ExperienceT => {
  if (!saved || typeof saved.isFresher !== 'boolean') return { isFresher: null, companies: [] };
  if (saved.isFresher) return { isFresher: true, companies: [] };
  const companies = (Array.isArray(saved.companies) ? saved.companies : []).slice(0, MAX_COMPANIES).map((c: any) => {
    const slips = Array.isArray(c?.salarySlips) ? c.salarySlips : [];
    return {
      ...emptyCompany(),
      ...c,
      ctc: c?.ctc ? String(c.ctc) : '',
      offerLetter: c?.offerLetter || '',
      experienceLetter: c?.experienceLetter || '',
      relievingLetter: c?.relievingLetter || '',
      salarySlips: [slips[0] || '', slips[1] || '', slips[2] || ''] as [string, string, string],
    };
  });
  return { isFresher: false, companies: companies.length ? companies : [emptyCompany()] };
};

const emptyEdu = (qualification: string): EduT => ({
  qualification, instituteName: '', boardOrUniversity: '', passingYear: '', percentageOrCGPA: '', certificate: '',
});

const STEPS = [
  { key: 'personal', label: 'Personal', icon: UserRound },
  { key: 'bank', label: 'Bank', icon: Landmark },
  { key: 'education', label: 'Education', icon: GraduationCap },
  { key: 'experience', label: 'Experience', icon: BriefcaseBusiness },
  { key: 'review', label: 'Review', icon: ClipboardList },
] as const;

// step numbers: 0 = welcome, 1..5 = STEPS
const WELCOME = 0;
const PERSONAL = 1;
const BANK = 2;
const EDUCATION = 3;
const EXPERIENCE = 4;
const REVIEW = 5;

const MOBILE_RE = /^[6-9]\d{9}$/;
const IFSC_RE = /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/;

const errorMessage = (err: any, fallback: string) => {
  const msg = err?.message ?? err?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return typeof msg === 'string' && msg ? msg : fallback;
};

const blank = (v?: string) => !v || !String(v).trim();
const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max);
const fmtDate = (d?: string) => {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? d : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const mask = (v?: string, keep = 4) => (v ? `${'•'.repeat(Math.max(0, v.length - keep))}${v.slice(-keep)}` : '—');
const draftKey = (token: string) => `onboarding-draft:${token}`;

/** Rebuild the education list: required rows first (merged with saved data), then extras. */
function toEducation(saved: any[] = []): EduT[] {
  const rows = saved.map((d) => ({
    ...emptyEdu(d?.qualification || ''),
    ...d,
    passingYear: d?.passingYear ? String(d.passingYear) : '',
    certificate: d?.certificate || '',
  }));
  const used = new Set<number>();
  const required = REQUIRED_EDU.map((r) => {
    const i = rows.findIndex((row, idx) => !used.has(idx) && row.qualification === r.qualification);
    if (i >= 0) { used.add(i); return rows[i]; }
    return emptyEdu(r.qualification);
  });
  return [...required, ...rows.filter((_, idx) => !used.has(idx))];
}

/* ------------------------------------------------------------------ */
/* validation (mirrors the backend)                                    */
/* ------------------------------------------------------------------ */

function validateAddress(a: AddressT, prefix: string, e: Errors) {
  if (blank(a.addressLine1)) e[`${prefix}.addressLine1`] = 'Required';
  if (blank(a.city)) e[`${prefix}.city`] = 'Required';
  if (blank(a.state)) e[`${prefix}.state`] = 'Required';
  if (blank(a.pincode)) e[`${prefix}.pincode`] = 'Required';
  else if (!/^\d{6}$/.test(a.pincode)) e[`${prefix}.pincode`] = 'Must be 6 digits';
}

function validatePersonal(f: FormState): Errors {
  const e: Errors = {};
  const p = f.personalDetails;
  if (blank(p.dateOfBirth)) e.dateOfBirth = 'Required';
  if (blank(p.gender)) e.gender = 'Required';
  if (blank(p.bloodGroup)) e.bloodGroup = 'Required';
  if (p.alternateMobile && !MOBILE_RE.test(p.alternateMobile)) e.alternateMobile = 'Enter a valid 10-digit number';
  validateAddress(f.address, 'address', e);
  if (!f.sameAsPermanent) validateAddress(f.currentAddress, 'currentAddress', e);
  if (blank(p.emergencyContactName)) e.emergencyContactName = 'Required';
  if (blank(p.emergencyContactNumber)) e.emergencyContactNumber = 'Required';
  else if (!MOBILE_RE.test(p.emergencyContactNumber!)) e.emergencyContactNumber = 'Enter a valid 10-digit number';
  if (blank(p.emergencyContactRelation)) e.emergencyContactRelation = 'Required';
  if (blank(p.aadhaarNumber)) e.aadhaarNumber = 'Required';
  else if (!/^\d{12}$/.test(p.aadhaarNumber!)) e.aadhaarNumber = 'Must be 12 digits';
  if (blank(f.documents.aadhaarFront)) e.aadhaarFront = 'Upload Aadhaar front';
  if (blank(f.documents.aadhaarBack)) e.aadhaarBack = 'Upload Aadhaar back';
  if (blank(p.panNumber)) e.panNumber = 'Required';
  else if (!/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(p.panNumber!)) e.panNumber = 'Invalid PAN (e.g. ABCDE1234F)';
  if (blank(f.documents.panCard)) e.panCard = 'Upload PAN card';
  return e;
}

function validateBank(f: FormState): Errors {
  const e: Errors = {};
  const b = f.bankDetails;
  if (blank(b.accountHolderName)) e.accountHolderName = 'Required';
  if (blank(b.bankName)) e.bankName = 'Required';
  if (blank(b.accountNumber)) e.accountNumber = 'Required';
  else if (!/^\d{6,18}$/.test(b.accountNumber)) e.accountNumber = 'Enter 6–18 digits';
  if (b.accountNumber && f.confirmAccountNumber !== b.accountNumber) e.confirmAccountNumber = 'Account numbers do not match';
  if (blank(b.ifscCode)) e.ifscCode = 'Required';
  else if (!IFSC_RE.test(b.ifscCode)) e.ifscCode = 'Invalid IFSC (e.g. HDFC0001234)';
  if (blank(b.branchName)) e.branchName = 'Required';
  if (blank(b.accountType)) e.accountType = 'Required';
  if (blank(f.documents.passbook)) e.passbook = 'Upload passbook or cancelled cheque';
  return e;
}

function validateEducation(f: FormState): Errors {
  const e: Errors = {};
  const year = new Date().getFullYear();
  f.education.forEach((row, i) => {
    const required = i < REQUIRED_EDU.length;
    const touched = required || Object.entries(row).some(([k, v]) => k !== 'qualification' && !blank(v as string));
    if (!touched) return;
    if (blank(row.qualification)) e[`edu.${i}.qualification`] = 'Required';
    if (blank(row.instituteName)) e[`edu.${i}.instituteName`] = 'Required';
    if (blank(row.boardOrUniversity)) e[`edu.${i}.boardOrUniversity`] = 'Required';
    const y = Number(row.passingYear);
    if (blank(row.passingYear)) e[`edu.${i}.passingYear`] = 'Required';
    else if (!(y >= 1950 && y <= year + 5)) e[`edu.${i}.passingYear`] = 'Invalid year';
    if (blank(row.percentageOrCGPA)) e[`edu.${i}.percentageOrCGPA`] = 'Required';
    if (required && blank(row.certificate)) e[`edu.${i}.certificate`] = 'Upload marksheet';
  });
  return e;
}

function validateExperience(f: FormState): Errors {
  const e: Errors = {};
  const x = f.experience;
  if (x.isFresher === null) {
    e.isFresher = 'Choose fresher or experienced';
    return e;
  }
  if (x.isFresher) return e;
  if (!x.companies.length) e.isFresher = 'Add at least one previous company';
  x.companies.forEach((c, i) => {
    const k = (s: string) => `exp.${i}.${s}`;
    if (blank(c.companyName)) e[k('companyName')] = 'Required';
    if (blank(c.designation)) e[k('designation')] = 'Required';
    if (!(Number(c.ctc) > 0)) e[k('ctc')] = 'Enter your annual CTC';
    if (blank(c.offerLetter)) e[k('offerLetter')] = 'Upload the offer letter';
    if (i > 0 && blank(c.experienceLetter)) e[k('experienceLetter')] = 'Upload the experience letter';
    if (i > 0 && blank(c.relievingLetter)) e[k('relievingLetter')] = 'Upload the relieving letter';
    c.salarySlips.forEach((s, j) => {
      if (blank(s)) e[k(`slip${j}`)] = 'Upload this salary slip';
    });
  });
  return e;
}

/* ------------------------------------------------------------------ */
/* small layout pieces                                                 */
/* ------------------------------------------------------------------ */

const Message = ({ icon, title, text, hrEmail, children }: { icon: React.ReactNode; title: string; text: string; hrEmail?: string; children?: React.ReactNode }) => (
  <Shell hrEmail={hrEmail}>
    <div className="mx-auto max-w-2xl rounded-[18px] border border-[#ece7e1] bg-white px-6 py-12 text-center shadow-[0_12px_35px_rgba(67,20,7,0.06)] md:px-12">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-orange-50">{icon}</div>
      <h1 className="mt-4 text-2xl font-bold text-slate-800">{title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p>
      {children}
    </div>
  </Shell>
);

function Section({ icon: Icon, title, subtitle, children, action }: { icon: any; title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-[#efe9e3] bg-[#fdfbf9]">
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-100/70 text-orange-600">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-[15px] font-bold text-slate-800">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Field({ label, required, error, children, className }: { label: string; required?: boolean; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="text-[13px] font-semibold text-slate-700">
        {label} {required ? <span className="text-rose-500">*</span> : <span className="text-xs font-normal text-slate-400">(optional)</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

const inputCls = (err?: string) =>
  cn(
    'h-11 rounded-[10px] border-[#e3ddd6] bg-white placeholder:text-slate-400 focus-visible:border-orange-400 focus-visible:ring-2 focus-visible:ring-orange-500/15 focus-visible:ring-offset-0',
    err && 'border-red-300 focus-visible:border-red-400 focus-visible:ring-red-300/30',
  );

function ReviewRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-48 shrink-0 text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="break-words text-sm text-slate-800">{value || '—'}</dd>
    </div>
  );
}

function DocLink({ url, label }: { url?: string; label: string }) {
  if (!url) return <span className="text-sm text-red-500">Not uploaded</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:underline">
      <FileText className="h-3.5 w-3.5" /> {label}
    </a>
  );
}

const fmtAddress = (a: AddressT) =>
  [a.addressLine1, a.addressLine2, a.city, a.state, a.pincode, a.country].filter((x) => x && String(x).trim()).join(', ');

/* ------------------------------------------------------------------ */
/* page                                                                */
/* ------------------------------------------------------------------ */

export function EmployeeOnboardingPage() {
  const { token = '' } = useParams();
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [data, setData] = useState<OnboardingResponse | null>(null);
  const [step, setStep] = useState(WELCOME);
  const [errors, setErrors] = useState<Errors>({});
  const [submittedAt, setSubmittedAt] = useState<Date | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<FormState>({
    profileImage: '',
    personalDetails: { ...EMPTY_PERSONAL_DETAILS },
    address: { ...EMPTY_ADDRESS },
    currentAddress: { ...EMPTY_ADDRESS },
    sameAsPermanent: false,
    bankDetails: { ...EMPTY_BANK },
    confirmAccountNumber: '',
    education: toEducation(),
    documents: { ...EMPTY_DOCS },
    experience: { isFresher: null, companies: [] },
  });

  useEffect(() => {
    document.title = 'Employee Onboarding | Upskillab';
    (async () => {
      try {
        const res: OnboardingResponse = await getDataHandler(ApiConfig.publicOnboarding(token), {}, {}, true);
        setData(res);
        const p = res.profile || {};
        const address = { ...EMPTY_ADDRESS, ...(p.address || {}) };
        const currentAddress = { ...EMPTY_ADDRESS, ...(p.currentAddress || {}) };
        const sameAsPermanent = !!address.addressLine1 && fmtAddress(address) === fmtAddress(currentAddress);
        let next: FormState = {
          profileImage: p.profileImage || '',
          personalDetails: toPersonalDetails(p.personalDetails),
          address,
          currentAddress,
          sameAsPermanent,
          bankDetails: { ...EMPTY_BANK, ...(p.bankDetails || {}) },
          confirmAccountNumber: p.bankDetails?.accountNumber || '',
          education: toEducation(p.educationalDetails),
          documents: { ...EMPTY_DOCS, ...(p.documents || {}) },
          experience: toExperience(p.experience),
        };
        // Restore an unsent draft from this browser (survives refresh).
        try {
          const raw = localStorage.getItem(draftKey(token));
          if (raw && res.linkActive) next = { ...next, ...JSON.parse(raw) };
        } catch { /* storage unavailable */ }
        // Bank name defaults to HDFC (most salary accounts); the employee can change it.
        if (!String(next.bankDetails?.bankName || '').trim()) {
          next = { ...next, bankDetails: { ...EMPTY_BANK, ...(next.bankDetails || {}), bankName: DEFAULT_BANK_NAME } };
        }
        setForm(next);
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  // Save the draft as the employee types.
  useEffect(() => {
    if (loading || !data?.linkActive || submittedAt) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(draftKey(token), JSON.stringify(form)); } catch { /* ignore */ }
    }, 400);
    return () => clearTimeout(t);
  }, [form, loading, data, token, submittedAt]);

  const goTo = (n: number) => {
    setStep(n);
    setErrors({});
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  /* -------- setters -------- */
  const setPD = (k: keyof PersonalDetails, v: string) => setForm((f) => ({ ...f, personalDetails: { ...f.personalDetails, [k]: v } }));
  const setAddr = (which: 'address' | 'currentAddress', k: keyof AddressT, v: string) => setForm((f) => ({ ...f, [which]: { ...f[which], [k]: v } }));
  const setBank = (k: keyof BankT, v: string) => setForm((f) => ({ ...f, bankDetails: { ...f.bankDetails, [k]: v } }));
  const setDoc = (k: keyof DocsT, v: string) => setForm((f) => ({ ...f, documents: { ...f.documents, [k]: v } }));
  const setExp = (patch: Partial<ExperienceT>) => setForm((f) => ({ ...f, experience: { ...f.experience, ...patch } }));
  const setCompany = (i: number, patch: Partial<CompanyT>) =>
    setForm((f) => ({ ...f, experience: { ...f.experience, companies: f.experience.companies.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) } }));
  const setSlip = (i: number, j: number, v: string) =>
    setForm((f) => ({
      ...f,
      experience: {
        ...f.experience,
        companies: f.experience.companies.map((c, idx) => {
          if (idx !== i) return c;
          const s = [...c.salarySlips] as [string, string, string];
          s[j] = v;
          return { ...c, salarySlips: s };
        }),
      },
    }));
  const setEdu = (i: number, k: keyof EduT, v: string) =>
    setForm((f) => ({ ...f, education: f.education.map((row, idx) => (idx === i ? { ...row, [k]: v } : row)) }));

  /** Token-scoped upload – works without login, only while the link is active. */
  const uploadFile = async (file: File): Promise<string | null> => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File must be 5 MB or smaller');
      return null;
    }
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(ApiConfig.publicOnboardingUpload(token), formData);
      return res.data?.data?.url || null;
    } catch (err: any) {
      toast.error(errorMessage(err?.response?.data, 'Upload failed'));
      return null;
    }
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file');
      return;
    }
    setUploadingPhoto(true);
    const url = await uploadFile(file);
    setUploadingPhoto(false);
    if (url) {
      setForm((f) => ({ ...f, profileImage: url }));
      toast.success('Photo uploaded');
    }
  };

  const validators: Record<number, (f: FormState) => Errors> = {
    [PERSONAL]: validatePersonal,
    [BANK]: validateBank,
    [EDUCATION]: validateEducation,
    [EXPERIENCE]: validateExperience,
  };

  const next = () => {
    const v = validators[step];
    if (v) {
      const errs = v(form);
      if (Object.keys(errs).length) {
        setErrors(errs);
        toast.error('Please complete the highlighted fields');
        requestAnimationFrame(() => document.querySelector('[data-error="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
        return;
      }
    }
    goTo(step + 1);
  };

  const effectiveCurrent = form.sameAsPermanent ? form.address : form.currentAddress;

  const handleSubmit = async () => {
    // Re-check every step in case the employee jumped around.
    for (const s of [PERSONAL, BANK, EDUCATION, EXPERIENCE]) {
      const errs = validators[s](form);
      if (Object.keys(errs).length) {
        goTo(s);
        setTimeout(() => setErrors(errs), 0);
        toast.error('Some details are missing. Please review this step.');
        return;
      }
    }
    if (!confirmed) {
      toast.error('Please confirm the declaration to submit');
      return;
    }
    setSubmitting(true);
    try {
      const educationalDetails = form.education
        .filter((row, i) => i < REQUIRED_EDU.length || !blank(row.instituteName))
        .map((row) => ({ ...row, passingYear: Number(row.passingYear) || undefined }));
      const payload = {
        profileImage: form.profileImage || undefined,
        personalDetails: form.personalDetails,
        address: form.address,
        currentAddress: effectiveCurrent,
        bankDetails: { ...form.bankDetails, ifscCode: form.bankDetails.ifscCode.toUpperCase() },
        educationalDetails,
        documents: {
          ...form.documents,
          educationalCertificates: educationalDetails.map((d) => d.certificate).filter(Boolean),
        },
        experience: form.experience.isFresher
          ? { isFresher: true, companies: [] }
          : {
              isFresher: false,
              companies: form.experience.companies.map((c) => ({
                ...c,
                ctc: Number(c.ctc) || 0,
                experienceLetter: c.experienceLetter || undefined,
                relievingLetter: c.relievingLetter || undefined,
                salarySlips: c.salarySlips.filter(Boolean),
              })),
            },
      };
      await postDataHandler(ApiConfig.publicOnboarding(token), payload, true);
      try { localStorage.removeItem(draftKey(token)); } catch { /* ignore */ }
      setSubmittedAt(new Date());
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      toast.error(errorMessage(e, 'Could not submit your details. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const u = data?.user;
  const hrEmail = data?.hrEmail || DEFAULT_HR_EMAIL;
  const onboardingId = u?.onboardingId ?? u?.employeeId;
  const firstName = useMemo(() => (u?.name || '').split(' ')[0], [u?.name]);

  /* -------- terminal states -------- */

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-orange-500" />
        <p className="text-sm text-slate-500">Loading your onboarding form…</p>
      </div>
    );
  }

  if (notFound || !data || !u) {
    return <Message icon={<Lock className="h-6 w-6 text-orange-500" />} title="Invalid link" text={`This onboarding link is not valid. Please contact ${DEFAULT_HR_EMAIL} for a new link.`} />;
  }

  if (submittedAt) {
    return (
      <Message
        hrEmail={hrEmail}
        icon={<BadgeCheck className="h-7 w-7 text-emerald-600" />}
        title="Onboarding form submitted"
        text={`Thank you, ${firstName}. Your details have been received successfully. Our administration team will verify the information and documents you provided and will notify you once the review is complete.`}
      >
        <div className="mt-6 grid gap-3 rounded-xl bg-slate-50 p-4 text-left text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-400">Onboarding ID</p>
            <p className="font-semibold text-slate-800">{onboardingId ?? '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Submitted on</p>
            <p className="font-semibold text-slate-800">{submittedAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          </div>
        </div>
        <ul className="mt-5 space-y-2 text-left text-sm text-slate-600">
          <li className="flex gap-2"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" /> Review usually takes 1–2 working days.</li>
          <li className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" /> This link is now locked. If HR needs any correction, they will re-open it and email you a note. Questions: <a className="font-medium text-orange-600" href={`mailto:${hrEmail}`}>{hrEmail}</a>.</li>
        </ul>
      </Message>
    );
  }

  if (!data.linkActive) {
    const submittedBefore = data.status === 'submitted' || data.status === 'approved';
    return (
      <Message
        hrEmail={hrEmail}
        icon={submittedBefore ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <Lock className="h-6 w-6 text-orange-500" />}
        title={submittedBefore ? (data.status === 'approved' ? 'Onboarding approved' : 'Under review') : 'Link not active'}
        text={
          submittedBefore
            ? `Hi ${u.name}, your onboarding details have been submitted${data.status === 'approved' ? ' and approved. Welcome aboard!' : ' and are being reviewed by the administration team.'} If you need to update anything, please write to ${hrEmail}.`
            : `This onboarding link is currently inactive. Please contact ${hrEmail}.`
        }
      />
    );
  }

  const CorrectionBanner = data.correctionNote ? (
    <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-amber-900">HR has asked you to update your form</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-amber-900/90">{data.correctionNote}</p>
        <p className="mt-2 text-xs text-amber-800/80">
          Everything you filled before is still here. Make the changes and submit again.
          {data.correctionRequestedAt ? ` · Requested ${fmtDate(data.correctionRequestedAt)}` : ''}
        </p>
      </div>
    </div>
  ) : null;

  /* -------- registered details (shown on every step after welcome) -------- */

  const registered: [string, React.ReactNode][] = [
    ['Onboarding ID', onboardingId],
    ['Email', u.email],
    ['Mobile', u.number],
    ['Role', u.role],
    ['Department', u.department],
    ['Reporting To', u.reportingSenior],
  ];

  const EmployeeCard = (
    <div className="rounded-2xl border border-[#efe9e3] bg-[#fdfbf9] p-4">
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 border-white bg-orange-100 shadow-sm">
          {form.profileImage ? (
            <img src={form.profileImage} alt="Profile" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xl font-bold text-orange-600">{u.name.charAt(0).toUpperCase()}</div>
          )}
          {uploadingPhoto && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
            </div>
          )}
          {step < REVIEW && (
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={uploadingPhoto}
              className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-tl-lg bg-[#f86306] text-white hover:bg-[#e05705]"
              title={form.profileImage ? 'Change photo' : 'Upload photo'}
            >
              <Camera className="h-3 w-3" />
            </button>
          )}
        </div>
        <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        <div className="min-w-0">
          <p className="truncate text-base font-bold leading-tight text-slate-800">{u.name}</p>
          <p className="truncate text-xs text-slate-500">{[u.role, u.department].filter(Boolean).join(' · ') || 'New employee'}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[#efe9e3] pt-3 md:grid-cols-3 xl:grid-cols-6">
        {registered.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[11px] text-slate-400">{k}</dt>
            <dd className={cn('truncate text-[13px] font-semibold', k === 'Onboarding ID' ? 'text-orange-600' : 'text-slate-800')} title={String(v ?? '')}>{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </div>
  );

  /* -------- welcome -------- */

  if (step === WELCOME) {
    const checklist = [
      'Aadhaar card (front & back) and PAN card',
      'Bank passbook or a cancelled cheque',
      "10th, 12th and Bachelor's marksheets",
      'Permanent and current address, emergency contact',
      'If experienced: offer, experience & relieving letters and last 3 salary slips of your last 1–2 companies',
    ];
    return (
      <Shell
        hrEmail={hrEmail}
        hero={{
          eyebrow: 'People & Culture · New joiner experience',
          title: <>Welcome to UpSkillab, {firstName}!</>,
          text: (
            <>
              <span className="block font-semibold">We’re delighted to have you on board!</span>
              <span className="mt-1 block">Welcome to UpSkillab – a place where talent meets opportunity and people grow together.</span>
              <span className="mt-2 block">
                We’re excited to begin this journey with you. To ensure a smooth joining experience, please complete a few essential details so our HR and
                Administration teams can set up your employee profile, payroll, documentation and workplace access before your first day.
              </span>
            </>
          ),
          extra: (
            <div className="mt-5 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5">Onboarding ID: <strong>{onboardingId ?? '—'}</strong></span>
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1.5"><Clock className="mr-1 inline h-3.5 w-3.5" />Estimated completion time: 10–15 minutes</span>
            </div>
          ),
        }}
      >
        <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="rounded-[18px] border border-[#ece7e1] bg-white p-5 shadow-[0_12px_35px_rgba(67,20,7,0.06)]">
            <p className="text-[13px] font-bold text-slate-800">How it works</p>
            <ol className="mt-3">
              {STEPS.map((s, i) => (
                <li key={s.key} className="flex items-start gap-3 py-2.5">
                  <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-[#e6dfd8] bg-white text-xs font-bold text-slate-500">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-slate-700">{STEP_DETAILS[i].title}</span>
                    <span className="block text-xs text-slate-400">{STEP_DETAILS[i].desc}</span>
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-4 rounded-xl bg-orange-50 p-3.5 text-xs text-slate-600">
              <strong className="mb-1 block text-orange-800">Save as you go</strong>
              Your progress is saved on this device, and you can go back to any step before submitting.
            </div>
          </aside>

          <section className="rounded-[18px] border border-[#ece7e1] bg-white p-6 shadow-[0_12px_35px_rgba(67,20,7,0.06)] md:p-8">
            {CorrectionBanner && <div className="mb-6">{CorrectionBanner}</div>}
            <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-orange-600">Before you start</p>
            <h2 className="mt-1 text-[25px] font-bold text-slate-900">Keep these ready</h2>
            <p className="mb-6 mt-1 text-sm text-slate-500">Having these documents at hand makes the form quick. Clear photos or scans work fine.</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {checklist.map((c) => (
                <li key={c} className="flex gap-2.5 rounded-xl border border-[#efe9e3] bg-[#fdfbf9] p-3.5 text-sm text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-xl border border-orange-100 bg-orange-50/60 p-4 text-[13px] text-slate-600">
              <strong className="text-orange-800">Privacy:</strong> your details are shared securely and are visible only to the HR / administration team.
            </div>
            <div className="mt-7 flex justify-end border-t border-[#efe9e3] pt-5">
              <Button onClick={() => goTo(PERSONAL)} className="h-12 rounded-[10px] bg-[#f86306] px-7 text-sm font-bold text-white shadow-[0_6px_15px_rgba(248,99,6,0.3)] hover:bg-[#e05705]">
                Start onboarding <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </section>
        </div>
      </Shell>
    );
  }

  /* -------- steps -------- */

  const err = (k: string) => errors[k];
  const errAttr = (k: string) => ({ 'data-error': errors[k] ? 'true' : undefined });

  const addressFields = (which: 'address' | 'currentAddress', disabled = false) => {
    const a = form[which];
    const k = (f: string) => `${which}.${f}`;
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Address line 1" required error={err(k('addressLine1'))} className="md:col-span-2">
          <Input {...errAttr(k('addressLine1'))} className={inputCls(err(k('addressLine1')))} value={a.addressLine1} onChange={(e) => setAddr(which, 'addressLine1', e.target.value)} placeholder="House / flat no., building" disabled={disabled} />
        </Field>
        <Field label="Address line 2" error={err(k('addressLine2'))} className="md:col-span-2">
          <Input className={inputCls()} value={a.addressLine2} onChange={(e) => setAddr(which, 'addressLine2', e.target.value)} placeholder="Street, area, landmark" disabled={disabled} />
        </Field>
        <Field label="City" required error={err(k('city'))}>
          <Input {...errAttr(k('city'))} className={inputCls(err(k('city')))} value={a.city} onChange={(e) => setAddr(which, 'city', e.target.value)} disabled={disabled} />
        </Field>
        <Field label="State" required error={err(k('state'))}>
          <Input {...errAttr(k('state'))} className={inputCls(err(k('state')))} value={a.state} onChange={(e) => setAddr(which, 'state', e.target.value)} disabled={disabled} />
        </Field>
        <Field label="Pincode" required error={err(k('pincode'))}>
          <Input {...errAttr(k('pincode'))} inputMode="numeric" className={inputCls(err(k('pincode')))} value={a.pincode} onChange={(e) => setAddr(which, 'pincode', digits(e.target.value, 6))} disabled={disabled} />
        </Field>
        <Field label="Country" required>
          <Input className={inputCls()} value={a.country} onChange={(e) => setAddr(which, 'country', e.target.value)} disabled={disabled} />
        </Field>
      </div>
    );
  };

  const pd = form.personalDetails;

  const personalStep = (
    <div className="space-y-5">
      <Section icon={UserRound} title="Basic details" subtitle="As per your government ID">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Date of birth" required error={err('dateOfBirth')}>
            <Input {...errAttr('dateOfBirth')} type="date" max={new Date().toISOString().slice(0, 10)} className={inputCls(err('dateOfBirth'))} value={pd.dateOfBirth || ''} onChange={(e) => setPD('dateOfBirth', e.target.value)} />
          </Field>
          <Field label="Gender" required error={err('gender')}>
            <div {...errAttr('gender')}>
              <Select value={pd.gender || ''} onValueChange={(v) => setPD('gender', v)}>
                <SelectTrigger className={inputCls(err('gender'))}><SelectValue placeholder="Select gender" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Field>
          <Field label="Blood group" required error={err('bloodGroup')}>
            <div {...errAttr('bloodGroup')}>
              <Select value={pd.bloodGroup || ''} onValueChange={(v) => setPD('bloodGroup', v)}>
                <SelectTrigger className={inputCls(err('bloodGroup'))}><SelectValue placeholder="Select blood group" /></SelectTrigger>
                <SelectContent>{BLOOD_GROUPS.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </Field>
          <Field label="Alternate mobile" error={err('alternateMobile')}>
            <Input {...errAttr('alternateMobile')} inputMode="numeric" className={inputCls(err('alternateMobile'))} value={pd.alternateMobile || ''} onChange={(e) => setPD('alternateMobile', digits(e.target.value, 10))} placeholder="10-digit number" />
          </Field>
        </div>
      </Section>

      <Section icon={MapPin} title="Permanent address">{addressFields('address')}</Section>

      <Section
        icon={Building2}
        title="Current address"
        action={
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <Checkbox checked={form.sameAsPermanent} onCheckedChange={(v) => setForm((f) => ({ ...f, sameAsPermanent: v === true }))} />
            Same as permanent
          </label>
        }
      >
        {form.sameAsPermanent ? (
          <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">{fmtAddress(form.address) || 'Fill your permanent address above.'}</p>
        ) : (
          addressFields('currentAddress')
        )}
      </Section>

      <Section icon={HeartPulse} title="Emergency contact" subtitle="Someone we can reach in case of an emergency">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="Contact person name" required error={err('emergencyContactName')}>
            <Input {...errAttr('emergencyContactName')} className={inputCls(err('emergencyContactName'))} value={pd.emergencyContactName || ''} onChange={(e) => setPD('emergencyContactName', e.target.value)} />
          </Field>
          <Field label="Contact number" required error={err('emergencyContactNumber')}>
            <Input {...errAttr('emergencyContactNumber')} inputMode="numeric" className={inputCls(err('emergencyContactNumber'))} value={pd.emergencyContactNumber || ''} onChange={(e) => setPD('emergencyContactNumber', digits(e.target.value, 10))} placeholder="10-digit number" />
          </Field>
          <Field label="Relation" required error={err('emergencyContactRelation')}>
            <div {...errAttr('emergencyContactRelation')}>
              <Select value={pd.emergencyContactRelation || ''} onValueChange={(v) => setPD('emergencyContactRelation', v)}>
                <SelectTrigger className={inputCls(err('emergencyContactRelation'))}><SelectValue placeholder="Select relation" /></SelectTrigger>
                <SelectContent>{EMERGENCY_RELATIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </Field>
        </div>
      </Section>

      <Section icon={IdCard} title="Identity documents" subtitle="Clear photos or scans, all four corners visible">
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Aadhaar number" required error={err('aadhaarNumber')}>
              <Input {...errAttr('aadhaarNumber')} inputMode="numeric" className={inputCls(err('aadhaarNumber'))} value={pd.aadhaarNumber || ''} onChange={(e) => setPD('aadhaarNumber', digits(e.target.value, 12))} placeholder="12 digits" />
            </Field>
            <div {...errAttr('aadhaarFront')}>
              <FileField label="Aadhaar front" required value={form.documents.aadhaarFront} onChange={(v) => setDoc('aadhaarFront', v)} uploader={uploadFile} error={err('aadhaarFront')} />
            </div>
            <div {...errAttr('aadhaarBack')}>
              <FileField label="Aadhaar back" required value={form.documents.aadhaarBack} onChange={(v) => setDoc('aadhaarBack', v)} uploader={uploadFile} error={err('aadhaarBack')} />
            </div>
          </div>
          <div className="h-px bg-slate-100" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="PAN number" required error={err('panNumber')}>
              <Input {...errAttr('panNumber')} className={cn(inputCls(err('panNumber')), 'uppercase')} value={pd.panNumber || ''} onChange={(e) => setPD('panNumber', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} placeholder="ABCDE1234F" />
            </Field>
            <div {...errAttr('panCard')} className="md:col-span-2">
              <FileField label="PAN card" required value={form.documents.panCard} onChange={(v) => setDoc('panCard', v)} uploader={uploadFile} error={err('panCard')} />
            </div>
          </div>
        </div>
      </Section>
    </div>
  );

  const b = form.bankDetails;
  const bankStep = (
    <Section icon={Landmark} title="Bank details for CTC" subtitle="Your salary will be credited to this account. Use an account in your own name.">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Account holder name" required error={err('accountHolderName')} className="md:col-span-2">
          <Input {...errAttr('accountHolderName')} className={inputCls(err('accountHolderName'))} value={b.accountHolderName} onChange={(e) => setBank('accountHolderName', e.target.value)} placeholder="As printed on passbook" />
        </Field>
        <Field label="Bank name" required error={err('bankName')}>
          <Input {...errAttr('bankName')} className={inputCls(err('bankName'))} value={b.bankName} onChange={(e) => setBank('bankName', e.target.value)} placeholder="e.g. HDFC Bank" />
        </Field>
        <Field label="Branch name" required error={err('branchName')}>
          <Input {...errAttr('branchName')} className={inputCls(err('branchName'))} value={b.branchName} onChange={(e) => setBank('branchName', e.target.value)} />
        </Field>
        <Field label="Account number" required error={err('accountNumber')}>
          <Input {...errAttr('accountNumber')} inputMode="numeric" className={inputCls(err('accountNumber'))} value={b.accountNumber} onChange={(e) => setBank('accountNumber', digits(e.target.value, 18))} />
        </Field>
        <Field label="Confirm account number" required error={err('confirmAccountNumber')}>
          <Input
            {...errAttr('confirmAccountNumber')}
            inputMode="numeric"
            className={inputCls(err('confirmAccountNumber'))}
            value={form.confirmAccountNumber}
            onChange={(e) => setForm((f) => ({ ...f, confirmAccountNumber: digits(e.target.value, 18) }))}
            onPaste={(e) => e.preventDefault()}
            placeholder="Re-enter account number"
          />
          {!err('confirmAccountNumber') && form.confirmAccountNumber && b.accountNumber && (
            form.confirmAccountNumber === b.accountNumber ? (
              <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Account numbers match
              </p>
            ) : (
              <p className="mt-1 text-xs font-medium text-red-600">
                Account numbers do not match – please re-enter the same account number.
              </p>
            )
          )}
        </Field>
        <Field label="IFSC code" required error={err('ifscCode')}>
          <Input {...errAttr('ifscCode')} className={cn(inputCls(err('ifscCode')), 'uppercase')} value={b.ifscCode} onChange={(e) => setBank('ifscCode', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))} placeholder="HDFC0001234" />
        </Field>
        <Field label="Account type" required error={err('accountType')}>
          <div {...errAttr('accountType')}>
            <Select value={b.accountType} onValueChange={(v) => setBank('accountType', v)}>
              <SelectTrigger className={inputCls(err('accountType'))}><SelectValue placeholder="Select account type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Savings">Savings</SelectItem>
                <SelectItem value="Current">Current</SelectItem>
                <SelectItem value="Salary">Salary</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Field>
        <div {...errAttr('passbook')} className="md:col-span-2">
          <FileField label="Passbook front page / cancelled cheque" required value={form.documents.passbook} onChange={(v) => setDoc('passbook', v)} uploader={uploadFile} error={err('passbook')} hint="Must show account number, IFSC and holder name · JPG, PNG or PDF" />
        </div>
      </div>
    </Section>
  );

  const usedOptional = new Set(form.education.slice(REQUIRED_EDU.length).map((r) => r.qualification));
  const educationStep = (
    <div className="space-y-5">
      {form.education.map((row, i) => {
        const req = REQUIRED_EDU[i];
        const k = (f: string) => `edu.${i}.${f}`;
        const complete = !blank(row.instituteName) && !blank(row.boardOrUniversity) && !blank(row.passingYear) && !blank(row.percentageOrCGPA) && (!req || !blank(row.certificate));
        return (
          <Section
            key={i}
            icon={GraduationCap}
            title={req ? req.title : row.qualification || 'Additional qualification'}
            subtitle={req ? 'Required · details and marksheet' : 'Optional'}
            action={
              req ? (
                complete ? <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Complete</span> : null
              ) : (
                <button type="button" onClick={() => setForm((f) => ({ ...f, education: f.education.filter((_, idx) => idx !== i) }))} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Remove">
                  <Trash2 className="h-4 w-4" />
                </button>
              )
            }
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {!req && (
                <Field label="Qualification" required error={err(k('qualification'))} className="md:col-span-2">
                  <div {...errAttr(k('qualification'))}>
                    <Select value={row.qualification} onValueChange={(v) => setEdu(i, 'qualification', v)}>
                      <SelectTrigger className={inputCls(err(k('qualification')))}><SelectValue placeholder="Select qualification" /></SelectTrigger>
                      <SelectContent>{OPTIONAL_QUALIFICATIONS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </Field>
              )}
              <Field label={req ? req.institute : 'Institute name'} required error={err(k('instituteName'))}>
                <Input {...errAttr(k('instituteName'))} className={inputCls(err(k('instituteName')))} value={row.instituteName} onChange={(e) => setEdu(i, 'instituteName', e.target.value)} />
              </Field>
              <Field label={req ? req.board : 'Board / University'} required error={err(k('boardOrUniversity'))}>
                <Input {...errAttr(k('boardOrUniversity'))} className={inputCls(err(k('boardOrUniversity')))} value={row.boardOrUniversity} onChange={(e) => setEdu(i, 'boardOrUniversity', e.target.value)} placeholder={i === 0 ? 'e.g. CBSE' : undefined} />
              </Field>
              <Field label="Passing year" required error={err(k('passingYear'))}>
                <Input {...errAttr(k('passingYear'))} inputMode="numeric" className={inputCls(err(k('passingYear')))} value={row.passingYear} onChange={(e) => setEdu(i, 'passingYear', digits(e.target.value, 4))} placeholder="YYYY" />
              </Field>
              <Field label="Percentage / CGPA" required error={err(k('percentageOrCGPA'))}>
                <Input {...errAttr(k('percentageOrCGPA'))} className={inputCls(err(k('percentageOrCGPA')))} value={row.percentageOrCGPA} onChange={(e) => setEdu(i, 'percentageOrCGPA', e.target.value)} placeholder="e.g. 82% or 8.4 CGPA" />
              </Field>
              <div {...errAttr(k('certificate'))} className="md:col-span-2">
                <FileField
                  label={req ? 'Marksheet' : 'Certificate / marksheet'}
                  required={!!req}
                  value={row.certificate}
                  onChange={(v) => setEdu(i, 'certificate', v)}
                  uploader={uploadFile}
                  error={err(k('certificate'))}
                  hint={req && i === 2 ? 'Final-year marksheet or degree certificate · JPG, PNG or PDF' : undefined}
                />
              </div>
            </div>
          </Section>
        );
      })}
      <button
        type="button"
        onClick={() => setForm((f) => ({ ...f, education: [...f.education, emptyEdu(OPTIONAL_QUALIFICATIONS.find((q) => !usedOptional.has(q)) || 'Other')] }))}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-4 text-sm font-medium text-slate-500 hover:border-orange-300 hover:text-orange-600"
      >
        <Plus className="h-4 w-4" /> Add another qualification (Diploma, Master's…)
      </button>
    </div>
  );

  const exp = form.experience;
  const experienceStep = (
    <div className="space-y-5">
      <Section icon={BriefcaseBusiness} title="Work experience" subtitle="Tell us if this is your first job, or add your last one or two companies">
        <div {...errAttr('isFresher')} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { v: true, title: 'I am a fresher', desc: 'This is my first job – nothing to add', icon: Sparkles },
            { v: false, title: 'I have work experience', desc: 'Add your last 1–2 companies', icon: BriefcaseBusiness },
          ].map((o) => {
            const active = exp.isFresher === o.v;
            const Icon = o.icon;
            return (
              <button
                key={String(o.v)}
                type="button"
                onClick={() => setExp({ isFresher: o.v, companies: o.v ? [] : exp.companies.length ? exp.companies : [emptyCompany()] })}
                className={cn(
                  'flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-colors',
                  active ? 'border-orange-500 bg-orange-50' : 'border-slate-200 hover:border-orange-200',
                )}
              >
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', active ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500')}>
                  <Icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-800">{o.title}</span>
                  <span className="block text-xs text-slate-500">{o.desc}</span>
                </span>
              </button>
            );
          })}
        </div>
        {err('isFresher') && <p className="mt-2 text-xs text-red-600">{err('isFresher')}</p>}
      </Section>

      {exp.isFresher === false &&
        exp.companies.map((c, i) => {
          const k = (s: string) => `exp.${i}.${s}`;
          return (
            <Section
              key={i}
              icon={Building2}
              title={i === 0 ? 'Most recent company' : 'Previous company'}
              subtitle={i === 0 ? 'Your last / current employer' : 'The company before that'}
              action={
                exp.companies.length > 1 ? (
                  <button type="button" onClick={() => setExp({ companies: exp.companies.filter((_, idx) => idx !== i) })} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500" title="Remove">
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null
              }
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Field label="Company name" required error={err(k('companyName'))}>
                  <Input {...errAttr(k('companyName'))} className={inputCls(err(k('companyName')))} value={c.companyName} onChange={(e) => setCompany(i, { companyName: e.target.value })} />
                </Field>
                <Field label="Designation" required error={err(k('designation'))}>
                  <Input {...errAttr(k('designation'))} className={inputCls(err(k('designation')))} value={c.designation} onChange={(e) => setCompany(i, { designation: e.target.value })} />
                </Field>
                <Field label="CTC (₹ per year)" required error={err(k('ctc'))}>
                  <Input {...errAttr(k('ctc'))} inputMode="numeric" className={inputCls(err(k('ctc')))} value={c.ctc} onChange={(e) => setCompany(i, { ctc: digits(e.target.value, 9) })} placeholder="e.g. 360000" />
                </Field>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div {...errAttr(k('offerLetter'))}>
                  <FileField label="Offer letter" required value={c.offerLetter} onChange={(v) => setCompany(i, { offerLetter: v })} uploader={uploadFile} error={err(k('offerLetter'))} />
                </div>
                <div {...errAttr(k('experienceLetter'))}>
                  <FileField
                    label="Experience letter"
                    required={i > 0}
                    value={c.experienceLetter}
                    onChange={(v) => setCompany(i, { experienceLetter: v })}
                    uploader={uploadFile}
                    error={err(k('experienceLetter'))}
                    hint={i === 0 ? 'Upload if you have it (you may still be serving notice)' : undefined}
                  />
                </div>
                <div {...errAttr(k('relievingLetter'))}>
                  <FileField
                    label="Relieving letter"
                    required={i > 0}
                    value={c.relievingLetter}
                    onChange={(v) => setCompany(i, { relievingLetter: v })}
                    uploader={uploadFile}
                    error={err(k('relievingLetter'))}
                    hint={i === 0 ? 'Upload if you have it (you may still be serving notice)' : undefined}
                  />
                </div>
              </div>
              <div className="mt-5">
                <p className="mb-2 text-sm font-medium text-slate-700">Last 3 salary slips <span className="text-red-500">*</span></p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {c.salarySlips.map((s, j) => (
                    <div key={j} {...errAttr(k(`slip${j}`))}>
                      <FileField label={['Latest month', 'Previous month', 'Month before'][j]} required value={s} onChange={(v) => setSlip(i, j, v)} uploader={uploadFile} error={err(k(`slip${j}`))} />
                    </div>
                  ))}
                </div>
              </div>
            </Section>
          );
        })}

      {exp.isFresher === false && exp.companies.length < MAX_COMPANIES && (
        <button
          type="button"
          onClick={() => setExp({ companies: [...exp.companies, emptyCompany()] })}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 py-4 text-sm font-medium text-slate-500 hover:border-orange-300 hover:text-orange-600"
        >
          <Plus className="h-4 w-4" /> Add the company before that (max {MAX_COMPANIES})
        </button>
      )}
    </div>
  );

  const editBtn = (target: number) => (
    <Button type="button" variant="ghost" size="sm" onClick={() => goTo(target)} className="h-8 text-orange-600 hover:bg-orange-50 hover:text-orange-700">
      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
    </Button>
  );

  const reviewStep = (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-orange-200 bg-orange-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-800">Review your details</p>
          <p className="text-xs text-slate-600">Please check everything carefully. You can't change it after submitting.</p>
        </div>
        <Button variant="outline" onClick={() => goTo(PERSONAL)} className="rounded-lg border-orange-300 bg-white text-orange-700 hover:bg-orange-50">
          <Pencil className="mr-2 h-4 w-4" /> Edit from start
        </Button>
      </div>

      <Section icon={UserRound} title="Personal information" action={editBtn(PERSONAL)}>
        <dl className="divide-y divide-slate-100">
          <ReviewRow label="Date of birth" value={fmtDate(pd.dateOfBirth)} />
          <ReviewRow label="Gender" value={pd.gender} />
          <ReviewRow label="Blood group" value={pd.bloodGroup} />
          <ReviewRow label="Alternate mobile" value={pd.alternateMobile} />
          <ReviewRow label="Permanent address" value={fmtAddress(form.address)} />
          <ReviewRow label="Current address" value={form.sameAsPermanent ? 'Same as permanent address' : fmtAddress(form.currentAddress)} />
          <ReviewRow label="Emergency contact" value={[pd.emergencyContactName, pd.emergencyContactRelation && `(${pd.emergencyContactRelation})`, pd.emergencyContactNumber].filter(Boolean).join(' ')} />
          <ReviewRow label="Aadhaar" value={<span className="flex flex-wrap items-center gap-2">{mask(pd.aadhaarNumber)} <DocLink url={form.documents.aadhaarFront} label="Front" /> <DocLink url={form.documents.aadhaarBack} label="Back" /></span>} />
          <ReviewRow label="PAN" value={<span className="flex flex-wrap items-center gap-2">{pd.panNumber} <DocLink url={form.documents.panCard} label="PAN card" /></span>} />
        </dl>
      </Section>

      <Section icon={Landmark} title="Bank details for CTC" action={editBtn(BANK)}>
        <dl className="divide-y divide-slate-100">
          <ReviewRow label="Account holder" value={b.accountHolderName} />
          <ReviewRow label="Bank / branch" value={[b.bankName, b.branchName].filter(Boolean).join(' · ')} />
          <ReviewRow label="Account number" value={mask(b.accountNumber)} />
          <ReviewRow label="IFSC" value={b.ifscCode} />
          <ReviewRow label="Account type" value={b.accountType} />
          <ReviewRow label="Passbook / cheque" value={<DocLink url={form.documents.passbook} label="View document" />} />
        </dl>
      </Section>

      <Section icon={GraduationCap} title="Education" action={editBtn(EDUCATION)}>
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-5 py-2.5 font-medium">Qualification</th>
                <th className="px-3 py-2.5 font-medium">Institute</th>
                <th className="px-3 py-2.5 font-medium">Board / University</th>
                <th className="px-3 py-2.5 font-medium">Year</th>
                <th className="px-3 py-2.5 font-medium">Score</th>
                <th className="px-5 py-2.5 font-medium">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {form.education.filter((r, i) => i < REQUIRED_EDU.length || !blank(r.instituteName)).map((r, i) => (
                <tr key={i}>
                  <td className="px-5 py-3 font-medium text-slate-800">{r.qualification}</td>
                  <td className="px-3 py-3 text-slate-700">{r.instituteName}</td>
                  <td className="px-3 py-3 text-slate-700">{r.boardOrUniversity}</td>
                  <td className="px-3 py-3 text-slate-700">{r.passingYear}</td>
                  <td className="px-3 py-3 text-slate-700">{r.percentageOrCGPA}</td>
                  <td className="px-5 py-3">{r.certificate ? <DocLink url={r.certificate} label="View" /> : <span className="text-xs text-slate-400">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section icon={BriefcaseBusiness} title="Work experience" action={editBtn(EXPERIENCE)}>
        {exp.isFresher ? (
          <p className="text-sm text-slate-700">Fresher – this is my first job.</p>
        ) : (
          <div className="space-y-4">
            {exp.companies.map((c, i) => (
              <dl key={i} className="divide-y divide-slate-100 rounded-xl border border-slate-100 px-3">
                <ReviewRow label={i === 0 ? 'Most recent company' : 'Previous company'} value={<b>{c.companyName}</b>} />
                <ReviewRow label="Designation" value={c.designation} />
                <ReviewRow label="CTC (per year)" value={c.ctc ? `₹${Number(c.ctc).toLocaleString('en-IN')}` : ''} />
                <ReviewRow
                  label="Documents"
                  value={
                    <span className="flex flex-wrap items-center gap-2">
                      <DocLink url={c.offerLetter} label="Offer letter" />
                      {c.experienceLetter ? <DocLink url={c.experienceLetter} label="Experience letter" /> : <span className="text-xs text-slate-400">No experience letter</span>}
                      {c.relievingLetter ? <DocLink url={c.relievingLetter} label="Relieving letter" /> : <span className="text-xs text-slate-400">No relieving letter</span>}
                      {c.salarySlips.map((s, j) => <DocLink key={j} url={s} label={`Salary slip ${j + 1}`} />)}
                    </span>
                  }
                />
              </dl>
            ))}
          </div>
        )}
      </Section>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="flex cursor-pointer items-start gap-3">
          <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} disabled={submitting} className="mt-0.5" />
          <span className="text-sm leading-relaxed text-slate-600">
            I hereby declare that the information and documents provided above are true and correct to the best of my knowledge. I understand
            that any false information may lead to cancellation of my employment.
          </span>
        </label>
      </div>
    </div>
  );

  const stepMeta: Record<number, { title: string; subtitle: string }> = {
    [PERSONAL]: { title: 'Personal information', subtitle: 'Tell us about yourself and upload your ID proofs.' },
    [BANK]: { title: 'Bank details for CTC', subtitle: 'Where your salary will be credited.' },
    [EDUCATION]: { title: 'Education', subtitle: "Add your 10th, 12th and Bachelor's details with marksheets." },
    [EXPERIENCE]: { title: 'Work experience', subtitle: 'Fresher, or your last 1–2 companies with letters and salary slips.' },
    [REVIEW]: { title: 'Preview & submit', subtitle: 'One last look before sending it to HR.' },
  };

  const progress = Math.round((step / STEPS.length) * 100);
  const nextLabel = step < REVIEW ? STEP_DETAILS[step].title : '';
  const backLabel = step === PERSONAL ? 'Welcome' : STEP_DETAILS[step - 2].title;

  return (
    <Shell
      hrEmail={hrEmail}
      hero={{
        eyebrow: `Step ${step} of ${STEPS.length} · ${STEP_DETAILS[step - 1].title}`,
        title: <>Hi {firstName}, let’s finish your onboarding</>,
        text: 'Use the details shown on your official documents. You can move back to review anything before submitting.',
      }}
    >
      <div ref={topRef} className="grid scroll-mt-6 items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Progress + steps */}
        <aside className="rounded-[18px] border border-[#ece7e1] bg-white p-4 shadow-[0_12px_35px_rgba(67,20,7,0.06)] sm:p-5 lg:sticky lg:top-4">
          <div className="flex items-center justify-between text-[13px] font-bold">
            <span className="text-slate-800">Your onboarding</span>
            <span className="text-orange-600">{progress}%</span>
          </div>
          <div className="mb-4 mt-3 h-[7px] overflow-hidden rounded-full bg-[#f1ece7]">
            <div className="h-full rounded-full bg-gradient-to-r from-[#f86306] to-amber-400 transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
          <VerticalStepper step={step} onJump={(n) => n < step && goTo(n)} />
          <div className="mt-5 hidden rounded-xl bg-orange-50 p-3.5 text-xs text-slate-600 lg:block">
            <strong className="mb-1 block text-orange-800">{step === REVIEW ? 'Almost there!' : 'Need help?'}</strong>
            {step === REVIEW
              ? 'Check everything once more. After you submit, HR will verify your details and documents.'
              : 'Our HR team is happy to help with any question about your onboarding.'}
            <a href={`mailto:${hrEmail}`} className="mt-2 flex items-center gap-1.5 font-semibold text-orange-700 hover:underline">
              <Mail className="h-3.5 w-3.5" /> {hrEmail}
            </a>
          </div>
        </aside>

        {/* Main panel */}
        <section className="min-w-0 rounded-[18px] border border-[#ece7e1] bg-white p-5 shadow-[0_12px_35px_rgba(67,20,7,0.06)] sm:p-7 md:p-8">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-orange-600">
            Step {String(step).padStart(2, '0')} · {STEP_DETAILS[step - 1].title}
          </p>
          <h2 className="mt-1 text-[25px] font-bold leading-tight text-slate-900">{stepMeta[step].title}</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">{stepMeta[step].subtitle}</p>

          <div className="space-y-5">
            {EmployeeCard}
            {CorrectionBanner}
            {step === PERSONAL && personalStep}
            {step === BANK && bankStep}
            {step === EDUCATION && educationStep}
            {step === EXPERIENCE && experienceStep}
            {step === REVIEW && reviewStep}
          </div>

          {/* Actions */}
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#efe9e3] pt-5">
            <Button
              variant="ghost"
              onClick={() => goTo(step - 1)}
              disabled={submitting}
              className="h-11 rounded-[10px] bg-[#f3efeb] px-4 text-[13px] font-bold text-slate-600 hover:bg-[#ebe5df] sm:px-5"
            >
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Back to {backLabel}</span>
            </Button>
            {step < REVIEW ? (
              <Button
                onClick={next}
                className="h-11 rounded-[10px] bg-[#f86306] px-5 text-[13px] font-bold text-white shadow-[0_6px_15px_rgba(248,99,6,0.3)] hover:bg-[#e05705] sm:px-6"
              >
                {step === EXPERIENCE ? 'Save & preview' : 'Continue'}
                <span className="ml-1 hidden font-normal text-orange-100 sm:inline">· {nextLabel}</span>
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <div className="flex flex-col items-end gap-1">
                <Button
                  onClick={handleSubmit}
                  disabled={submitting || !confirmed}
                  className="h-11 rounded-[10px] bg-[#f86306] px-6 text-[13px] font-bold text-white shadow-[0_6px_15px_rgba(248,99,6,0.3)] hover:bg-[#e05705] disabled:bg-slate-300 disabled:shadow-none"
                >
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  Submit onboarding
                </Button>
                {!confirmed && <span className="text-[11px] text-slate-500">Tick the declaration above to submit</span>}
              </div>
            )}
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Briefcase className="h-3.5 w-3.5" /> Your progress is saved on this device automatically.
          </p>
        </section>
      </div>
    </Shell>
  );
}

const STEP_DETAILS = [
  { title: 'Personal information', desc: 'Address, emergency contact, ID proofs' },
  { title: 'Bank details', desc: 'Salary account & passbook' },
  { title: 'Education', desc: "10th, 12th & Bachelor's marksheets" },
  { title: 'Work experience', desc: 'Fresher, or last 1–2 companies' },
  { title: 'Review & submit', desc: 'Check and send to HR' },
];

function VerticalStepper({ step, onJump }: { step: number; onJump: (n: number) => void }) {
  return (
    <ol className="grid grid-cols-5 gap-1 lg:block">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const done = step > n;
        const active = step === n;
        return (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => onJump(n)}
              disabled={!done}
              title={done ? 'Completed · click to edit' : STEP_DETAILS[i].desc}
              className={cn(
                'flex w-full flex-col items-center gap-1 rounded-xl py-2 text-center text-[10px] transition-colors lg:flex-row lg:gap-3 lg:px-2 lg:py-2.5 lg:text-left lg:text-[13px]',
                active ? 'font-bold text-orange-600' : done ? 'text-emerald-600 hover:bg-emerald-50/60' : 'cursor-default text-slate-400',
              )}
            >
              <span
                className={cn(
                  'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border bg-white text-xs font-bold',
                  active && 'border-orange-300 bg-orange-50 text-orange-600',
                  done && 'border-emerald-200 bg-emerald-50 text-emerald-600',
                  !active && !done && 'border-[#e6dfd8] text-slate-400',
                )}
              >
                {done ? '✓' : n}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block lg:hidden">{s.label}</span>
                <span className="hidden lg:block">{STEP_DETAILS[i].title}</span>
                <span className="hidden text-[11px] font-normal text-slate-400 lg:block">
                  {done ? 'Completed · click to edit' : active ? 'In progress' : STEP_DETAILS[i].desc}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
