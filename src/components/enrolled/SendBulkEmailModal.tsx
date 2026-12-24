import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  Ban,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Bold,
  CheckCircle2,
  Eraser,
  Eye,
  FileText,
  Heading2,
  History,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Mail,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  Underline,
  UserRound,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import ApiConfig from '@/config/apiConfig';
import { getDataHandlerWithToken, postDataHandlerWithToken, postDataHandlerWithTokenFormData } from '@/config/services';

export interface BulkEmailRecipient {
  _id: string;
  name: string;
  email?: string;
}

interface Sender {
  id: string;
  email: string;
  name: string;
}

interface Limits {
  maxRecipients: number;
  maxAttachments: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  maxSubject: number;
}

interface Campaign {
  _id: string;
  subject: string;
  fromEmail: string;
  fromName?: string;
  total: number;
  recipients: number;
  sent: number;
  failed: number;
  skipped: number;
  cancelled?: number;
  /** Mails still waiting in the queue (detail call only). */
  queued?: number;
  status: 'SENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  attachmentNames?: string[];
  inlineImages?: number;
  failures?: { name?: string; email?: string; error?: string }[];
  error?: string;
  createdBy?: { _id: string; name?: string } | null;
  createdAt?: string;
  finishedAt?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipients: BulkEmailRecipient[];
  /** Called once a send was started (the page clears the selection when the modal closes). */
  onSent?: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_LIMITS: Limits = {
  maxRecipients: 1000,
  maxAttachments: 10,
  maxFileBytes: 10 * 1024 * 1024,
  maxTotalBytes: 20 * 1024 * 1024,
  maxSubject: 200,
};
/** Inserted images are scaled down to this width (keeps the mail small). */
const MAX_IMAGE_WIDTH = 1200;

const formatBytes = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

const errorText = (e: unknown, fallback: string) => {
  const err = (e || {}) as { message?: unknown; error?: unknown; data?: { message?: unknown } };
  const m = err.message ?? err.data?.message ?? err.error;
  if (Array.isArray(m)) return m.join(', ');
  return typeof m === 'string' && m ? m : fallback;
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

/** Bytes of the base64 data: URLs in the mail (inline images). */
const inlineImageBytes = (html: string) => {
  let total = 0;
  html.replace(/data:image\/[a-z0-9.+-]+;base64,([^"')\s]+)/gi, (_m, b64) => {
    total += Math.floor((b64.length * 3) / 4);
    return '';
  });
  return total;
};

/** Reads an image file, scaling big photos down (GIFs are kept as they are, to stay animated). */
const imageToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image'));
    reader.onload = () => {
      const src = String(reader.result || '');
      if (file.type === 'image/gif' || file.type === 'image/svg+xml') return resolve(src);
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        if (img.width <= MAX_IMAGE_WIDTH && file.size < 400 * 1024) return resolve(src);
        const scale = Math.min(1, MAX_IMAGE_WIDTH / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        const keepPng = file.type === 'image/png' && file.size < 1024 * 1024;
        if (!keepPng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });

/* ------------------------------------------------------------------ */
/* Editor toolbar button                                               */
/* ------------------------------------------------------------------ */

function ToolButton({
  title,
  onClick,
  children,
  active,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      // keep the text selection in the editor
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition-colors',
        active && 'bg-orange-100 text-orange-700',
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

export function SendBulkEmailModal({ open, onOpenChange, recipients, onSent }: Props) {
  const [view, setView] = useState<'compose' | 'preview' | 'progress' | 'history'>('compose');
  const [senders, setSenders] = useState<Sender[]>([]);
  const [limits, setLimits] = useState<Limits>(DEFAULT_LIMITS);
  const [loadingSenders, setLoadingSenders] = useState(false);
  const [senderId, setSenderId] = useState('');
  const [subject, setSubject] = useState('');
  const [html, setHtml] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [history, setHistory] = useState<Campaign[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showSkipped, setShowSkipped] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [selectedImg, setSelectedImg] = useState<HTMLImageElement | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);

  const withEmail = useMemo(
    () => recipients.filter((r) => EMAIL_RE.test(String(r.email || '').trim())),
    [recipients],
  );
  const withoutEmail = useMemo(
    () => recipients.filter((r) => !EMAIL_RE.test(String(r.email || '').trim())),
    [recipients],
  );
  const previewName = withEmail[0]?.name || 'Student';

  /* ---------- open / reset ---------- */

  useEffect(() => {
    if (!open) return;
    setView('compose');
    setCampaign(null);
    setSending(false);
    setShowSkipped(false);
    setLinkOpen(false);
    setSelectedImg(null);
    setLoadingSenders(true);
    getDataHandlerWithToken(ApiConfig.enrolledLeadsEmailSenders, null, null, true)
      .then((res: { senders?: Sender[]; limits?: Partial<Limits> }) => {
        const list: Sender[] = res?.senders || [];
        setSenders(list);
        if (res?.limits) setLimits({ ...DEFAULT_LIMITS, ...res.limits });
        setSenderId((prev) => (list.some((s) => s.id === prev) ? prev : list[0]?.id || ''));
      })
      .catch((e: unknown) => toast({ title: 'Could not load sender emails', description: errorText(e, 'Try again'), variant: 'destructive' }))
      .finally(() => setLoadingSenders(false));
  }, [open]);

  // The editor is uncontrolled; put the draft back when we return to it.
  useEffect(() => {
    if (open && view === 'compose' && editorRef.current && editorRef.current.innerHTML !== html) {
      editorRef.current.innerHTML = html;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view]);

  const resetDraft = () => {
    setSubject('');
    setHtml('');
    setFiles([]);
    if (editorRef.current) editorRef.current.innerHTML = '';
  };

  /* ---------- progress polling ---------- */

  useEffect(() => {
    if (!open || view !== 'progress' || !campaign || campaign.status !== 'SENDING') return;
    const t = setInterval(async () => {
      try {
        const c: Campaign = await getDataHandlerWithToken(ApiConfig.enrolledLeadsEmailCampaign(campaign._id), null, null, true);
        setCampaign(c);
      } catch {
        /* keep polling */
      }
    }, 2000);
    return () => clearInterval(t);
  }, [open, view, campaign]);

  const loadHistory = useCallback(async () => {
    setView('history');
    setLoadingHistory(true);
    try {
      const list = await getDataHandlerWithToken(ApiConfig.enrolledLeadsEmailCampaigns, { limit: 20 }, null, true);
      setHistory(Array.isArray(list) ? list : []);
    } catch (e: unknown) {
      toast({ title: 'Could not load sent emails', description: errorText(e, 'Try again'), variant: 'destructive' });
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  /* ---------- editor commands ---------- */

  const syncHtml = () => setHtml(editorRef.current?.innerHTML || '');

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && editorRef.current?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    if (savedRange.current && editor.contains(savedRange.current.startContainer)) {
      sel.addRange(savedRange.current);
    } else {
      const r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(false);
      sel.addRange(r);
    }
  };

  const exec = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncHtml();
  };

  const insertHtml = (snippet: string) => {
    restoreSelection();
    document.execCommand('insertHTML', false, snippet);
    syncHtml();
    saveSelection();
  };

  const insertImages = async (list: FileList | File[]) => {
    const images = Array.from(list).filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    for (const f of images) {
      if (f.size > limits.maxFileBytes) {
        toast({ title: 'Image too large', description: `${f.name} is over ${formatBytes(limits.maxFileBytes)}`, variant: 'destructive' });
        continue;
      }
      try {
        const src = await imageToDataUrl(f);
        insertHtml(`<img src="${src}" alt="" style="max-width:100%;height:auto;display:block;margin:8px 0" />`);
      } catch (e: unknown) {
        toast({ title: 'Could not add the image', description: errorText(e, f.name), variant: 'destructive' });
      }
    }
  };

  const applyLink = () => {
    const url = linkUrl.trim();
    if (!url) return setLinkOpen(false);
    const href = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) document.execCommand('createLink', false, href);
    else document.execCommand('insertHTML', false, `<a href="${href}">${href.replace(/[<>"]/g, '')}</a>`);
    // links open in a new tab in webmail
    editorRef.current?.querySelectorAll('a').forEach((a) => a.setAttribute('target', '_blank'));
    syncHtml();
    setLinkOpen(false);
    setLinkUrl('');
  };

  const setImageWidth = (width: string) => {
    if (!selectedImg) return;
    selectedImg.style.width = width;
    selectedImg.style.maxWidth = '100%';
    selectedImg.style.height = 'auto';
    syncHtml();
  };

  const removeImage = () => {
    selectedImg?.remove();
    setSelectedImg(null);
    syncHtml();
  };

  const insertNameInSubject = () => {
    const input = subjectRef.current;
    const pos = input?.selectionStart ?? subject.length;
    const next = `${subject.slice(0, pos)}{{name}}${subject.slice(pos)}`.slice(0, limits.maxSubject);
    setSubject(next);
    setTimeout(() => input?.focus(), 0);
  };

  /* ---------- attachments ---------- */

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      if (next.length >= limits.maxAttachments) {
        toast({ title: 'Too many attachments', description: `At most ${limits.maxAttachments} files`, variant: 'destructive' });
        break;
      }
      if (f.size > limits.maxFileBytes) {
        toast({ title: 'File too large', description: `${f.name} is over ${formatBytes(limits.maxFileBytes)}`, variant: 'destructive' });
        continue;
      }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      next.push(f);
    }
    setFiles(next);
  };

  const attachmentsBytes = files.reduce((s, f) => s + f.size, 0);
  const imagesBytes = useMemo(() => inlineImageBytes(html), [html]);
  const totalBytes = attachmentsBytes + imagesBytes;
  const overSize = totalBytes > limits.maxTotalBytes;

  /* ---------- send ---------- */

  const bodyIsEmpty = useMemo(() => {
    const text = html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    return !text && !/<img\b/i.test(html);
  }, [html]);

  const sendDisabledReason = !senderId
    ? 'Choose the sender email'
    : !subject.trim()
      ? 'Write a subject'
      : bodyIsEmpty
        ? 'Write the mail'
        : !withEmail.length
          ? 'None of the selected students has an email'
          : withEmail.length > limits.maxRecipients
            ? `At most ${limits.maxRecipients} students at a time`
            : overSize
              ? `Attachments and images must be under ${formatBytes(limits.maxTotalBytes)}`
              : '';

  const handleSend = async () => {
    if (sendDisabledReason) {
      toast({ title: 'Cannot send yet', description: sendDisabledReason, variant: 'destructive' });
      return;
    }
    const finalHtml = editorRef.current?.innerHTML || html;
    const form = new FormData();
    form.append('enrolledLeadIds', JSON.stringify(recipients.map((r) => r._id)));
    form.append('senderId', senderId);
    form.append('subject', subject.trim());
    form.append('html', finalHtml);
    files.forEach((f) => form.append('attachments', f, f.name));
    setSending(true);
    try {
      const c: Campaign = await postDataHandlerWithTokenFormData(ApiConfig.enrolledLeadsEmail, form, true);
      setCampaign(c);
      setView('progress');
      onSent?.();
      resetDraft();
    } catch (e: unknown) {
      toast({ title: 'Email not sent', description: errorText(e, 'Could not send the email'), variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  const handleStop = async () => {
    if (!campaign) return;
    setStopping(true);
    try {
      const c: Campaign = await postDataHandlerWithToken(ApiConfig.enrolledLeadsEmailCampaignCancel(campaign._id), {}, true);
      setCampaign(c);
      toast({ title: 'Sending stopped', description: `${c.sent} sent before stopping; ${c.cancelled || 0} not sent.` });
    } catch (e: unknown) {
      toast({ title: 'Could not stop', description: errorText(e, 'Try again'), variant: 'destructive' });
    } finally {
      setStopping(false);
    }
  };

  const sender = senders.find((s) => s.id === senderId);
  const processed = campaign ? campaign.sent + campaign.failed + (campaign.cancelled || 0) : 0;
  const pct = campaign && campaign.recipients ? Math.round((processed / campaign.recipients) * 100) : 0;

  /* ---------- render ---------- */

  return (
    <Dialog open={open} onOpenChange={(o) => (!sending ? onOpenChange(o) : undefined)}>
      <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-[860px] max-h-[94vh] p-0 overflow-hidden rounded-2xl border-slate-200 flex flex-col bg-white gap-0">
        <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-100 flex-shrink-0 text-left">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pr-6">
            <div className="min-w-0">
              <DialogTitle className="text-lg sm:text-xl font-bold text-slate-800 flex items-center gap-2">
                <Mail className="w-5 h-5 text-orange-500" /> Send Email
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                <span className="flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> {recipients.length} selected
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-emerald-700">{withEmail.length} will receive it</span>
                {withoutEmail.length > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setShowSkipped((v) => !v)}
                      className="text-amber-700 underline-offset-2 hover:underline"
                    >
                      {withoutEmail.length} without email (skipped)
                    </button>
                  </>
                )}
              </DialogDescription>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              {view === 'compose' && (
                <Button variant="outline" size="sm" onClick={() => setView('preview')} className="rounded-xl border-slate-200 hover:bg-orange-50 hover:text-orange-600">
                  <Eye className="w-4 h-4 mr-1.5" /> Preview
                </Button>
              )}
              {view === 'preview' && (
                <Button variant="outline" size="sm" onClick={() => setView('compose')} className="rounded-xl border-slate-200 hover:bg-orange-50 hover:text-orange-600">
                  <Pencil className="w-4 h-4 mr-1.5" /> Edit
                </Button>
              )}
              {view !== 'history' && !(view === 'progress' && campaign?.status === 'SENDING') && (
                <Button variant="outline" size="sm" onClick={loadHistory} className="rounded-xl border-slate-200 hover:bg-orange-50 hover:text-orange-600">
                  <History className="w-4 h-4 mr-1.5" /> Sent emails
                </Button>
              )}
              {(view === 'history' || view === 'progress') && (
                <Button variant="outline" size="sm" onClick={() => setView('compose')} className="rounded-xl border-slate-200 hover:bg-orange-50 hover:text-orange-600">
                  <Pencil className="w-4 h-4 mr-1.5" /> Compose
                </Button>
              )}
            </div>
          </div>
          {showSkipped && withoutEmail.length > 0 && (
            <div className="mt-3 max-h-24 overflow-y-auto rounded-xl border border-amber-100 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
              {withoutEmail.map((r) => r.name || 'Unnamed').join(', ')}
            </div>
          )}
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          {/* ---------------- compose ---------------- */}
          <div className={cn('space-y-4', view !== 'compose' && 'hidden')}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-slate-700">From</Label>
                <Select value={senderId} onValueChange={setSenderId} disabled={loadingSenders || !senders.length}>
                  <SelectTrigger className="rounded-xl border-slate-200">
                    <SelectValue placeholder={loadingSenders ? 'Loading…' : senders.length ? 'Choose sender email' : 'No sender email set up'} />
                  </SelectTrigger>
                  <SelectContent>
                    {senders.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} &lt;{s.email}&gt;
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-slate-700">Subject</Label>
                  <button type="button" onClick={insertNameInSubject} className="text-xs text-orange-600 hover:underline">
                    + Student name
                  </button>
                </div>
                <Input
                  ref={subjectRef}
                  value={subject}
                  maxLength={limits.maxSubject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Your batch starts on Monday"
                  className="rounded-xl border-slate-200"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-slate-700">Mail</Label>
                <span className="text-xs text-slate-400">
                  <code className="rounded bg-slate-100 px-1">{'{{name}}'}</code> becomes each student's name
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 focus-within:border-orange-300 focus-within:ring-2 focus-within:ring-orange-100 overflow-hidden">
                <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-100 bg-slate-50/70 px-1.5 py-1">
                  <ToolButton title="Bold" onClick={() => exec('bold')}><Bold className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Italic" onClick={() => exec('italic')}><Italic className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Underline" onClick={() => exec('underline')}><Underline className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Heading" onClick={() => exec('formatBlock', '<h2>')}><Heading2 className="w-4 h-4" /></ToolButton>
                  <span className="mx-1 h-5 w-px bg-slate-200" />
                  <ToolButton title="Bulleted list" onClick={() => exec('insertUnorderedList')}><List className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Numbered list" onClick={() => exec('insertOrderedList')}><ListOrdered className="w-4 h-4" /></ToolButton>
                  <span className="mx-1 h-5 w-px bg-slate-200" />
                  <ToolButton title="Align left" onClick={() => exec('justifyLeft')}><AlignLeft className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Align center" onClick={() => exec('justifyCenter')}><AlignCenter className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Align right" onClick={() => exec('justifyRight')}><AlignRight className="w-4 h-4" /></ToolButton>
                  <span className="mx-1 h-5 w-px bg-slate-200" />
                  <label
                    title="Text colour"
                    onMouseDown={saveSelection}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg hover:bg-orange-50 cursor-pointer"
                  >
                    <span className="text-sm font-bold text-slate-600 underline decoration-orange-500 decoration-2">A</span>
                    <input
                      type="color"
                      className="sr-only"
                      onChange={(e) => {
                        restoreSelection();
                        exec('foreColor', e.target.value);
                      }}
                    />
                  </label>
                  <ToolButton
                    title="Link"
                    active={linkOpen}
                    onClick={() => {
                      saveSelection();
                      setLinkOpen((v) => !v);
                    }}
                  >
                    <Link2 className="w-4 h-4" />
                  </ToolButton>
                  <ToolButton
                    title="Insert image"
                    onClick={() => {
                      saveSelection();
                      imageInput.current?.click();
                    }}
                  >
                    <ImagePlus className="w-4 h-4" />
                  </ToolButton>
                  <ToolButton title="Insert student name" onClick={() => insertHtml('{{name}}')}><UserRound className="w-4 h-4" /></ToolButton>
                  <ToolButton title="Clear formatting" onClick={() => exec('removeFormat')}><Eraser className="w-4 h-4" /></ToolButton>
                </div>

                {linkOpen && (
                  <div className="flex items-center gap-2 border-b border-slate-100 bg-white px-2 py-1.5">
                    <Input
                      autoFocus
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyLink();
                        }
                        if (e.key === 'Escape') setLinkOpen(false);
                      }}
                      placeholder="https://upskillab.com/…"
                      className="h-8 rounded-lg border-slate-200 text-sm"
                    />
                    <Button size="sm" onClick={applyLink} className="h-8 rounded-lg bg-orange-500 hover:bg-orange-600 text-white">Add link</Button>
                    <Button size="sm" variant="ghost" onClick={() => setLinkOpen(false)} className="h-8 rounded-lg"><X className="w-4 h-4" /></Button>
                  </div>
                )}

                {selectedImg && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-orange-50/60 px-2 py-1.5 text-xs text-slate-600">
                    <span className="font-medium mr-1">Image size:</span>
                    {[['Small', '33%'], ['Medium', '60%'], ['Full width', '100%']].map(([label, w]) => (
                      <button key={w} type="button" onClick={() => setImageWidth(w)} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 hover:border-orange-300 hover:text-orange-600">
                        {label}
                      </button>
                    ))}
                    <button type="button" onClick={removeImage} className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-red-600 hover:bg-red-50">
                      <Trash2 className="w-3.5 h-3.5" /> Remove image
                    </button>
                  </div>
                )}

                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Mail"
                  data-placeholder="Write your mail here… You can paste or drop images too."
                  onInput={syncHtml}
                  onBlur={() => {
                    saveSelection();
                    syncHtml();
                  }}
                  onKeyUp={saveSelection}
                  onMouseUp={saveSelection}
                  onClick={(e) => {
                    const t = e.target as HTMLElement;
                    setSelectedImg(t.tagName === 'IMG' ? (t as HTMLImageElement) : null);
                  }}
                  onPaste={(e) => {
                    const imgs = Array.from(e.clipboardData.files || []).filter((f) => f.type.startsWith('image/'));
                    if (imgs.length) {
                      e.preventDefault();
                      saveSelection();
                      insertImages(imgs);
                    }
                  }}
                  onDrop={(e) => {
                    const imgs = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'));
                    if (imgs.length) {
                      e.preventDefault();
                      saveSelection();
                      insertImages(imgs);
                    }
                  }}
                  className={cn(
                    'min-h-[240px] max-h-[46vh] overflow-y-auto px-4 py-3 text-sm leading-relaxed text-slate-800 outline-none',
                    'empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400',
                    '[&_h2]:text-lg [&_h2]:font-semibold [&_h2]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6',
                    '[&_a]:text-orange-600 [&_a]:underline [&_img]:max-w-full [&_img]:h-auto [&_img]:cursor-pointer [&_img]:rounded',
                  )}
                />
              </div>
              <input
                ref={imageInput}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) insertImages(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-slate-700">
                  Attachments <span className="font-normal text-slate-400">(optional)</span>
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInput.current?.click()}
                  disabled={files.length >= limits.maxAttachments}
                  className="rounded-xl border-slate-200 hover:bg-orange-50 hover:text-orange-600"
                >
                  <Paperclip className="w-4 h-4 mr-1.5" /> Attach file
                </Button>
              </div>
              <input
                ref={fileInput}
                type="file"
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,image/*"
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              {files.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {files.map((f, i) => (
                    <span key={`${f.name}-${i}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700">
                      <FileText className="w-3.5 h-3.5 flex-shrink-0 text-orange-500" />
                      <span className="truncate max-w-[180px]" title={f.name}>{f.name}</span>
                      <span className="text-slate-400">{formatBytes(f.size)}</span>
                      <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  PDF, Word, Excel, images… up to {limits.maxAttachments} files, {formatBytes(limits.maxFileBytes)} each.
                </p>
              )}
              {(files.length > 0 || imagesBytes > 0) && (
                <p className={cn('text-xs', overSize ? 'text-red-600' : 'text-slate-400')}>
                  Mail size {formatBytes(totalBytes)} of {formatBytes(limits.maxTotalBytes)}
                  {imagesBytes > 0 && ` (images ${formatBytes(imagesBytes)})`}
                </p>
              )}
            </div>
          </div>

          {/* ---------------- preview ---------------- */}
          {view === 'preview' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm space-y-1">
                <div><span className="text-slate-400 w-16 inline-block">From</span> {sender ? `${sender.name} <${sender.email}>` : '—'}</div>
                <div><span className="text-slate-400 w-16 inline-block">To</span> {withEmail[0] ? `${withEmail[0].name} <${withEmail[0].email}>` : '—'}{withEmail.length > 1 && <span className="text-slate-400"> (+{withEmail.length - 1} more, each gets their own mail)</span>}</div>
                <div><span className="text-slate-400 w-16 inline-block">Subject</span> <span className="font-medium">{subject.replace(/\{\{\s*name\s*\}\}/gi, previewName) || '—'}</span></div>
                {files.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400 w-16 inline-block">Files</span>
                    {files.map((f, i) => <Badge key={i} variant="outline" className="rounded-md font-normal">{f.name}</Badge>)}
                  </div>
                )}
              </div>
              <div
                className="rounded-xl border border-slate-200 px-4 py-3 text-sm leading-relaxed text-slate-800 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-orange-600 [&_a]:underline [&_img]:max-w-full [&_img]:h-auto"
                dangerouslySetInnerHTML={{
                  __html: bodyIsEmpty
                    ? '<p style="color:#94a3b8">The mail is empty.</p>'
                    : html.replace(/\{\{\s*name\s*\}\}/gi, previewName.replace(/[<>&"]/g, '')),
                }}
              />
            </div>
          )}

          {/* ---------------- progress ---------------- */}
          {view === 'progress' && campaign && (
            <div className="py-4 space-y-5">
              <div className="flex items-center gap-3">
                {campaign.status === 'SENDING' ? (
                  <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
                ) : campaign.status === 'COMPLETED' ? (
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                ) : campaign.status === 'CANCELLED' ? (
                  <Ban className="w-8 h-8 text-slate-400" />
                ) : (
                  <XCircle className="w-8 h-8 text-red-500" />
                )}
                <div>
                  <div className="font-semibold text-slate-800">
                    {campaign.status === 'SENDING'
                      ? processed === 0 ? 'In the queue…' : 'Sending…'
                      : campaign.status === 'COMPLETED'
                        ? 'Email sent'
                        : campaign.status === 'CANCELLED'
                          ? 'Sending stopped'
                          : 'Email not sent'}
                  </div>
                  <div className="text-sm text-slate-500">“{campaign.subject}” from {campaign.fromEmail}</div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Progress value={pct} className="h-2" />
                <div className="text-xs text-slate-500">
                  {processed} of {campaign.recipients} processed
                  {campaign.status === 'SENDING' && typeof campaign.queued === 'number' && ` · ${campaign.queued} waiting in the queue`}
                  {!!campaign.cancelled && ` · ${campaign.cancelled} not sent (stopped)`}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="text-2xl font-bold text-emerald-700">{campaign.sent}</div>
                  <div className="text-xs text-emerald-700">Sent</div>
                </div>
                <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                  <div className="text-2xl font-bold text-red-600">{campaign.failed}</div>
                  <div className="text-xs text-red-600">Failed</div>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <div className="text-2xl font-bold text-amber-700">{campaign.skipped}</div>
                  <div className="text-xs text-amber-700">No email</div>
                </div>
              </div>
              {campaign.status === 'SENDING' && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                  <p className="text-xs text-slate-500">
                    Mails go out one by one from a queue (a short pause between mails, temporary errors are retried).
                    You can close this window – sending continues. Check “Sent emails” later.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleStop}
                    disabled={stopping}
                    className="rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 flex-shrink-0"
                  >
                    {stopping ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Ban className="w-4 h-4 mr-1.5" />} Stop sending
                  </Button>
                </div>
              )}
              {!!campaign.failures?.length && (
                <div className="rounded-xl border border-red-100 bg-red-50/40 p-3 space-y-1 max-h-48 overflow-y-auto">
                  <div className="flex items-center gap-1.5 text-sm font-medium text-red-700">
                    <AlertTriangle className="w-4 h-4" /> Not delivered
                  </div>
                  {campaign.failures.map((f, i) => (
                    <div key={i} className="text-xs text-slate-600 break-words">
                      <span className="font-medium">{f.name}</span> &lt;{f.email}&gt; – {f.error}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------------- history ---------------- */}
          {view === 'history' && (
            <div className="space-y-2">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…</div>
              ) : !history.length ? (
                <div className="py-10 text-center text-sm text-slate-400">No emails sent yet.</div>
              ) : (
                history.map((c) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => {
                      setCampaign(c);
                      setView('progress');
                      getDataHandlerWithToken(ApiConfig.enrolledLeadsEmailCampaign(c._id), null, null, true)
                        .then((full: Campaign) => setCampaign(full))
                        .catch(() => undefined);
                    }}
                    className="w-full text-left rounded-xl border border-slate-200 px-4 py-3 hover:border-orange-200 hover:bg-orange-50/40 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                      <div className="font-medium text-slate-800 truncate">{c.subject}</div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            'rounded-md',
                            c.status === 'COMPLETED' && 'border-emerald-200 bg-emerald-50 text-emerald-700',
                            c.status === 'FAILED' && 'border-red-200 bg-red-50 text-red-700',
                            c.status === 'SENDING' && 'border-orange-200 bg-orange-50 text-orange-700',
                            c.status === 'CANCELLED' && 'border-slate-200 bg-slate-50 text-slate-600',
                          )}
                        >
                          {c.status === 'SENDING' ? 'Sending' : c.status === 'COMPLETED' ? 'Sent' : c.status === 'CANCELLED' ? 'Stopped' : 'Failed'}
                        </Badge>
                        <span className="text-xs text-slate-400">{formatDate(c.createdAt)}</span>
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 flex flex-wrap gap-x-3">
                      <span>{c.sent}/{c.recipients} sent</span>
                      {c.failed > 0 && <span className="text-red-600">{c.failed} failed</span>}
                      {c.skipped > 0 && <span className="text-amber-700">{c.skipped} no email</span>}
                      {!!c.cancelled && <span className="text-slate-500">{c.cancelled} not sent (stopped)</span>}
                      <span>from {c.fromEmail}</span>
                      {c.createdBy?.name && <span>by {c.createdBy.name}</span>}
                      {!!c.attachmentNames?.length && <span>{c.attachmentNames.length} attachment{c.attachmentNames.length > 1 ? 's' : ''}</span>}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="flex-shrink-0 border-t border-slate-100 px-4 sm:px-6 py-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="text-xs text-slate-400">
            {(view === 'compose' || view === 'preview') && (sendDisabledReason || `Each student gets their own mail from ${sender?.email || 'the sender'}.`)}
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending} className="rounded-xl border-slate-200">
              {view === 'progress' || view === 'history' ? 'Close' : 'Cancel'}
            </Button>
            {(view === 'compose' || view === 'preview') && (
              <Button
                onClick={handleSend}
                disabled={sending || !!sendDisabledReason}
                className="rounded-xl bg-orange-500 hover:bg-orange-600 text-white"
              >
                {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                {sending ? 'Sending…' : `Send to ${withEmail.length}`}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
