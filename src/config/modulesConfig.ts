export interface ModuleAction {
  id: string;
  label: string;
}

export interface ModuleConfig {
  id: string;
  label: string;
  actions: ModuleAction[];
}

export const modulesConfig: Record<string, ModuleConfig> = {
  enrolled_leads: {
    id: 'enrolled_leads',
    label: 'Enrolled Leads (Upskillab students)',
    actions: [
      { id: 'read', label: 'View Enrolled Leads (assigned to them / their team)' },
      { id: 'read_all', label: 'View All Enrolled Leads' },
      { id: 'update', label: 'Log Activity / Change Stage' },
      { id: 'assign', label: 'Assign Enrolled Leads' },
      { id: 'sync', label: 'Fetch Students from Upskillab' },
      { id: 'call', label: 'Click to Call + Fill Call Details' },
      { id: 'full_access', label: 'Full Access (everything on the page, for leads assigned to them)' },
    ]
  },
  leads: {
    id: 'leads',
    label: 'Lead Management',
    actions: [
      { id: 'create', label: 'Create Lead' },
      { id: 'read', label: 'View Leads' },
      { id: 'update', label: 'Update Lead' },
      { id: 'assign', label: 'Assign Lead' },
      { id: 'status_change', label: 'Change Lead Status' },
      { id: 'stage_change', label: 'Change Lead Stage' },
      { id: 'export', label: 'Export Leads' }
    ]
  },
  Calls:{
    id:'call_logs',
    label: 'Call Logs Management',
    actions:[
      {id:'create', label:'create Call Log'},
      {id:'read', label:'read Call Log'}
    ]
  },
  Meeting:{
    id:'meeting_logs',
    label:'Meeting Logs Management',
    actions:[
      {id:'create', label:'create Meeting Log'},
      {id:'read', label:'read Meeting Log'}
    ],
  },
  users: {
    id: 'user',
    label: 'User Management',
    actions: [
      { id: 'create', label: 'Create User' },
      { id: 'read', label: 'View Users' },
      { id: 'update', label: 'Update User' },
      { id: 'status', label: 'Change User Status' },
      { id: 'block', label: 'Block/Unblock User' },
      { id: 'user_activity', label: 'View User Activity' },
      { id: 'onboarding', label: 'Employee Onboarding (links, review, approve)' },
      { id: 'all_users', label: 'HR All Users – above permissions work on every user (without it: only users under them)' },
      // { id: 'password_reset', label: 'Reset Password' }
    ]
  },
  roles: {
    id: 'role',
    label: 'Role Management',
    actions: [
      { id: 'create', label: 'Create Role' },
      { id: 'read', label: 'View Roles' },
      { id: 'update', label: 'Update Role' },
      { id: 'assign', label: 'Assign Role' }
    ]
  },
  departments: {
    id: 'department',
    label: 'Department Management',
    actions: [
      { id: 'create', label: 'Create Department' },
      { id: 'read', label: 'View Departments' },
      { id: 'update', label: 'Update Department' },
      { id: 'assign', label: 'Assign to Department' }
    ]
  },
  pool: {
    id: 'pool',
    label: 'Pool Management',
    actions: [
      { id: 'create', label: 'Create Pool' },
      { id: 'read', label: 'View Pool' },
      { id: 'update', label: 'Update Pool' },
    ]
  },
  source_campaigns: {
    id: 'source_campaigns',
    label: 'Source Campaigns',
    actions: [
      { id: 'create', label: 'Create Campaign' },
      { id: 'read', label: 'View Campaigns' },
      { id: 'update', label: 'Update Campaign' },
      { id: 'toggle_status', label: 'Toggle Campaign Status' },
    ]
  },
  orders: {
    id: 'orders',
    label: 'Order Management',
    actions: [
      { id: 'create', label: 'Create Order' },
      { id: 'read', label: 'View Order' },
      { id: 'update', label: 'Update Order' },
      { id: 'approve', label: 'Approve Order (HR approval of juniors’ orders; Admin = final)' },
      { id: 'manager_approve', label: 'HR Approve Order (juniors’ orders)' },
      { id: 'read_loans', label: 'Read Loans' },
      { id: 'send_reminders', label: 'Send Reminders' },
      { id: 'payment_link_generator', label: 'Generate Payment Link' },
      { id: 'read_payment_history', label: 'Read Payment History' },
      { id: 'record_payment', label: 'Record Payment (mark credit paid / add received amount)' },
      { id: 'revert_payment', label: 'Revert Payment (revert credit / reduce disbursement / refund)' },
      { id: 'read_pending_credits', label: 'View Pending Credits Report' },
      { id: 'read_all', label: 'All Orders Access (Subscriptions page: every order’s subscriptions & payments)' },
      { id: 'update_approved', label: 'Edit Approved Orders (student details only; payments stay locked)' },
      { id: 'create_for_others', label: 'Punch Orders for Others (another counsellor or the company)' },
    ]
  },
  loan_partner: {
    id: 'loan_partner',
    label: 'Loan Partner Management',
    actions: [
      { id: 'create', label: 'Create Loan Partner' },
      { id: 'read', label: 'View Loan Partners' },
      { id: 'update', label: 'Update Loan Partner' },
      { id: 'approve', label: 'Approve Loan Partner' },
      { id: 'toggle_status', label: 'Toggle Loan Partner Status' },
    ]
  },
  task: {
    id: 'task',
    label: 'Task Management',
    actions: [
      { id: 'create', label: 'Create Task' },
      { id: 'read', label: 'View Tasks' },
      { id: 'change_status', label: 'Change Task Status' },
    ]
  },
  leave: {
    id: 'leave',
    label: 'Leave Management',
    actions: [
      { id: 'approve', label: 'Approve / Reject leaves of employees under them (seniors see team leaves without it)' },
    ]
  },
  payroll: {
    id: 'payroll',
    label: 'Payroll & CTC',
    actions: [
      { id: 'read', label: 'View salaries & CTC breakup' },
      { id: 'manage_settings', label: 'Edit salary rules (components, PF, ESI, PT)' },
      { id: 'manage_structures', label: 'Create salary structures, templates & revisions' },
      { id: 'approve_structures', label: 'Approve salary structures & increments' },
      { id: 'run_payroll', label: 'Payroll: monthly calculation, review & adjustments' },
      { id: 'approve_payroll', label: 'Payroll: approve / reject monthly payroll' },
      { id: 'manage_payments', label: 'Salary payments: approve, change, mark paid, manual incentive' },
      { id: 'payslips', label: 'Generate payslips & view every payslip' },
      { id: 'reports', label: 'Payroll report' },
    ]
  },
  hr: {
    id: 'hr',
    label: 'HR (dashboard, letters, joining, exit, documents, expenses)',
    actions: [
      { id: 'dashboard', label: 'HR Dashboard' },
      { id: 'offer_letters', label: 'Offer letters – generate, send, approve account after acceptance' },
      { id: 'offer_notifications', label: 'Notify me when a candidate accepts / declines an offer letter' },
      { id: 'joining', label: 'Joining – activate panel on joining day & send login credentials' },
      { id: 'promotion_letters', label: 'Promotion letters – generate & send (saved to Employee Documents)' },
      { id: 'relieving_letters', label: 'Relieving letters – generate & send (Exit Management)' },
      { id: 'approve_exit', label: 'Approve / reject exit requests (deactivates the account)' },
      { id: 'manage_documents', label: 'Upload employee documents for everyone' },
      { id: 'manage_expenses', label: 'Approve / reject expenses and mark them paid' },
      { id: 'reports', label: 'Employee report' },
    ]
  },
  reports: {
    id: 'reports',
    label: 'Reports & Analytics',
    actions: [
      { id: 'read', label: 'View Reports' },
      { id: 'export', label: 'Export Reports' },
      { id: 'generate', label: 'Generate Reports' },
      { id: 'share', label: 'Share Reports' },
      // one permission per report tab (see pages/reports/ReportsPage.tsx)
      { id: 'stage-summary', label: 'Report: Stages' },
      { id: 'employee-stages', label: 'Report: Employees' },
      { id: 'pool-stages', label: 'Report: Pools' },
      { id: 'pool-revenue', label: 'Report: Revenue' },
      { id: 'revenue-target-report', label: 'Report: Employee Tgt vs Ach' },
      { id: 'order-target-report', label: 'Report: Order Report (team target)' },
      { id: 'utilization', label: 'Report: Employee Efforts' },
      { id: 'consultant-performance', label: 'Report: Employee Performance' },
      { id: 'daily-utilization', label: 'Report: Emp Inputs' },
      { id: 'source-campaign', label: 'Report: Campaign – Lead Stage' },
      { id: 'source-campaign-revenue', label: 'Report: Campaign – Performance' },
      { id: 'salary_sheet', label: 'Report: Salary Sheet' },
      { id: 'state-wise', label: 'Report: State Campaign Performance' },
      { id: 'state-wise-employee', label: 'Report: Employee Performance – State-wise' },
      { id: 'enrolled-stages', label: 'Report: Enrolled Students by Stage' },
    ]
  },
  targets: {
    id: 'targets',
    label: 'Target Management',
    actions: [
      { id: 'create', label: 'Create Target' },
      { id: 'read', label: 'View Target' },
      { id: 'update', label: 'Update Target' },
      { id: 'copy', label: 'Copy Monthly Target' },
    ]
  }

};

export const availableModules = Object.values(modulesConfig);
