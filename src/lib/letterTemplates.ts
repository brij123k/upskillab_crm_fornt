/**
 * HTML for the letter pages (rendered inside the letterhead body, 640 x 860
 * px). Every value is escaped. HR can still edit the text before the PDF
 * is generated.
 */
import { flowLetterPages } from './letterFlow';

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

const inr = (n?: number | null) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

/** "1 December 2026" */
export const longDate = (d?: string | Date | null) => {
  if (!d) return '';
  const date = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00+05:30`) : new Date(d);
  return Number.isNaN(date.getTime()) ? String(d) : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
};

export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

export interface Signatory {
  name: string;
  title: string;
  /** Company name used in the letter text. */
  company?: string;
}

export const DEFAULT_SIGNATORY: Signatory = { name: '', title: 'Human Resources', company: 'Upskillab' };

const SIGNATORY_KEY = 'letter-signatory';
export function loadSignatory(): Signatory {
  try {
    const v = JSON.parse(localStorage.getItem(SIGNATORY_KEY) || 'null');
    if (v && typeof v === 'object') return { ...DEFAULT_SIGNATORY, ...v };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_SIGNATORY };
}
export function saveSignatory(s: Signatory) {
  try {
    localStorage.setItem(SIGNATORY_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

const header = (ref: string, date: string) => `<p class="r">Date: ${esc(longDate(date))}<br>Ref. No.: ${esc(ref || '—')}</p>`;
const sign = (s: Signatory) =>
  `<p class="sign">Yours sincerely,</p><p>For <b>${esc(s.company || 'Upskillab')}</b><br><br><br>${esc(s.name || 'Authorised Signatory')}<br>${esc(s.title || 'Human Resources')}</p>`;

export interface EmployeeLetterData {
  name: string;
  firstName?: string;
  employeeId?: number | string;
  designation?: string;
  department?: string;
  reportingSenior?: string;
  address?: string;
  dateOfJoining?: string | null;
  gender?: string;
}

/* ------------------------------------------------------------------ */
/* offer letter (appointment letter, 7 pages)                          */
/* ------------------------------------------------------------------ */

export interface OfferLetterInput {
  employee: EmployeeLetterData;
  number: string;
  date: string;
  designation: string;
  department?: string;
  joiningDate: string;
  annualCtc: number;
  /** Performance pay included in the CTC (per year). */
  variablePay?: number;
  location: string;
  probationMonths: number;
  noticeDays: number;
  /** Courts for disputes, e.g. "Noida, Uttar Pradesh". */
  jurisdiction?: string;
  respondBy?: string;
  salary?: {
    earnings?: { name: string; monthly: number; annual: number }[];
    employerContributions?: { name: string; monthly: number; annual: number; inCtc?: boolean }[];
    deductions?: { name: string; monthly: number; annual: number }[];
    /** Employer PF is part of the CTC: only those employer rows belong in the CTC table. */
    employerPfInCtc?: boolean;
    grossMonthly?: number;
    netMonthly?: number;
    /** Full breakup from the server (payroll-calc) – used for Annexure I. */
    breakup?: AnnexureBreakup | null;
  } | null;
  signatory: Signatory;
}

/* ------------------------------------------------------------------ */
/* Annexure I – compensation details (offer letter + printout)         */
/* ------------------------------------------------------------------ */

export interface AnnexureLine {
  key?: string;
  name: string;
  percent?: number;
  monthly: number;
  annual: number;
  note?: string;
  inCtc?: boolean;
}

/** The salary breakup as returned by the server. Nothing is calculated here. */
export interface AnnexureBreakup {
  annualCtc: number;
  monthlyCtc: number;
  earnings: AnnexureLine[];
  grossMonthly: number;
  grossAnnual: number;
  deductions: AnnexureLine[];
  totalDeductionsMonthly: number;
  totalDeductionsAnnual: number;
  netMonthly: number;
  netAnnual: number;
  employerContributions: AnnexureLine[];
  employerPfInCtc?: boolean;
  totalCtcMonthly?: number;
  totalCtcAnnual?: number;
  categoryNote?: string;
}

export interface AnnexureInput {
  employee: EmployeeLetterData;
  designation?: string;
  joiningDate?: string | null;
  annualCtc: number;
  variablePay?: number;
  breakup?: AnnexureBreakup | null;
  /** Salary structure effective date (printout). */
  effectiveFrom?: string | null;
  /** Printout only: letter date / reference shown at the top. */
  date?: string;
  number?: string;
  /** Text block under the table (e.g. variable pay terms). */
  extraHtml?: string;
  signature: 'employee' | 'company' | 'both';
  signatory?: Signatory;
}

/** Annexure I page: employee facts + CTC breakup (monthly and annual) in the CTC order. */
export function compensationAnnexureHtml(d: AnnexureInput): string {
  const e = d.employee;
  const b = d.breakup || null;
  const variable = Math.max(0, Number(d.variablePay) || 0);
  const fixed = Math.max(0, d.annualCtc - variable);
  const rupees = (n?: number | null) => `₹${amount(n)}`;
  const row = (name: string, m: number, a: number, opts: { cls?: string; minus?: boolean } = {}) =>
    `<tr${opts.cls ? ` class="${opts.cls}"` : ''}><td>${name}</td><td class="n">${opts.minus ? '− ' : ''}${esc(rupees(m))}</td><td class="n">${opts.minus ? '− ' : ''}${esc(rupees(a))}</td></tr>`;

  const facts = [
    ['Name', `<b>${esc(e.name)}</b>`],
    ['Designation', esc(d.designation || e.designation || '—')],
    e.department ? ['Department', esc(e.department)] : null,
    ['Date of Joining', esc(longDate(d.joiningDate || e.dateOfJoining) || '—')],
    d.effectiveFrom ? ['Salary effective from', esc(longDate(d.effectiveFrom))] : null,
    ['Annual Cost to Company (CTC)', `<b>${esc(rupees(d.annualCtc))}</b>`],
    b ? ['Monthly CTC', esc(rupees(b.monthlyCtc))] : null,
    variable ? ['Fixed Compensation (per year)', esc(rupees(fixed))] : null,
    variable ? ['Variable Compensation (per year)', esc(rupees(variable))] : null,
    b ? ['Monthly Net Take Home (approx.)', esc(rupees(b.netMonthly))] : null,
  ].filter(Boolean) as string[][];
  const factRows = facts.map(([k, v]) => `<tr><td><b>${k}</b></td><td class="c">${v}</td></tr>`).join('');

  let table: string;
  if (b) {
    const inCtc = !!b.employerPfInCtc;
    const ctcEmployer = (b.employerContributions || []).filter((l) => inCtc && l.inCtc);
    const otherEmployer = (b.employerContributions || []).filter((l) => !(inCtc && l.inCtc));
    const totalCtcM = b.totalCtcMonthly ?? b.monthlyCtc;
    const totalCtcA = b.totalCtcAnnual ?? totalCtcM * 12;
    const body = [
      ...b.earnings.map((l) => row(esc(l.name), l.monthly, l.annual)),
      row('<b>Gross Salary</b>', b.grossMonthly, b.grossAnnual, { cls: 'total' }),
      ...ctcEmployer.map((l) => row(esc(l.name), l.monthly, l.annual)),
      inCtc ? row('<b>Total CTC</b>', totalCtcM, totalCtcA, { cls: 'total' }) : '',
      ...b.deductions.map((l) => row(esc(l.key === 'pf' ? 'Employee PF Deduction' : l.name), l.monthly, l.annual, { minus: true })),
      row('<b>Net Take Home</b>', b.netMonthly, b.netAnnual, { cls: 'total net' }),
      ...(otherEmployer.length
        ? [`<tr><td colspan="3"><i>Paid by the company ${inCtc ? 'on top of the CTC' : 'in addition'}</i></td></tr>`, ...otherEmployer.map((l) => row(esc(l.name), l.monthly, l.annual))]
        : []),
    ].join('');
    table = `<table class="lh-table ann-table">
  <thead><tr><th>Salary Component</th><th class="n">Monthly</th><th class="n">Annual</th></tr></thead>
  <tbody>${body}</tbody>
</table>`;
  } else {
    table = `<table class="lh-table">
  <thead><tr><th>Salary Component</th><th class="n">Annual</th></tr></thead>
  <tbody><tr><td>FIXED SALARY</td><td class="n">${esc(amount(fixed))}</td></tr>
  <tr><td>PF / TDS / OTHER DEDUCTIONS</td><td class="n c">As per Rules</td></tr></tbody>
</table>`;
  }

  return `<div class="dense">
${d.number ? header(d.number, d.date || todayIso()) : d.date ? `<p class="r">Date: ${esc(longDate(d.date))}</p>` : ''}
<h3 class="ann">Annexure I – Compensation Details</h3>
<table class="lh-table kv">${factRows}</table>
${table}
${d.extraHtml || ''}
${d.signature !== 'company' ? empSign(e.name) : ''}
</div>`;
}

/** "[Employee's Signature]" line at the end of each page. */
const empSign = (name: string) => `<p class="esig"><span class="esig-name">${esc(name)}</span><br>[Employee’s Signature]</p>`;

const amount = (n?: number | null) => Math.round(Number(n) || 0).toLocaleString('en-IN');

export async function offerLetterPages(d: OfferLetterInput): Promise<string[]> {
  const e = d.employee;
  const co = d.signatory.company || 'Upskillab';
  const notice = Number(d.noticeDays) || 30;
  const noticeWords = notice === 30 ? '30 (thirty) days’' : `${notice} days’`;
  const monthText = notice === 30 ? '1 (one) month’s' : `${notice} days’`;
  const variable = Math.max(0, Number(d.variablePay) || 0);
  const court = d.jurisdiction || d.location || 'Noida, Uttar Pradesh';

  const page1 = `<div class="dense">
${header(d.number, d.date)}
<h3 class="t">OFFER LETTER</h3>
<p><b>Name: ${esc(e.name)}</b>${e.address ? `<br><b>Address: ${esc(e.address)}</b>` : ''}</p>
<p><b>Dear ${esc(e.name)},</b></p>
<p class="ind">With reference to your application and subsequent discussions you had with us, we are pleased to offer you an appointment in our company, on the following Terms and Conditions:</p>
<h4>1. Date of Joining &amp; Work Location:</h4>
<p class="ind">Your appointment becomes effective from the date of joining the services of the Company, which date shall be not later than <b>${esc(longDate(d.joiningDate))}</b>.</p>
<p class="ind">Your work location would be <b>${esc(d.location)}</b> or any other location as assigned by the Company. The Company reserves the right to transfer you to any location, as the Company may deem fit, from time to time.</p>
<h4>2. Department, Designation &amp; Reporting Manager:</h4>
<p class="ind">${d.department ? `Department: <b>${esc(d.department)}</b><br>` : ''}Designation: <b>${esc(d.designation)}</b>${e.reportingSenior ? `<br>Reporting Manager: <b>${esc(e.reportingSenior)}</b>` : ''}</p>
<h4>3. Cost to the Company:</h4>
<p class="ind">Your annual Compensation including Performance Pay and Benefits is <b>Rs.${esc(amount(d.annualCtc))}/-</b>. Your salary comprises of a Fixed Compensation${variable ? ', Variable Compensation' : ''} and Other benefits (Refer <b>Annexure 1</b> for detailed breakup). Your salary will be revised yearly based on your satisfactory performance in the company determined at the sole discretion of the Company.</p>
<p class="ind">You will be on probation for ${esc(d.probationMonths)} months from the date of joining; on successful completion your employment will be confirmed in writing.</p>
<p>The Company shall be entitled to deduct from the above remuneration payable to you, the following contractual, statutory and compulsory deductions:</p>
<ol class="alpha">
  <li>Provident Fund</li>
  <li>Income tax deducted at source at the rates applicable;</li>
  <li>Employment / professional taxes;</li>
  <li>Dues to Company including loans and advances</li>
  <li>Or any other applicable statutory deductions</li>
</ol>
<p>The Income Tax Liability with regards your salary and perks will be your liability, and will be governed by the tax laws of the country as applicable from time to time.</p>
</div>`;

  const page2 = `<div class="dense">
<p class="ind"><b>Other Benefits</b></p>
<ul class="ind">
  <li><b>Health Insurance Scheme</b><br>You are covered by the group Health Insurance Scheme of the Company, as per the policy in force. This insurance entitles you to hospitalization cover as per the policy terms. The premium for the same will be borne by the Company.</li>
  <li><b>Expense Reimbursement</b><br>In addition to the aforementioned salary, you shall be paid the expenses incurred by you on behalf of the Company or its clients as authorized, in connection with the duties executed by you, and upon presenting supporting vouchers/documents. The Expense Policy applicable to you will be shared with you on joining.</li>
</ul>
<h4>4. Company Policies:</h4>
<p class="ind">You will be governed by the Company’s policies, regulations and procedures on the office timings, anti-sexual harassment, leave, travel, transfers, misconduct etc., presently in force or as introduced/amended from time to time. You are eligible for leave as per the Company’s leave policy, which can be viewed in your ‘${esc(co)} CRM’ account and/or the ‘Employee’s Handbook’ provided to you.</p>
<h4>5. Retirement Age:</h4>
<p class="ind">The age of Superannuation of an employee from Company Service is 60 years. You shall however, during your employment be required to be medically fit for the work for which you have been employed. As to whether an employee is medically fit, is an issue that will be professionally determined by the Company and the employee shall be bound by such determination. You will accordingly undergo periodic medical examination as and when intimated to you by the Company. The Company shall have the right to terminate your services immediately, in the event you are found to be medically unfit to perform your duties and responsibilities.</p>
</div>`;

  const page3 = `<div class="dense">
<h4>6. Termination:</h4>
<p class="ind">Your services may be terminated in the following manner:</p>
<ol class="roman">
  <li>The Company will be entitled to terminate your services by giving you ${monthText} notice in writing, or by payment of ${monthText} salary in lieu of such notice. In the event you desire to leave the services of the Company, you will be required to give the Company ${monthText} notice in writing or ${monthText} salary in lieu of such notice.</li>
  <li>In the event of termination on disciplinary grounds including but not limited to embezzlement, fraud, gross negligence, willful misconduct, or a material violation of Company policies or you are found to be absconding from the services of the Company or for any other reasons causing grievous loss / damage / disrepute to the Company / associates, your termination will be immediate and without any notice or compensation.</li>
  <li>In the event of your resignation from the services of the Company, you will be required to give the Company ${noticeWords} written notice. The notice period has to be served in full, unless otherwise agreed by the Company in writing. In case of failure to give the above notice period, the Company shall have the right to deduct the salary in lieu of the notice period and you will not be eligible to be hired by the Company in future. You shall, on ceasing to be the employee of the Company for any reason and in addition to the obligations under the Non-Disclosure and Confidential Information Agreement, forthwith return all Company properties, movable and immovable, including all Company information and data in any form, files, reports, memoranda, software, credit cards, door and file keys, computer access codes, laptops, desktops, and such other property which you received or in possession or prepared in connection with your employment with the Company.</li>
</ol>
<p class="ind">You hereby agree and acknowledge that, in the event that you resign from the services of the Company within 30 (thirty) days from the date of signing this letter, you will not be entitled to receive an experience letter from the Company.</p>
<h4>7. Confidential Information:</h4>
<p class="ind">As an employee, you may come in to possession of information confidential to the Company and agree to keep confidential, the Company’s proprietary and confidential information obtained at any time during the period of your employment in the Company. Confidential information includes, and is not limited to; course material, videos, financial documents, student and lead data and other relevant documents. You shall not disclose such Confidential Information to any person. You shall not make any copies of the Confidential Information. You shall not disclose, reproduce or use any Confidential Information for any purpose except solely in connection with your performance in the Company. Your obligations with respect to confidentiality shall be more fully detailed under the Non-Disclosure and Confidential Information Agreement executed by you with the Company and you shall at all times be bound by the provisions laid therein.</p>
</div>`;

  const page4 = `<div class="dense">
<h4>8. Intellectual Property Rights:</h4>
<p class="ind">All the Intellectual Property Rights in the material developed by you, class material and related documents shall at all times remain the property of ${esc(co)}. You shall provide all assistance and execute all deeds and documents required to vest the Intellectual Property Rights with ${esc(co)}. In the event any of the Intellectual Property Rights are not assignable under applicable laws, you shall provide exclusive, transferable, assignable, royalty-free right in such Intellectual Property in perpetuity to ${esc(co)}. You shall not assert any right, title and interest over such Intellectual Property Rights.</p>
<h4>9. Indemnity:</h4>
<p class="ind">You hereby agree to indemnify and keep indemnified and hold the Company harmless from and against any loss, claim, damage, costs, taxes, duties, additions, penalties, interest thereon or expenses of any kind, including reasonable attorney’s fees, incurred/sustained or caused to be incurred/sustained by the Company on account of:</p>
<ol class="alpha">
  <li>Any act or omission by you;</li>
  <li>Contravention of any of the terms, conditions, covenants of this letter or the Non-Disclosure and Confidential Information Agreement;</li>
  <li>Any representation or warranty or information furnished to the Company found to be false;</li>
  <li>Violation/non-compliance with any laws/rules/regulations while rendering the services; and/or</li>
  <li>Failure to adhere to the standards/specifications/policies of the Company.</li>
</ol>
<h4>10. General Provisions:</h4>
<ol class="alpha">
  <li>As an employee in the full-time employment of the Company, you are required to devote your entire time, attention and effort to the furtherance of the business of the Company and to continually develop your professional skills in the interest of the Company and yourself. You shall not, during your employment with the Company, directly or indirectly engage yourself in or devote any time or attention to any part-time employment or business or position of monetary interest, other than that of the Company. Further, you shall not divulge, communicate or pass any information in any form, related to any aspect of the Company to anyone outside the Company.</li>
</ol>
</div>`;

  const page5 = `<div class="dense">
<ol class="alpha" start="2">
  <li>You shall endeavor to uphold the good image of the Company and shall not by your conduct adversely affect the reputation of the Company and bring disrepute to the Company, in any manner whatsoever. You shall not conduct yourself in any manner amounting to breach of confidence reposed in you or inconsistent with the position of responsibility occupied by you. You shall at all times deal with the Company’s money, material and documents with utmost honesty and professional ethics.</li>
  <li>Your individual remuneration is purely a matter between yourself and the Company and has been arrived at on the basis of your specific background and professional merit. The Company expects that you maintain this information and any future changes to your remuneration, as strictly personal and confidential.</li>
  <li>During the course of your employment, if you, at any time render yourself incompetent to perform your duties or if you should misconduct yourself or be disobedient, intemperate, irregular in attendance, commit breach of the terms of your employment or of any of the stipulations herein contained, the Company shall without prejudice to any of its rights under the terms herein contained, be entitled to terminate your employment forthwith without notice or payment in lieu of notice and deduct from your salary or other emoluments, if any, then due to you, including the amount of any damage that the Company may have sustained.</li>
  <li>You will keep the Company informed of any change in your residential address, your family status or any other personal particulars relevant to your employment, as and when the change occurs.</li>
  <li>You are required to sign a ‘Non-Disclosure and Confidential Information Agreement’ with the Company, prior to joining the services of the Company. Your employment with the Company shall be contingent upon you executing the said agreement.</li>
  <li>You will be subject to the Company’s rules and regulations for the time being in force and as varied from time to time.</li>
  <li>The Company will deduct taxes as appropriate and consistent with the Indian Tax Regulation. You will be responsible for your tax liabilities under all-applicable tax laws and regulations.</li>
  <li>This letter constitutes the complete understanding between you and the Company regarding terms of your employment with the Company. This supersedes any and all other agreements, either written or oral, between you and the Company regarding your employment. Any modification of this letter will be effective only if it is in writing, signed by both parties.</li>
  <li>All disputes arising herein shall be governed by the laws of India and the jurisdiction to entertain and try such dispute shall vest exclusively in the courts of ${esc(court)}.</li>
</ol>
</div>`;

  const page6 = `<div class="dense">
<p>The terms of your employment contract detailed above are strictly confidential and should be treated as privileged information between yourself and the Company. You are expected to maintain such information appropriately.</p>
<p>You are requested to signify your acceptance of the terms and conditions through the link shared with this letter${d.respondBy ? ` by <b>${esc(longDate(d.respondBy))}</b>` : ''}, and by signing and returning to us the duplicate copy of this letter.</p>
<p>We look forward to you joining us at the earliest. We are certain that you will find challenge, satisfaction and opportunity in your association with the Company.</p>
<div class="keep">
<p><b>Thanking you,</b></p>
<p><b>Yours faithfully</b></p>
<p><br><br><br><b>${esc(d.signatory.name || 'Authorised Signatory')}<br>${esc(d.signatory.title || 'Human Resources')}<br>${esc(co)}</b></p>
</div>
<div class="keep">
<h4 class="acc">ACCEPTANCE</h4>
<p>I accept the above mentioned terms and conditions.</p>
<p><b>Name: ${esc(e.name)}</b></p>
<p><b>Signature: ………………………………………………</b></p>
<p><b>Date: ____________________</b></p>
</div>
</div>`;

  /* Annexure 1 – the CTC breakup from the salary rules */
  const variableHtml = variable
    ? `<h4>Variable Compensation</h4>
<p><b>Performance Pay</b></p>
<p class="ind">You are eligible for a performance pay of up to Rs.${esc(amount(variable))}/-, which will be paid monthly upon completion of your individual sales targets and performance numbers. The payment is subject to your being active on the company rolls on the date of announcement of the Performance Pay. The Performance Pay is subject to review and may undergo change based on the actual performance of the company and your ongoing individual performance. This allowance is payable based on the company’s Productivity/performance, and as such will be treated as productivity bonus in lieu of statutory profit bonus.</p>`
    : '';
  const page7 = compensationAnnexureHtml({
    employee: e,
    designation: d.designation,
    joiningDate: d.joiningDate,
    annualCtc: d.annualCtc,
    variablePay: variable,
    breakup: d.salary?.breakup || null,
    extraHtml: variableHtml,
    signature: 'employee',
  });

  // Sections 1–6 flow one after another so every page is filled (no half-empty
  // pages); each page ends with the employee signature line. Annexure I starts
  // on its own page.
  const sections = [page1, page2, page3, page4, page5, page6];
  const inner = (p: string) => p.replace(/^<div class="dense">\s*/, '').replace(/\s*<\/div>$/, '');
  try {
    const flowed = await flowLetterPages(sections.map(inner).join('\n'), empSign(e.name));
    if (flowed.length) return [...flowed, page7];
  } catch (err) {
    console.warn('Letter pagination failed, using fixed pages', err);
  }
  const withSign = (p: string) => p.replace(/<\/div>$/, `${empSign(e.name)}\n</div>`);
  return [...sections.map(withSign), page7];
}

/* ------------------------------------------------------------------ */
/* promotion letter                                                    */
/* ------------------------------------------------------------------ */

export interface PromotionLetterInput {
  employee: EmployeeLetterData;
  number: string;
  date: string;
  previousDesignation: string;
  newDesignation: string;
  effectiveDate: string;
  newAnnualCtc?: number;
  signatory: Signatory;
}

export function promotionLetterPages(d: PromotionLetterInput): string[] {
  const e = d.employee;
  return [
    `
${header(d.number, d.date)}
<h3 class="t">PROMOTION LETTER</h3>
<p>To,<br><b>${esc(e.name)}</b><br>${esc([e.employeeId ? `Employee ID ${e.employeeId}` : '', e.department].filter(Boolean).join(', '))}</p>
<p>Dear ${esc(e.firstName || e.name)},</p>
<p>We are pleased to inform you that, in recognition of your performance and contribution, you have been promoted from <b>${esc(d.previousDesignation || '—')}</b> to <b>${esc(d.newDesignation)}</b>, effective <b>${esc(longDate(d.effectiveDate))}</b>.</p>
${
  Number(d.newAnnualCtc) > 0
    ? `<p>With this promotion, your revised annual CTC will be <b>${esc(inr(d.newAnnualCtc))}</b> from the effective date. The revised salary breakup will be shared with you separately.</p>`
    : ''
}
<p>In your new role you will take on greater responsibility, and we are confident that you will continue to deliver with the same dedication. All other terms and conditions of your employment remain unchanged.</p>
<p>Congratulations on your promotion, and we wish you continued success at Upskillab.</p>
${sign(d.signatory)}
`,
  ];
}

/* ------------------------------------------------------------------ */
/* relieving letter                                                    */
/* ------------------------------------------------------------------ */

export interface RelievingLetterInput {
  employee: EmployeeLetterData;
  number: string;
  date: string;
  lastWorkingDay: string;
  resignationDate?: string;
  signatory: Signatory;
}

export function relievingLetterPages(d: RelievingLetterInput): string[] {
  const e = d.employee;
  return [
    `
${header(d.number, d.date)}
<h3 class="t">RELIEVING LETTER</h3>
<p>To,<br><b>${esc(e.name)}</b><br>${esc([e.employeeId ? `Employee ID ${e.employeeId}` : '', e.designation].filter(Boolean).join(', '))}</p>
<p>Dear ${esc(e.firstName || e.name)},</p>
<p>This letter confirms that you have been relieved from your position of <b>${esc(e.designation || '—')}</b> at Upskillab, effective from the close of business on <b>${esc(longDate(d.lastWorkingDay))}</b>.${e.dateOfJoining ? ` You joined us on ${esc(longDate(e.dateOfJoining))}` : ''}${e.department ? `${e.dateOfJoining ? ' and' : ' You'} worked in the ${esc(e.department)} team` : ''}${e.dateOfJoining || e.department ? '.' : ''}</p>
<p>${d.resignationDate ? `Your resignation was accepted on ${esc(longDate(d.resignationDate))}. ` : ''}Handover formalities and all dues have been completed as of the relieving date.</p>
<p>We thank you for your contribution to Upskillab and wish you every success in your future endeavours.</p>
${sign(d.signatory)}
`,
  ];
}
