// AttendanceCalendarTab.tsx - Updated with employee filtering, status filtering, and attendance management
import { useState, useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Loader2,
  Eye,
  Edit2,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Calendar as CalendarIcon,
  Users,
  Building2,
  Phone,
  PhoneCall,
  BarChart3,
  Activity,
  TrendingUp,
  AlertTriangle,
  Info,
  Check,
  X,
  PartyPopper,
  Plane,
  Sandwich,
  Gift,
  Inbox,
  Search,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { KraLevelCheck } from '@/components/KraLevelCheck';
import { getDataHandlerWithToken, patchTokenDataHandler } from '@/config/services';
import ApiConfig from '@/config/apiConfig';
import { SearchableDropdown } from '@/components/ui/searchable-dropdown';

import { KpiCard } from '@/components/reports/ReportUI';
interface AttendanceRecord {
  _id: string;
  userId: {
    _id: string;
    name: string;
    employeeId: number;
    email: string;
  };
  loginTime: string;
  workHours: number;
  status: 'present' | 'absent' | 'half_day' | 'week_off' | 'logged_in' | 'holiday' | 'leave' | 'late' | 'other';
  date: string;
  leaveType?: 'CL' | 'EL' | 'CO';
  dayType?: 'week_off' | 'holiday';
  compOff?: boolean;
  kraResult: {
    // Common fields
    source?: 'holiday' | 'leave' | 'week_off' | 'comp_off' | 'sandwich';
    /** pending leave of a day decided by work */
    leave?: { leaveId?: string; leaveType?: string; leaveStatus?: string };
    revokedLeave?: { leaveId?: string; leaveType?: string };
    /** sandwich leave policy */
    before?: string;
    after?: string;
    original?: { status?: string; reason?: string; leaveType?: string };
    levels?: any[];
    
    // Holiday specific fields
    holidayId?: string;
    holidayName?: string;
    holidayDescription?: string;
    
    // Leave specific fields
    leaveId?: string;
    leaveType?: string;
    leaveStatus?: string;
    
    // Regular KRA fields (present, half_day, absent)
    roleId?: string;
    userId?: string;
    status?: string;
    appliedCriteria?: string;
    metrics?: {
      dialCalls: number;
      answeredCalls: number;
      talkTime: number;
      bookings: number;
      demoConducts: number;
    };
    thresholds?: {
      answeredCalls: number;
      talkTime: number;
      dialCalls: number;
      bookings: number;
      demoConducts: number;
    };
    reason?: string;
    startDate?: string;
    endDate?: string;
  } | null;
  reason?: string;
  attendanceRequest: {
    _id: string;
    status: 'pending' | 'approved' | 'rejected';
    requestedStatus: string;
    requestReason: string;
    requestedBy: {
      _id: string;
      name: string;
      employeeId: number;
      email: string;
    };
    createdAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
  statusChangeRemark?: string;
  statusChangedAt?: string;
  statusChangedBy?: string;
}

interface Employee {
  _id: string;
  name: string;
  employeeId: number;
  email: string;
  status?: string;
  isBlocked?: boolean;
}

interface CalendarHoliday {
  _id: string;
  date: string;
  name: string;
  description?: string;
}

interface CalendarLeave {
  _id: string;
  leaveType: 'CL' | 'EL' | 'CO';
  status: 'pending' | 'approved';
  subject?: string;
  leaveFrom: string;
  leaveTo: string;
  revocations?: { _id: string; date: string; status: string }[];
}

/** All employees, one month: counts by status per day. */
interface MonthOverview {
  totalEmployees: number;
  days: { date: string; counts: Record<string, number> }[];
  holidays: CalendarHoliday[];
}

/** All employees, one day. */
interface DayOverview {
  date: string;
  holiday: CalendarHoliday | null;
  employees: { _id: string; name: string; email: string; employeeId: number | null; record: AttendanceRecord | null }[];
}

const OVERVIEW_CHIPS: { status: string; short: string; className: string }[] = [
  { status: 'present', short: 'P', className: 'text-emerald-700' },
  { status: 'absent', short: 'A', className: 'text-rose-700' },
  { status: 'half_day', short: 'HD', className: 'text-amber-700' },
  { status: 'leave', short: 'L', className: 'text-violet-700' },
  { status: 'logged_in', short: 'In', className: 'text-sky-700' },
];

const DAY_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'half_day', label: 'Half Day' },
  { value: 'leave', label: 'Leave' },
  { value: 'logged_in', label: 'Logged In' },
  { value: 'holiday', label: 'Holiday' },
  { value: 'week_off', label: 'Week Off' },
  { value: 'none', label: 'No record' },
];

interface PendingRequest {
  _id: string;
  status: string;
  requestedStatus: string;
  requestReason: string;
  createdAt: string;
  requestedBy?: { _id: string; name: string; employeeId?: number; email?: string };
  attendanceId?: { _id: string; date: string; status: string; reason?: string };
}

/** Employees whose attendance is kept (inactive / resigned are left out). */
const isWorking = (e: Employee) => (!e.status || ['active', 'probation'].includes(e.status)) && !e.isBlocked;

const dayKeyOf = (value: string | Date) => {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const LEAVE_NAMES: Record<string, string> = { CL: 'Casual Leave', EL: 'Earned Leave', CO: 'Comp Off' };

interface AttendanceCalendarTabProps {
  employees: Employee[];
  leaves?: any[];
  onRefresh?: () => void;
  fetching?: boolean;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

// Helper to format date
const formatDateDisplay = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

// Helper to format time
const formatTime = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Helper to format duration
const formatDuration = (hours: number) => {
  if (!hours && hours !== 0) return '--:--';
  const hrs = Math.floor(hours);
  const mins = Math.round((hours - hrs) * 60);
  return `${hrs}h ${mins}m`;
};

// Helper to get status color
const getStatusColor = (status: string) => {
  switch (status) {
    case 'present':
      return 'text-emerald-600 bg-emerald-50 border-emerald-200';
    case 'absent':
      return 'text-red-600 bg-red-50 border-red-200';
    case 'half_day':
      return 'text-amber-600 bg-amber-50 border-amber-200';
    case 'week_off':
      return 'text-blue-600 bg-blue-50 border-blue-200';
    case 'holiday':
      return 'text-orange-600 bg-orange-50 border-orange-200';
    case 'late':
      return 'text-sky-600 bg-sky-50 border-sky-200';
    case 'other':
      return 'text-violet-600 bg-violet-50 border-violet-200';
    case 'logged_in':
      return 'text-purple-600 bg-purple-50 border-purple-200';
    case 'leave':
      return 'text-indigo-600 bg-indigo-50 border-indigo-200';
    default:
      return 'text-slate-600 bg-slate-50 border-slate-200';
  }
};

// Helper to get status label
const getStatusLabel = (status: string) => {
  switch (status) {
    case 'present':
      return 'Present';
    case 'absent':
      return 'Absent';
    case 'half_day':
      return 'Half Day';
    case 'week_off':
      return 'Week Off';
    case 'holiday':
      return 'Holiday';
    case 'late':
      return 'Late';
    case 'other':
      return 'Other';
    case 'logged_in':
      return 'Logged In';
    case 'leave':
      return 'Leave';
    default:
      return status;
  }
};

// Helper to get status icon
const getStatusIcon = (status: string) => {
  switch (status) {
    case 'present':
      return CheckCircle;
    case 'absent':
      return XCircle;
    case 'half_day':
      return Clock;
    case 'week_off':
      return CalendarIcon;
    case 'holiday':
      return CalendarIcon;
    case 'logged_in':
      return Activity;
    case 'leave':
      return Plane;
    default:
      return Info;
  }
};

export function AttendanceCalendarTab({ 
  employees, 
  leaves = [],
  onRefresh,
  fetching 
}: AttendanceCalendarTabProps) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedEmployee, setSelectedEmployee] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editRemark, setEditRemark] = useState('');
  const [editStatus, setEditStatus] = useState('');
  // Holidays (with reason) and leaves of the month for the calendar
  const [holidays, setHolidays] = useState<CalendarHoliday[]>([]);
  const [monthLeaves, setMonthLeaves] = useState<CalendarLeave[]>([]);
  // Attendance requests (employee asked for present): approve / reject with reason
  const [requests, setRequests] = useState<PendingRequest[]>([]);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [rejecting, setRejecting] = useState<{ id: string; name: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  // No employee selected: everyone's month, and everyone's attendance of a clicked day
  const [overview, setOverview] = useState<MonthOverview | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  const [dayDate, setDayDate] = useState('');
  const [dayData, setDayData] = useState<DayOverview | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const [daySearch, setDaySearch] = useState('');
  const [dayStatus, setDayStatus] = useState('all');
  /** A record opened from the day list: go back to the list when it closes. */
  const [returnToDay, setReturnToDay] = useState(false);

  const workingEmployees = useMemo(() => employees.filter(isWorking), [employees]);

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  /** Everyone: counts per day of the month + holidays. */
  const fetchOverview = async () => {
    try {
      setLoading(true);
      const res = await getDataHandlerWithToken(
        ApiConfig.attendanceCalendarOverview,
        { month: currentMonth + 1, year: currentYear },
        null,
        true,
      );
      setOverview(res || null);
      setHolidays(Array.isArray(res?.holidays) ? res.holidays : []);
    } catch (error: unknown) {
      setOverview(null);
      toast({ title: 'Error', description: (error as { message?: string })?.message || 'Failed to load attendance', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  /** Everyone's attendance on one day (YYYY-MM-DD). */
  const fetchDay = async (date: string) => {
    try {
      setDayLoading(true);
      const res = await getDataHandlerWithToken(ApiConfig.attendanceCalendarDay, { date }, null, true);
      setDayData(res || null);
    } catch (error: unknown) {
      setDayData(null);
      toast({ title: 'Error', description: (error as { message?: string })?.message || 'Failed to load the day', variant: 'destructive' });
    } finally {
      setDayLoading(false);
    }
  };

  // Fetch attendance for selected employee and month (everyone when none is selected)
  const fetchAttendance = async () => {
    if (!selectedEmployee) {
      setAttendanceData([]);
      setMonthLeaves([]);
      await fetchOverview();
      if (dayDate && (dayOpen || returnToDay)) await fetchDay(dayDate);
      return;
    }

    try {
      setLoading(true);
      const query = {
        userId: selectedEmployee,
        month: currentMonth + 1,
        year: currentYear
      };
      const response = await getDataHandlerWithToken(
        ApiConfig.attendanceCalendar,
        query,
        null,
        true
      );

      setAttendanceData(Array.isArray(response?.records) ? response.records : []);
      setHolidays(Array.isArray(response?.holidays) ? response.holidays : []);
      setMonthLeaves(Array.isArray(response?.leaves) ? response.leaves : []);
    } catch (error) {
      console.error('Failed to fetch attendance:', error);
      toast({
        title: 'Error',
        description: 'Failed to load attendance data',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, [selectedEmployee, currentMonth, currentYear]);

  // Back to the day list after the record opened from it is closed
  useEffect(() => {
    if (returnToDay && !isViewModalOpen && !isEditModalOpen && !rejecting) {
      setReturnToDay(false);
      setDayOpen(true);
    }
  }, [returnToDay, isViewModalOpen, isEditModalOpen, rejecting]);

  const openDayRecord = (record: AttendanceRecord) => {
    setSelectedRecord(record);
    setEditRemark(record.reason || '');
    setEditStatus(record.status);
    setDayOpen(false);
    setReturnToDay(true);
    setIsViewModalOpen(true);
  };

  const overviewOn = (day: number) => {
    const key = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return overview?.days.find((d) => dayKeyOf(d.date) === key)?.counts || null;
  };

  const dayRows = useMemo(() => {
    const q = daySearch.trim().toLowerCase();
    return (dayData?.employees || []).filter((e) => {
      if (dayStatus === 'none' ? !!e.record : dayStatus !== 'all' && e.record?.status !== dayStatus) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || String(e.employeeId ?? '').includes(q);
    });
  }, [dayData, daySearch, dayStatus]);

  const dayCounts = useMemo(() => {
    const c: Record<string, number> = { all: dayData?.employees.length || 0, none: 0 };
    for (const e of dayData?.employees || []) {
      const k = e.record?.status || 'none';
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [dayData]);

  /* ---------------- attendance requests ---------------- */
  const fetchRequests = async () => {
    try {
      const res = await getDataHandlerWithToken(ApiConfig.attendanceRequests, { status: 'pending' }, null, true);
      setRequests(Array.isArray(res) ? res : res?.data || []);
    } catch {
      /* not allowed / offline: the list stays empty */
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  /** Approve = mark the requested status; reject needs a reason. */
  const reviewRequest = async (requestId: string, action: 'approve' | 'reject', remark?: string) => {
    if (action === 'reject' && !remark?.trim()) {
      toast({ title: 'Reason required', description: 'Write why the request is rejected', variant: 'destructive' });
      return;
    }
    try {
      setReviewingId(requestId);
      await patchTokenDataHandler(
        ApiConfig.reviewAttendanceRequest(requestId),
        { action, ...(remark?.trim() ? { remark: remark.trim() } : {}) },
        true,
      );
      toast({
        title: action === 'approve' ? 'Request approved' : 'Request rejected',
        description: action === 'approve' ? 'Attendance updated' : 'The employee will see the reason',
      });
      setRejecting(null);
      setRejectReason('');
      setIsViewModalOpen(false);
      await fetchRequests();
      await fetchAttendance();
    } catch (error: any) {
      toast({
        title: 'Error',
        // services.ts throws the response body itself (error.message), not the axios error
        description: (Array.isArray(error?.message) ? error.message.join(', ') : error?.message) || error?.response?.data?.message || 'Failed to review the request',
        variant: 'destructive',
      });
    } finally {
      setReviewingId(null);
    }
  };

  /** Holiday / leave of a day (shown even when there is no attendance record yet). */
  const holidayOn = (day: number) => {
    const key = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return holidays.find((h) => dayKeyOf(h.date) === key) || null;
  };
  const leaveOn = (day: number) => {
    const d = new Date(currentYear, currentMonth, day).getTime();
    return (
      monthLeaves.find((l) => {
        const from = new Date(l.leaveFrom);
        const to = new Date(l.leaveTo || l.leaveFrom);
        from.setHours(0, 0, 0, 0);
        to.setHours(0, 0, 0, 0);
        return d >= from.getTime() && d <= to.getTime();
      }) || null
    );
  };

  // Get attendance for a specific date
  const getAttendanceForDate = (day: number) => {
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const records = attendanceData.filter(record => {
      const recordDate = new Date(record.date);
      const recordDateStr = `${recordDate.getFullYear()}-${String(recordDate.getMonth() + 1).padStart(2, '0')}-${String(recordDate.getDate()).padStart(2, '0')}`;
      return recordDateStr === dateStr;
    });

    // Sort by priority: present > half_day > absent > week_off > logged_in
    const priority = { present: 0, half_day: 1, absent: 2, week_off: 3, holiday: 4, logged_in: 5 };
    records.sort((a, b) => (priority[a.status as keyof typeof priority] || 99) - (priority[b.status as keyof typeof priority] || 99));
    
    return records.length > 0 ? records[0] : null;
  };

  // Check if a date has attendance request
  const hasAttendanceRequest = (record: AttendanceRecord | null) => {
    return record?.attendanceRequest && record.attendanceRequest.status === 'pending';
  };

  // Get filtered attendance records for display
  const getFilteredRecords = () => {
    if (statusFilter === 'all') return attendanceData;
    return attendanceData.filter(record => record.status === statusFilter);
  };

  // Generate calendar days
  const generateCalendarDays = () => {
    const firstDay = new Date(currentYear, currentMonth, 1);
    const lastDay = new Date(currentYear, currentMonth + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days: (number | null)[] = [];
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }
    return days;
  };

  // Handle date click
  const handleDateClick = (day: number | null) => {
    if (!day) return;
    if (!selectedEmployee) {
      const key = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      setDayDate(key);
      setDayData(null);
      setDaySearch('');
      setDayStatus('all');
      setDayOpen(true);
      fetchDay(key);
      return;
    }
    const record = getAttendanceForDate(day);
    if (record) {
      setSelectedRecord(record);
      setEditRemark(record.reason || '');
      setEditStatus(record.status);
      setIsViewModalOpen(true);
    } else {
      const h = holidayOn(day);
      const l = leaveOn(day);
      toast({
        title: h ? `Holiday: ${h.name}` : l ? `${LEAVE_NAMES[l.leaveType] || 'Leave'} (${l.status})` : 'No Record',
        description: h ? h.description || 'Declared holiday' : l ? l.subject || 'Leave' : 'No attendance record found for this date',
      });
    }
  };

  // Handle mark as present
  const handleMarkAsPresent = async () => {
    if (!selectedRecord) return;

    try {
      setIsSubmitting(true);
      const endpoint = ApiConfig.changeattendenceStatus(selectedRecord._id);
      const payload = {
        status: 'present',
        remark: editRemark
      };
      const response = await patchTokenDataHandler(endpoint, payload, true);

      if (response) {
        toast({
          title: 'Success',
          description: 'Attendance status updated successfully',
        });
        setIsEditModalOpen(false);
        setIsViewModalOpen(false);
        setSelectedRecord(null);
        await fetchAttendance();
        if (onRefresh) onRefresh();
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error?.response?.data?.message || 'Failed to update attendance',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open edit modal
  const openEditModal = () => {
    setIsViewModalOpen(false);
    setEditStatus(selectedRecord?.status || '');
    setEditRemark(selectedRecord?.reason || '');
    setIsEditModalOpen(true);
  };

  // Navigation functions
  const navigatePrevious = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const navigateNext = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const navigateToday = () => {
    setCurrentDate(new Date());
  };

  // Render monthly calendar
  const renderMonthlyCalendar = () => {
    const days = generateCalendarDays();
    const weeks = [];
    for (let i = 0; i < days.length; i += 7) {
      weeks.push(days.slice(i, i + 7));
    }

    return (
      <Card className="bg-white border-0 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-100">
          {DAYS.map(day => (
            <div key={day} className="py-2 text-center text-xs font-medium text-slate-500 bg-slate-50">
              {day}
            </div>
          ))}
        </div>
        <div className="p-2">
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="grid grid-cols-7 gap-0.5">
              {week.map((day, dayIndex) => {
                const record = day && selectedEmployee ? getAttendanceForDate(day) : null;
                const hasRequest = record ? hasAttendanceRequest(record) : false;
                const holiday = day ? holidayOn(day) : null;
                const counts = day && !selectedEmployee ? overviewOn(day) : null;
                const leave = day ? leaveOn(day) : null;
                const isToday = day === new Date().getDate() && 
                               currentMonth === new Date().getMonth() && 
                               currentYear === new Date().getFullYear();

                return (
                  <div
                    key={dayIndex}
                    onClick={() => handleDateClick(day)}
                    className={cn(
                      "relative rounded-lg p-2 cursor-pointer transition-all duration-200 min-h-[60px]",
                      "hover:bg-slate-50 hover:scale-[1.02]",
                      day === null && "hover:bg-transparent cursor-default",
                      record && getStatusColor(record.status).split(' ')[1],
                      !record && holiday && 'bg-orange-50',
                      !record && !holiday && leave && (leave.status === 'approved' ? 'bg-indigo-50' : 'bg-amber-50/60'),
                      isToday && "ring-2 ring-orange-500 ring-offset-1",
                      !record && day !== null && "hover:bg-slate-50"
                    )}
                  >
                    {day !== null && (
                      <>
                        <div className={cn(
                          "text-sm font-medium",
                          record ? "text-slate-700" : "text-slate-400"
                        )}>
                          {day}
                        </div>
                        {record && (
                          <div className="mt-1 space-y-0.5">
                            <div className="text-[9px] font-medium text-slate-600 truncate">
                              {getStatusLabel(record.status)}
                              {record.status === 'leave' && record.leaveType ? ` · ${record.leaveType}` : ''}
                            </div>
                            {record.compOff && (
                              <div className="flex items-center gap-0.5 text-[8px] font-semibold text-emerald-700 truncate">
                                <Gift className="h-2.5 w-2.5" /> Comp Off ({record.dayType === 'holiday' ? 'holiday' : 'week off'})
                              </div>
                            )}
                            {record.kraResult?.source === 'sandwich' && (
                              <div className="flex items-center gap-0.5 text-[8px] font-semibold text-rose-700 truncate">
                                <Sandwich className="h-2.5 w-2.5" /> Sandwich
                              </div>
                            )}
                            {record.kraResult?.leave?.leaveStatus === 'pending' && (
                              <div className="text-[8px] font-semibold text-amber-700 truncate">
                                {record.kraResult.leave.leaveType} leave pending
                              </div>
                            )}
                            {record.kraResult?.revokedLeave && (
                              <div className="text-[8px] font-semibold text-sky-700 truncate">Leave revoked</div>
                            )}
                            {record.status === 'holiday' && record.kraResult?.holidayName && (
                              <div className="text-[8px] text-orange-700 truncate" title={record.reason}>
                                {record.kraResult.holidayName}
                              </div>
                            )}
                            {hasRequest && (
                              <div className="absolute top-1 right-1">
                                <AlertTriangle className="w-3 h-3 text-amber-500" />
                              </div>
                            )}
                          </div>
                        )}
                        {counts && (
                          <div className="mt-1 flex flex-wrap gap-x-1.5 gap-y-0 text-[9px] font-semibold leading-tight">
                            {OVERVIEW_CHIPS.filter((c) => counts[c.status]).map((c) => (
                              <span key={c.status} className={c.className} title={getStatusLabel(c.status)}>
                                {c.short} {counts[c.status]}
                              </span>
                            ))}
                          </div>
                        )}
                        {!record && holiday && (
                          <div className="mt-1 space-y-0.5" title={holiday.description || holiday.name}>
                            <div className="flex items-center gap-0.5 text-[9px] font-semibold text-orange-700">
                              <PartyPopper className="h-2.5 w-2.5" /> Holiday
                            </div>
                            <div className="text-[8px] text-orange-700 truncate">{holiday.name}</div>
                          </div>
                        )}
                        {!record && !holiday && leave && (
                          <div className="mt-1 space-y-0.5" title={leave.subject}>
                            <div className={cn('text-[9px] font-semibold truncate', leave.status === 'approved' ? 'text-indigo-700' : 'text-amber-700')}>
                              {leave.leaveType} leave
                            </div>
                            <div className={cn('text-[8px] truncate', leave.status === 'approved' ? 'text-indigo-600' : 'text-amber-600')}>
                              {leave.status === 'approved' ? 'Approved' : 'Pending'}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </Card>
    );
  };

  // Render stats summary
  const renderStats = () => {
    const total = attendanceData.length;
    const present = attendanceData.filter(r => r.status === 'present').length;
    const absent = attendanceData.filter(r => r.status === 'absent').length;
    const halfDay = attendanceData.filter(r => r.status === 'half_day').length;
    const leaveDays = attendanceData.filter(r => r.status === 'leave').length;
    const compOff = attendanceData.filter(r => r.compOff).length;
    const pendingRequests = attendanceData.filter(r => r.attendanceRequest?.status === 'pending').length;

    return (
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard icon={Activity} tone="teal" label="Total" value={total} />
        <KpiCard icon={CheckCircle} tone="green" label="Present" value={present} sub={compOff ? `${compOff} comp off day(s)` : undefined} />
        <KpiCard icon={XCircle} tone="rose" label="Absent" value={absent} />
        <KpiCard icon={Clock} tone="amber" label="Half Day" value={halfDay} />
        <KpiCard icon={Plane} tone="violet" label="Leave" value={leaveDays} />
        <KpiCard icon={AlertTriangle} tone="amber" label="Pending Requests" value={pendingRequests} />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-3 flex-1">
          <div className="flex-1 min-w-[200px]">
            <SearchableDropdown
              options={workingEmployees.map(emp => ({
                value: emp._id,
                label: `${emp.name} (#${emp.employeeId})`
              }))}
              value={selectedEmployee}
              onValueChange={(value) => {
                setSelectedEmployee(value);
                setStatusFilter('all');
              }}
              placeholder="All employees (select one for their calendar)"
              allowClear
              className="mt-1"
            />
          </div>
          {/* <div className="w-[180px]">
            <Label className="text-xs font-semibold text-slate-500 uppercase">Status</Label>
            <Select 
              value={statusFilter} 
              onValueChange={setStatusFilter}
              disabled={!selectedEmployee}
            >
              <SelectTrigger className="mt-1 rounded-xl border-slate-200">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="present">Present</SelectItem>
                <SelectItem value="half_day">Half Day</SelectItem>
                <SelectItem value="absent">Absent</SelectItem>
                <SelectItem value="week_off">Week Off</SelectItem>
                <SelectItem value="logged_in">Logged In</SelectItem>
              </SelectContent>
            </Select>
          </div> */}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-white rounded-xl border border-slate-200 p-1 shadow-sm">
            <Button
              variant="ghost"
              size="sm"
              onClick={navigatePrevious}
              className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium text-slate-700 min-w-[100px] text-center">
              {MONTHS[currentMonth]} {currentYear}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={navigateNext}
              className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={navigateToday}
            className="h-9 px-3 border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl"
          >
            Today
          </Button>
          {(
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAttendance}
              disabled={loading}
              className="h-9 px-3 border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl"
            >
              <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => { fetchRequests(); setRequestsOpen(true); }}
            className="h-9 px-3 border-amber-200 text-amber-700 hover:bg-amber-50 rounded-xl"
          >
            <Inbox className="w-4 h-4 mr-1.5" />
            Requests
            {requests.length > 0 && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">{requests.length}</span>
            )}
          </Button>
        </div>
      </div>

      {/* Stats */}
      {selectedEmployee && !loading && attendanceData.length > 0 && renderStats()}

      {/* Content */}
      {!selectedEmployee && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span className="flex items-center gap-1.5 font-medium text-slate-600">
            <Users className="h-3.5 w-3.5" /> All employees{overview ? ` (${overview.totalEmployees} active)` : ''}: click a date to see everyone's attendance
          </span>
          {OVERVIEW_CHIPS.map((c) => (
            <span key={c.status}><b className={c.className}>{c.short}</b> {getStatusLabel(c.status)}</span>
          ))}
        </div>
      )}
      {loading && !(!selectedEmployee && overview) ? (
        <Card className="bg-white border-0 shadow-sm">
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-400" />
            <p className="mt-3 text-slate-500">Loading attendance data...</p>
          </div>
        </Card>
      ) : selectedEmployee && attendanceData.length === 0 && !holidays.length && !monthLeaves.length ? (
        <Card className="bg-white border-0 shadow-sm">
          <div className="flex flex-col items-center justify-center py-20">
            <CalendarIcon className="w-12 h-12 text-slate-300" />
            <h3 className="mt-3 text-base font-medium text-slate-700">No attendance records</h3>
            <p className="text-sm text-slate-400">No attendance data found for this period</p>
          </div>
        </Card>
      ) : (
        renderMonthlyCalendar()
      )}

      {/* Everyone's attendance on one day (no employee selected) */}
      <Dialog open={dayOpen} onOpenChange={setDayOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-3xl max-h-[calc(100dvh-1.5rem)] overflow-hidden rounded-2xl p-4 sm:p-6 flex flex-col">
          <DialogHeader>
            <DialogTitle className="pr-6 text-lg sm:text-xl text-slate-800 flex items-center gap-2">
              <Users className="h-5 w-5 text-orange-500" />
              Attendance of all employees
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-2">
              {dayDate && formatDateDisplay(new Date(`${dayDate}T00:00:00`).toISOString())}
              {dayData?.holiday && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700">
                  <PartyPopper className="h-3 w-3" /> {dayData.holiday.name}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap gap-1.5">
            {DAY_FILTERS.filter((f) => f.value === 'all' || dayCounts[f.value]).map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setDayStatus(f.value)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                  dayStatus === f.value ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                )}
              >
                {f.label} <span className="text-slate-400">{dayCounts[f.value] || 0}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={daySearch}
              onChange={(e) => setDaySearch(e.target.value)}
              placeholder="Search name, email or ID"
              className="pl-9 rounded-xl border-slate-200"
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto -mx-1 px-1">
            {dayLoading && !dayData ? (
              <div className="flex items-center justify-center py-12 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-orange-400" /> Loading...
              </div>
            ) : !dayRows.length ? (
              <p className="py-12 text-center text-sm text-slate-400">No employees match</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {dayRows.map((e) => {
                  const r = e.record;
                  return (
                    <li key={e._id}>
                      <button
                        type="button"
                        disabled={!r}
                        onClick={() => r && openDayRecord(r)}
                        className={cn(
                          'flex w-full flex-col gap-1 px-3 py-2.5 text-left sm:flex-row sm:items-center sm:gap-3',
                          r ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default opacity-70',
                        )}
                      >
                        <div className="min-w-0 sm:w-56 sm:shrink-0">
                          <p className="truncate text-sm font-medium text-slate-800">{e.name || 'Unknown'}</p>
                          <p className="truncate text-[11px] text-slate-400">#{e.employeeId ?? 'N/A'}{e.email ? ` · ${e.email}` : ''}</p>
                        </div>
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          {r ? (
                            <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium', getStatusColor(r.status))}>
                              {getStatusLabel(r.status)}{r.status === 'leave' && r.leaveType ? ` · ${r.leaveType}` : ''}
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">No record</span>
                          )}
                          {r?.attendanceRequest?.status === 'pending' && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-amber-600">
                              <AlertTriangle className="h-3 w-3" /> Request
                            </span>
                          )}
                          {r?.reason && <span className="truncate text-xs text-slate-500" title={r.reason}>{r.reason}</span>}
                        </div>
                        {r && <Eye className="hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isViewModalOpen} onOpenChange={setIsViewModalOpen}>
  <DialogContent className="rounded-2xl max-w-2xl max-h-[80vh] overflow-y-auto">
    <DialogHeader>
      <DialogTitle className="text-xl text-slate-800 flex items-center gap-2">
        <Eye className="h-5 w-5 text-orange-500" />
        Attendance Details
      </DialogTitle>
      <DialogDescription>
        {selectedRecord && formatDateDisplay(selectedRecord.date)}
      </DialogDescription>
    </DialogHeader>
    {selectedRecord && (
      <div className="space-y-5">
        {/* Basic Info */}
        <div className="bg-slate-50 p-4 rounded-xl">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-500 uppercase font-semibold">Employee</p>
              <p className="mt-1 font-medium text-slate-800">
                {selectedRecord.userId?.name || 'Unknown'}
              </p>
              <p className="text-xs text-slate-500">
                #{selectedRecord.userId?.employeeId || 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase font-semibold">Status</p>
              <div className="mt-1">
                <span className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg",
                  getStatusColor(selectedRecord.status)
                )}>
                  {(() => {
                    const Icon = getStatusIcon(selectedRecord.status);
                    return <Icon className="w-3.5 h-3.5" />;
                  })()}
                  {getStatusLabel(selectedRecord.status)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Attendance Request */}
        {selectedRecord.attendanceRequest && (
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-amber-800">Attendance Request</p>
                <p className="text-xs text-amber-700 mt-1">
                  <span className="font-semibold">Status:</span> {selectedRecord.attendanceRequest.status}
                </p>
                <p className="text-xs text-amber-700">
                  <span className="font-semibold">Requested Status:</span> {selectedRecord.attendanceRequest.requestedStatus}
                </p>
                <p className="text-xs text-amber-700 mt-1">
                  <span className="font-semibold">Reason:</span> {selectedRecord.attendanceRequest.requestReason}
                </p>
                {(selectedRecord.attendanceRequest as any).reviewRemark && selectedRecord.attendanceRequest.status !== 'pending' && (
                  <p className="text-xs text-amber-700 mt-1">
                    <span className="font-semibold">Review remark:</span> {(selectedRecord.attendanceRequest as any).reviewRemark}
                  </p>
                )}
                {selectedRecord.attendanceRequest.status === 'pending' && (selectedRecord.attendanceRequest as any)._id && (
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      disabled={reviewingId === (selectedRecord.attendanceRequest as any)._id}
                      onClick={() => reviewRequest((selectedRecord.attendanceRequest as any)._id, 'approve')}
                      className="h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Approve &amp; mark {getStatusLabel(selectedRecord.attendanceRequest.requestedStatus as any)}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRejectReason('');
                        setRejecting({ id: (selectedRecord.attendanceRequest as any)._id, name: selectedRecord.userId?.name || 'Employee' });
                      }}
                      className="h-8 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <X className="mr-1 h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {selectedRecord.reason && (selectedRecord.kraResult?.source === 'sandwich' || selectedRecord.compOff || selectedRecord.kraResult?.leave || selectedRecord.kraResult?.revokedLeave || selectedRecord.status === 'leave') && (
          <div className={cn(
            'rounded-xl border p-4 text-sm',
            selectedRecord.kraResult?.source === 'sandwich' ? 'border-rose-200 bg-rose-50 text-rose-800'
              : selectedRecord.compOff ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-indigo-200 bg-indigo-50 text-indigo-800',
          )}>
            <p className="flex items-center gap-1.5 font-semibold">
              {selectedRecord.kraResult?.source === 'sandwich' ? <><Sandwich className="h-4 w-4" /> Sandwich leave policy</>
                : selectedRecord.compOff ? <><Gift className="h-4 w-4" /> Comp off earned</>
                : selectedRecord.status === 'leave' ? <><Plane className="h-4 w-4" /> {LEAVE_NAMES[selectedRecord.leaveType || ''] || 'Leave'}</>
                : 'Note'}
            </p>
            <p className="mt-1 text-xs">{selectedRecord.reason}</p>
          </div>
        )}

        {/* KRA Result */}
        {selectedRecord.kraResult && selectedRecord.kraResult.source !== 'sandwich' && (
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold mb-3">
              {selectedRecord.kraResult.source === 'holiday' ? 'Holiday Details' : 
               selectedRecord.kraResult.source === 'leave' ? 'Leave Details' : 
               'KRA Performance'}
            </p>
            <div className="bg-slate-50 p-4 rounded-xl space-y-3">
              
              {/* Holiday Source */}
              {selectedRecord.kraResult.source === 'holiday' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Holiday Name</p>
                      <p className="text-sm font-medium text-slate-700">
                        {selectedRecord.kraResult.holidayName || 'N/A'}
                      </p>
                    </div>
                    {selectedRecord.kraResult.holidayDescription && (
                    <div>
                      <p className="text-xs text-slate-500">Description</p>
                      <p className="text-sm text-slate-700">
                        {selectedRecord.kraResult.holidayDescription}
                      </p>
                    </div>
                  )}
                    
                  </div>
                  
                </div>
              )}

              {/* Leave Source */}
              {selectedRecord.kraResult.source === 'leave' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Leave Type</p>
                      <p className="text-sm font-medium text-slate-700">
                        {selectedRecord.kraResult.leaveType || 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Leave Status</p>
                      <p className="text-sm font-medium text-slate-700">
                        {selectedRecord.kraResult.leaveStatus || 'N/A'}
                      </p>
                    </div>
                  </div>
                  {selectedRecord.kraResult.leaveId && (
                    <div>
                      <p className="text-xs text-slate-500">Leave ID</p>
                      <p className="text-sm text-slate-700">
                        {selectedRecord.kraResult.leaveId}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Regular KRA Result (present, half_day, absent) */}
              {!selectedRecord.kraResult.source && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                      <p className="text-xs text-slate-500">Status</p>
                      <p className="text-sm font-medium text-slate-700">
                        {selectedRecord.kraResult.status}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Applied Criteria</p>
                      <p className="text-sm font-medium text-slate-700">
                        {selectedRecord.kraResult.appliedCriteria}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-slate-500">Reason</p>
                      <p className="text-sm text-slate-700">
                        {selectedRecord.kraResult.reason}
                      </p>
                    </div>
                  </div>

                  <KraLevelCheck levels={(selectedRecord.kraResult as any).levels} />

                  {selectedRecord.kraResult.metrics && (
                    <div className="border-t border-slate-200 pt-3">
                      <p className="text-xs text-slate-500 font-semibold mb-2">Metrics</p>
                      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        <div>
                          <p className="text-xs text-slate-400">Dial Calls</p>
                          <p className="text-sm font-medium text-slate-700">
                            {selectedRecord.kraResult.metrics.dialCalls}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Answered Calls</p>
                          <p className="text-sm font-medium text-slate-700">
                            {selectedRecord.kraResult.metrics.answeredCalls}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Talk Time (s)</p>
                          <p className="text-sm font-medium text-slate-700">
                            {selectedRecord.kraResult.metrics.talkTime}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Bookings</p>
                          <p className="text-sm font-medium text-slate-700">
                            {selectedRecord.kraResult.metrics.bookings}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-400">Demo Conducts</p>
                          <p className="text-sm font-medium text-slate-700">
                            {selectedRecord.kraResult.metrics.demoConducts}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {selectedRecord.reason && !selectedRecord.kraResult && (
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Reason</p>
            <div className="mt-1 bg-slate-50 p-3 rounded-xl text-sm text-slate-700">
              {selectedRecord.reason}
            </div>
          </div>
        )}
      </div>
    )}
    <DialogFooter className="gap-2">
      <Button
        variant="outline"
        onClick={() => setIsViewModalOpen(false)}
        className="rounded-xl border-slate-200"
      >
        Close
      </Button>
      {selectedRecord && selectedRecord.status !== 'present' && selectedRecord.status !== 'holiday' && selectedRecord.status !== 'week_off' && (
        <Button
          onClick={openEditModal}
          className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
        >
          <Edit2 className="h-4 w-4 mr-2" />
          Mark as Present
        </Button>
      )}
    </DialogFooter>
  </DialogContent>
</Dialog>

      {/* Edit Attendance Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl text-slate-800">Mark as Present</DialogTitle>
            <DialogDescription>
              Update attendance status to present
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-sm font-medium text-slate-700">Current Status</Label>
              <div className="mt-1.5">
                <span className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg",
                  getStatusColor(editStatus)
                )}>
                  {getStatusLabel(editStatus)}
                </span>
              </div>
            </div>
            <div>
              <Label className="text-sm font-medium text-slate-700">Remark</Label>
              <Textarea
                placeholder="Add a remark for this change..."
                value={editRemark}
                onChange={(e) => setEditRemark(e.target.value)}
                className="mt-1.5 rounded-xl border-slate-200 focus:border-orange-500 focus:ring-orange-500"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsEditModalOpen(false)}
              className="rounded-xl border-slate-200"
            >
              Cancel
            </Button>
            <Button
              onClick={handleMarkAsPresent}
              disabled={isSubmitting}
              className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Confirm Present
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pending attendance requests */}
      <Dialog open={requestsOpen} onOpenChange={setRequestsOpen}>
        <DialogContent className="rounded-2xl max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl text-slate-800 flex items-center gap-2">
              <Inbox className="h-5 w-5 text-amber-500" /> Attendance requests
            </DialogTitle>
            <DialogDescription>Employees asking to change a day's attendance. Approve to mark it, or reject with a reason.</DialogDescription>
          </DialogHeader>
          {requests.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No pending requests</p>
          ) : (
            <div className="space-y-2">
              {requests.map((r) => (
                <div key={r._id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {r.requestedBy?.name || 'Employee'}
                      {r.requestedBy?.employeeId ? <span className="ml-1 text-xs font-normal text-slate-400">#{r.requestedBy.employeeId}</span> : null}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.attendanceId?.date ? formatDateDisplay(r.attendanceId.date) : '—'} ·{' '}
                      {getStatusLabel((r.attendanceId?.status || 'absent') as any)} → <span className="font-semibold text-slate-700">{getStatusLabel(r.requestedStatus as any)}</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600">"{r.requestReason}"</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      disabled={reviewingId === r._id}
                      onClick={() => reviewRequest(r._id, 'approve')}
                      className="h-8 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      {reviewingId === r._id ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1 h-3.5 w-3.5" />}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => { setRejectReason(''); setRejecting({ id: r._id, name: r.requestedBy?.name || 'Employee' }); }}
                      className="h-8 rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <X className="mr-1 h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject with reason */}
      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl text-slate-800">Reject request</DialogTitle>
            <DialogDescription>{rejecting?.name} will see this reason.</DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Why is this request rejected?"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="rounded-xl border-slate-200"
            rows={3}
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejecting(null)} className="rounded-xl border-slate-200">Cancel</Button>
            <Button
              disabled={!rejectReason.trim() || reviewingId === rejecting?.id}
              onClick={() => rejecting && reviewRequest(rejecting.id, 'reject', rejectReason)}
              className="rounded-xl bg-rose-600 text-white hover:bg-rose-700"
            >
              {reviewingId === rejecting?.id && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}