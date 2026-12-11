import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Loader2, UserPlus } from 'lucide-react';
import { RoleType } from '@/types/user';

interface NewUserModalProps {
  roles: RoleType[];
  loadingRoles: boolean;
  onSubmit: (data: any) => Promise<void>;
  trigger?: React.ReactNode;
}

export function NewUserModal({ roles, loadingRoles, onSubmit, trigger }: NewUserModalProps) {
  const [open, setOpen] = useState(false);
  const [addingUser, setAddingUser] = useState(false);
  
  const [form, setForm] = useState({
    name: '',
    email: '',
    number: '',
    role: ''
  });

  const handleSubmit = async () => {
    setAddingUser(true);
    try {
      await onSubmit(form);
      setForm({ name: '', email: '', number: '', role: '' });
      setOpen(false);
    } finally {
      setAddingUser(false);
    }
  };

  return (
   <Dialog open={open} onOpenChange={setOpen}>
  <DialogTrigger asChild>
    {trigger || (
      <Button>
        <UserPlus className="w-4 h-4 mr-2" />
        New Employee
      </Button>
    )}
  </DialogTrigger>
  <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-hidden">
    <DialogHeader className="px-6 pt-6">
      <DialogTitle>Add New Employee</DialogTitle>
      <DialogDescription>
        Fill in the details to create a new user account.
      </DialogDescription>
    </DialogHeader>
    
    <div className="flex-1 overflow-y-auto px-6 py-2 max-h-[calc(90vh-180px)]">
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="name">Full Name</Label>
          <Input
            id="name"
            value={form.name}
            onChange={(e) => setForm({...form, name: e.target.value})}
            placeholder="John Doe"
            disabled={addingUser}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({...form, email: e.target.value})}
            placeholder="john@company.com"
            disabled={addingUser}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="number">Phone Number</Label>
          <Input
            id="number"
            value={form.number}
            onChange={(e) => setForm({...form, number: e.target.value})}
            placeholder="1234567890"
            disabled={addingUser}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="role">Role</Label>
          <Select 
            value={form.role} 
            onValueChange={(value) => setForm({...form, role: value})}
            disabled={addingUser || loadingRoles}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a role" />
            </SelectTrigger>
            <SelectContent>
              {loadingRoles ? (
                <div className="py-2 text-center">
                  <Loader2 className="w-4 h-4 mx-auto animate-spin" />
                </div>
              ) : (
                roles.map((role) => (
                  <SelectItem key={role._id} value={role._id}>
                    {role.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>
        <p className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800">
          No password is set now and no email is sent. Send the onboarding link next; on joining day HR activates the
          account and emails the CRM login (password: first name + @ + first 4 digits of the phone number).
        </p>
      </div>
    </div>
    
    <DialogFooter className="px-6 pb-6 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <Button variant="outline" onClick={() => setOpen(false)} disabled={addingUser}>
        Cancel
      </Button>
      <Button onClick={handleSubmit} disabled={addingUser}>
        {addingUser ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating...
          </>
        ) : (
          'Create User'
        )}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
  );
}