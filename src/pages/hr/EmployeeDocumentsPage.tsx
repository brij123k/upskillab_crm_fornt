import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileText, FolderOpen, Loader2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, EmployeePicker, FileUploadField, PageHeader, Spinner, TableWrap, Td, Th } from '@/components/hr/HrUI';
import { errMsg, fmtDate, hrApi, useEmployeeOptions, useHrAccess } from '@/lib/hrApi';

type DocType = { value: string; label: string };

export function EmployeeDocumentsPage() {
  const access = useHrAccess();
  const canManage = access.isAdmin || access.hr.manageDocuments || access.hr.hasTeam;
  const [tab, setTab] = useState('mine');
  const [types, setTypes] = useState<DocType[]>([]);
  useEffect(() => {
    if (canManage) setTab('manage');
  }, [canManage]);
  useEffect(() => {
    hrApi.get('/hr/documents/types').then((t: any) => setTypes(Array.isArray(t) ? t : [])).catch(() => setTypes([]));
  }, []);

  return (
    <div className="space-y-6 p-1">
      <PageHeader icon={FolderOpen} title="Employee Documents" subtitle="Increment, promotion and other letters uploaded by Admin, HR or the reporting manager" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="text-black h-auto gap-1 rounded-xl bg-slate-100 p-1">
          {canManage && (
            <TabsTrigger value="manage" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
              <FolderOpen className="mr-2 h-4 w-4" /> {access.isAdmin || access.hr.manageDocuments ? 'All employees' : 'My team'}
            </TabsTrigger>
          )}
          <TabsTrigger value="mine" className="rounded-lg px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-white">
            <FileText className="mr-2 h-4 w-4" /> My documents
          </TabsTrigger>
        </TabsList>
        {canManage && (
          <TabsContent value="manage" className="pt-4">
            <DocumentsList types={types} manage scope={access.isAdmin || access.hr.manageDocuments ? undefined : 'team'} />
          </TabsContent>
        )}
        <TabsContent value="mine" className="pt-4">
          <DocumentsList types={types} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default EmployeeDocumentsPage;

function DocumentsList({ types, manage, scope }: { types: DocType[]; manage?: boolean; scope?: 'team' }) {
  const employees = useEmployeeOptions(!!manage, scope);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState('all');
  const [type, setType] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const typeLabel = useMemo(() => new Map(types.map((t) => [t.value, t.label])), [types]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await hrApi.get('/hr/documents', manage ? { employeeId: employee, type } : { mine: 'true', type });
      setRows(Array.isArray(res) ? res : []);
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not load documents'));
    } finally {
      setLoading(false);
    }
  }, [manage, employee, type]);
  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => `${r.title} ${r.employeeId?.name} ${r.notes || ''}`.toLowerCase().includes(s)) : rows;
  }, [rows, q]);

  const remove = async (id: string) => {
    if (!confirm('Delete this document?')) return;
    try {
      await hrApi.del(`/hr/documents/${id}`);
      toast.success('Document deleted');
      load();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not delete'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        {manage && <EmployeePicker employees={employees} value={employee} onChange={(v) => setEmployee(v || 'all')} allowAll className="w-64" />}
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-9 w-48 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All document types</SelectItem>
            {types.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative w-full sm:w-56">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="h-9 rounded-xl pl-8" />
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 rounded-xl">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </Button>
          {manage && (
            <Button size="sm" onClick={() => setOpen(true)} className="h-9 rounded-xl bg-orange-500 text-white hover:bg-orange-600">
              <Plus className="mr-1 h-4 w-4" /> Upload document
            </Button>
          )}
        </div>
      </div>

      <TableWrap minWidth={760}>
        <thead className="border-b border-slate-200 bg-slate-50">
          <tr>
            {manage && <Th>Employee</Th>}
            <Th>Document</Th>
            <Th>Type</Th>
            <Th>Date</Th>
            <Th>Uploaded by</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {loading && !rows.length ? (
            <tr><Td colSpan={6}><Spinner /></Td></tr>
          ) : filtered.length === 0 ? (
            <tr><Td colSpan={6}><Empty text={manage ? 'No documents uploaded yet' : 'No documents have been shared with you yet'} icon={FolderOpen} /></Td></tr>
          ) : (
            filtered.map((r) => (
              <tr key={r._id} className="border-b border-slate-100 hover:bg-orange-50/30">
                {manage && (
                  <Td>
                    <p className="font-medium text-slate-900">{r.employeeId?.name || '—'}</p>
                    <p className="text-xs text-slate-500">{r.employeeId?.employeeId}</p>
                  </Td>
                )}
                <Td className="max-w-[300px]">
                  <p className="font-medium text-slate-800">{r.title}</p>
                  {r.notes && <p className="truncate text-xs text-slate-500" title={r.notes}>{r.notes}</p>}
                </Td>
                <Td><span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-inset ring-orange-200">{typeLabel.get(r.type) || r.type}</span></Td>
                <Td>{fmtDate(r.documentDate || r.createdAt)}</Td>
                <Td>
                  <p className="text-slate-700">{r.uploadedBy?.name || '—'}</p>
                  <p className="text-xs text-slate-400">{fmtDate(r.createdAt)}</p>
                </Td>
                <Td right>
                  <div className="flex justify-end gap-1">
                    <Button asChild size="sm" variant="ghost" className="h-8 rounded-lg text-orange-600">
                      <a href={r.fileUrl} target="_blank" rel="noreferrer"><Download className="mr-1 h-4 w-4" /> Open</a>
                    </Button>
                    {manage && (
                      <Button size="sm" variant="ghost" className="h-8 w-8 rounded-lg p-0 text-slate-400 hover:text-red-600" onClick={() => remove(r._id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </TableWrap>

      {manage && <UploadDocumentDialog open={open} onClose={() => setOpen(false)} employees={employees} types={types} defaultEmployee={employee !== 'all' ? employee : ''} onDone={() => { setOpen(false); load(); }} />}
    </div>
  );
}

function UploadDocumentDialog({ open, onClose, employees, types, defaultEmployee, onDone }: { open: boolean; onClose: () => void; employees: any[]; types: DocType[]; defaultEmployee: string; onDone: () => void }) {
  const [form, setForm] = useState({ employeeId: '', type: 'increment_letter', title: '', documentDate: '', notes: '' });
  const [files, setFiles] = useState<{ url: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setForm({ employeeId: defaultEmployee, type: 'increment_letter', title: '', documentDate: '', notes: '' });
      setFiles([]);
    }
  }, [open, defaultEmployee]);

  const save = async () => {
    if (!form.employeeId) return toast.error('Choose an employee');
    if (form.type === 'other' && !form.title.trim()) return toast.error('Specify the document name');
    if (!files.length) return toast.error('Upload the document file');
    setBusy(true);
    try {
      await hrApi.post('/hr/documents', {
        employeeId: form.employeeId,
        type: form.type,
        title: form.title.trim() || types.find((t) => t.value === form.type)?.label || 'Document',
        fileUrl: files[0].url,
        fileName: files[0].name,
        ...(form.documentDate ? { documentDate: form.documentDate } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      });
      toast.success('Document uploaded');
      onDone();
    } catch (e: any) {
      toast.error(errMsg(e, 'Could not save the document'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Upload employee document</DialogTitle>
          <DialogDescription>The employee can see and download it under “My documents”.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Employee *</Label>
            <EmployeePicker employees={employees} value={form.employeeId} onChange={(v) => setForm({ ...form, employeeId: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Document type *</Label>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                <SelectContent>{types.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Letter date</Label>
              <Input type="date" className="h-10" value={form.documentDate} onChange={(e) => setForm({ ...form, documentDate: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{form.type === 'other' ? 'Specify document name *' : 'Title'}</Label>
            <Input className="h-10" value={form.title} maxLength={150} placeholder={form.type === 'other' ? 'e.g. Relocation allowance letter' : 'e.g. Increment letter – April 2027'} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Notes</Label>
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>File * (PDF, image or Word, max 10 MB)</Label>
            <FileUploadField folder="documents" files={files} onChange={setFiles} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={save} disabled={busy} className="rounded-lg bg-orange-500 text-white hover:bg-orange-600">
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save document
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
