import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { OrderDetailsDialog } from '@/components/orders/OrderDetailsDialog';
import { OrderDecisionDialog, DecisionAction } from '@/components/orders/OrderDecisionDialog';
import { APPROVAL_STATUSES, APPROVAL_TONE, approvalStatusOf, refreshOrderWorkflow } from '@/lib/orderWorkflow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
    Search,
    Clock,
    Plus,
    RefreshCw,
    Loader2,
    ChevronLeft,
    ChevronRight,
    Eye,
    Edit,
    CreditCard,
    Filter,
    ChevronUp,
    ChevronDown,
    DollarSign,
    CheckCircle2,
    XCircle,
    RotateCcw,
    ShieldCheck,
    ShieldX,
    History,
    Users,
    Receipt,
    Info,
    BookOpen,
    ExternalLink,
    Link2,
    Wallet,
    AlertTriangle,
    UserCheck,
    FileDown,
    GraduationCap,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { getDataHandlerWithToken, patchDataHandler, patchTokenDataHandler, postDataHandlerWithToken, putDataHandlerWithToken } from '@/config/services';
import { SearchableDropdown } from '@/components/ui/searchable-dropdown';
import ApiConfig from '@/config/apiConfig';
import { format } from 'date-fns';
import axios from 'axios';
import { PaymentBalanceSheet } from '@/components/orders/PaymentBalanceSheet';
import { PaymentSourcesEditor } from '@/components/orders/PaymentSourcesEditor';
import { OrderFinancialsDialog, PaymentLinkTarget } from '@/components/orders/OrderFinancialsDialog';
import {
    CreditEntry,
    LoanEntry,
    LumpsumPaymentEntry,
    OrderFinancials,
    PAYMENT_MODE_BADGE,
    PaymentSourcesDraft,
    PaymentSummary,
    SubscriptionEntry,
    buildPaymentSourcesPayload,
    draftFromOrder,
    emptyPaymentSources,
    extractApiError,
    formatDateShort,
    formatINR,
    toDateInput,
    toMoney,
    todayInput,
    validateDraft,
} from '@/lib/orderPayments';
import {
    OrderStage,
    OrderStageSwitch,
    RegistrationFields,
    RegistrationInput,
    registrationErrors,
} from '@/components/orders/OrderStageSwitch';

interface PaymentType {
    _id: string;
    link_amount: number;
    link_amount_paid: number;
    link_status: string;
    link_purpose: string;
    link_created_at: string;
    transaction_id: number;
    transaction_status: string;
    order_amount: number;
    customer_details: {
        customer_name: string;
        customer_phone: string;
        customer_email: string;
    };
    link_notes: {
        orderId: string;
    };
    event_time?: string;
    createdAt: string;
}

interface OrderType {
    _id: string;
    mobile: string;
    email: string;
    studentName: string;
    fatherName: string;
    dob: string;
    education: string;
    address: string;
    city: string;
    state: string;
    courseVertical: {
        _id: string;
        name: string;
        revenue_percentage: string;
    };
    courseName: string;
    courseDuration: string;
    totalFee: number;
    discount: number;
    finalFee: number;
    /** Single source, 'Mixed' for several, or 'Credit' when covered by credits only. */
    paymentMode: string;
    /** Every source on the order (v2), e.g. ['Lumpsum', 'Loan', 'Credit']. */
    paymentModes?: string[];
    paymentSchemaVersion?: number;
    paymentSummary?: PaymentSummary;
    lumpsumPayments?: LumpsumPaymentEntry[];
    loans?: LoanEntry[];
    subscriptions?: SubscriptionEntry[];
    credits?: CreditEntry[];
    counsellorId: {
        _id: string;
        name: string;
        email: string;
    };
    counsellorName: string;
    orderDate: string;
    feeDepositDate: string;
    remarks: string;
    status: string;
    Approved: boolean;
    lumpsumDetails?: {
        registrationDate: string;
        registrationAmount: number;
        totalReceived: number;
        pendingAmount: number;
        paymentType: string;
    };
    loanDetails?: {
        loanPartner: {
            _id: string;
            name: string;
            type: string;
            submissionCharge: number;
        };
        loanId: {
            _id: string;
            learnerName: string;
            mobile: string;
            counselorName: string;
            loanAmount: number;
            disbursementAmount: number;
            firstEmiDate: string;
            secondEmiDate: string;
            thirdEmiDate: string;
            status: string;
        };
        loanAmount: number;
        disbursementAmount: number;
        firstEmiDate: string;
    };
    subscriptionDetails?: {
        cashfreeSubscriptionId?: string;
        subscriptionId?: string;
        gateway: string;
        installmentAmount: number;
        firstInstallmentDate: string;
        lastInstallmentDate: string;
        numberOfInstallments: number;
    };
    createdAt: string;
    updatedAt: string;
    approvedBy?: {
        _id: string;
        name: string;
        email: string;
    };
    approvedAt?: string;
    managerApproved?: boolean;
    /** Upskillab LMS link (set when the admin creates the LMS user). */
    lms?: OrderLmsInfo;
    managerApprovedBy?: { _id: string; name: string; email: string };
    managerApprovedAt?: string;
    invoiceNumber?: string;
    invoiceSentAt?: string;
    GSTEnabled?: boolean;
    GSTAmount?: number;
    /** GST rate in % (default 18). */
    GSTPercentage?: number;
    /** 'Registration' = only the registration amount taken; missing = Admission (older orders). */
    orderType?: OrderStage;
    registrationAmount?: number;
    registrationDate?: string;
    admissionDate?: string;
    leadId?: number;
    /** Approval workflow (MOM 2026-12-19). */
    approvalStatus?: string;
    approvalRemarks?: string;
    createdBy?: string;
    createdByName?: string;
    punchedFor?: 'self' | 'subordinate' | 'company';
}

interface LeadType {
    _id: string;
    leadId: number;
    name: string;
    phone: string;
    email: string;
}

interface CourseType {
    _id: string;
    courseName: string;
    courseDuration: number;
    totalFee: number;
    vertical?: {
        _id: string;
        name: string;
    };
}

interface PoolType {
    _id: string;
    name: string;
}

interface LoanPartnerType {
    _id: string;
    name: string;
    type: string;
    submissionCharge: number;
    isActive: boolean;
}

interface OrderForm {
    mobile: string;
    email: string;
    studentName: string;
    fatherName: string;
    dob: string;
    education: string;
    address: string;
    city: string;
    state: string;
    courseVertical: string;
    courseName: string;
    courseDuration: string;
    totalFee: number;
    discount: number;
    GSTEnabled?: boolean;
    GSTAmount?: number;
    /** GST rate in % (default 18). */
    GSTPercentage?: number;
    orderDate: string;
    feeDepositDate: string;
    remarks: string;
    /** Lumpsum payments, loans, subscriptions and credits (order payments v2). */
    payments: PaymentSourcesDraft;
    /** Registration (registration amount only) or Admission (full payment plan). */
    orderType: OrderStage;
    registration: RegistrationInput;
    /** Lead the order is created from (logged in the lead history). Required. */
    leadId?: number;
    /** Punching for: self, another counsellor, or the company (admin / orders:create_for_others). */
    punchedFor?: 'self' | 'subordinate' | 'company';
    punchCounsellorId?: string;
}

/** Payment modes an order can be filtered by (matches paymentMode or any of paymentModes). */
const PAYMENT_MODE_FILTERS = ['Lumpsum', 'Loan', 'Subscription', 'Credit', 'Mixed'];
const ORDER_STATUS_FILTERS = ['Pending Payment', 'Loan Processing', 'Partially Paid', 'Fully Paid', 'Cancelled'];

/** Sources of an order: paymentModes for v2 orders, the single paymentMode for legacy ones. */
const getOrderModes = (order: { paymentModes?: string[]; paymentMode?: string }): string[] =>
    order.paymentModes?.length ? order.paymentModes : order.paymentMode ? [order.paymentMode] : [];

const emptyOrderForm = (): OrderForm => ({
    mobile: '',
    email: '',
    studentName: '',
    fatherName: '',
    dob: '',
    education: '',
    address: '',
    city: '',
    state: '',
    courseVertical: '',
    courseName: '',
    courseDuration: '',
    totalFee: 0,
    discount: 0,
    GSTEnabled: false,
    GSTAmount: 0,
    GSTPercentage: 18,
    orderDate: new Date().toISOString().slice(0, 16),
    feeDepositDate: new Date().toISOString().slice(0, 16),
    remarks: '',
    payments: emptyPaymentSources(),
    orderType: 'Admission',
    registration: { registrationAmount: 0, registrationDate: todayInput(), registrationMode: 'UPI' },
    leadId: undefined,
    punchedFor: 'self',
    punchCounsellorId: '',
});

/** Result of GET /order/lookup/student. */
interface StudentLookup {
    found: boolean;
    accessible?: boolean;
    orderType?: OrderStage;
    orderId?: string;
    counsellorName?: string;
    studentName?: string;
    registrationAmount?: number;
    registrationDate?: string;
    order?: OrderType;
}

const isRegistrationOrder = (order?: { orderType?: string } | null) => order?.orderType === 'Registration';

interface Filters {
    search: string;
    paymentMode: string;
    status: string;
    dateFilter: string;
    fromDate: string;
    toDate: string;
    counsellorId: string;
    groupFilter: boolean;
    orderType: string;
    approvalStatus: string;
    page: number;
    limit: number;
}
import { useNavigate } from 'react-router-dom';
import { hasModulePermission } from '@/utils/modulePermissions';
import { hasPermission } from '@/utils/permissions';
import { cn } from '@/lib/utils';
import { Avatar } from '@/components/reports/ReportUI';
import { ApproveOrderDialog, LmsBadge, OrderLmsInfo, OrderLmsPanel } from '@/components/orders/OrderLmsControls';
import { RazorpaySubscriptionDialog } from '@/components/orders/RazorpaySubscriptionDialog';
import { AutopayLinkDialog, autopayLinksOf } from '@/components/orders/AutopayLinkDialog';
import { ApprovedOrderEditDialog } from '@/components/orders/ApprovedOrderEditDialog';
import { OrderLeadHistory, OrderLeadRef } from '@/components/orders/OrderLeadHistory';
export function OrderManagementPage() {
    // State declarations
    const [orders, setOrders] = useState<OrderType[]>([]);
    const [leads, setLeads] = useState<LeadType[]>([]);
    const [courses, setCourses] = useState<CourseType[]>([]);
    const [pools, setPools] = useState<PoolType[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingLeads, setLoadingLeads] = useState(false);
    const [loadingCourses, setLoadingCourses] = useState(false);
    const [loadingPools, setLoadingPools] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState<OrderType | null>(null);
    const [viewModalOpen, setViewModalOpen] = useState(false);
    // Order waiting in the final-approval dialog (asks about the Upskillab LMS user)
    const [approveTarget, setApproveTarget] = useState<OrderType | null>(null);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [approvingOrder, setApprovingOrder] = useState(false);
    const [showLeadSuggestions, setShowLeadSuggestions] = useState(false);
    const [filteredLeads, setFilteredLeads] = useState<LeadType[]>([]);
    const [showCourseSuggestions, setShowCourseSuggestions] = useState(false);
    const [filteredCourses, setFilteredCourses] = useState<CourseType[]>([]);
    const [counsellors, setCounsellors] = useState<any[]>([]);
    const [loadingCounsellors, setLoadingCounsellors] = useState(false);
    // Pagination
    // const [page, setPage] = useState(1);
    // const [limit, setLimit] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [totalOrders, setTotalOrders] = useState(0);
    const [paymentAmount, setPaymentAmount] = useState(0);
    // Payment modal states
    const [generatedLink, setGeneratedLink] = useState('');
    const [generatedLinkModalOpen, setGeneratedLinkModalOpen] = useState(false);
    const [paymentType, setPaymentType] = useState('UPI');
    const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
    const [subscriptionAuthModalOpen, setSubscriptionAuthModalOpen] = useState(false);
    const [subscriptionCreating, setSubscriptionCreating] = useState(false);
    const [subscriptionLoading, setSubscriptionLoading] = useState(false);
    const [subscriptionPlanId, setSubscriptionPlanId] = useState('');
    const [subscriptionSessionId, setSubscriptionSessionId] = useState('');
    const [subscriptionAuthUrl, setSubscriptionAuthUrl] = useState('');
    // Payment history modal
    const [paymentHistoryModalOpen, setPaymentHistoryModalOpen] = useState(false);
    const [paymentHistory, setPaymentHistory] = useState<PaymentType[]>([]);
    const [loadingPayments, setLoadingPayments] = useState(false);
    // Filters
    const [filters, setFilters] = useState<Filters>({
        search: '',
        paymentMode: 'all',
        status: 'all',
        dateFilter: 'all',
        fromDate: '',
        toDate: '',
        counsellorId: 'all',
        groupFilter: false,
        orderType: 'all',
        approvalStatus: 'all',
        page: 1,
        limit: 10
    });

    // Form state
    const [orderForm, setOrderForm] = useState<OrderForm>(emptyOrderForm);
    // Errors returned by the API for the payment structure (400 errors[])
    const [paymentServerErrors, setPaymentServerErrors] = useState<string[]>([]);
    const [loadingEditPayments, setLoadingEditPayments] = useState(false);
    // Payments & credits dialog
    const [financialsOrder, setFinancialsOrder] = useState<OrderType | null>(null);
    // Payment link target (lumpsum balance, a lumpsum entry, or a credit)
    const [paymentLinkTarget, setPaymentLinkTarget] = useState<PaymentLinkTarget | null>(null);
    const [paymentLinkFinancials, setPaymentLinkFinancials] = useState<OrderFinancials | null>(null);
    const [loadingPaymentLinkInfo, setLoadingPaymentLinkInfo] = useState(false);
    // Subscription plans of the selected order (an order can have several)
    const [subscriptionEntries, setSubscriptionEntries] = useState<SubscriptionEntry[]>([]);
    const [subscriptionEntryId, setSubscriptionEntryId] = useState('');
    // Razorpay autopay dialog (subscription plans of approved orders)
    const [razorpayOrder, setRazorpayOrder] = useState<OrderType | null>(null);
    // Share dialog for the Razorpay autopay link (approved orders)
    const [autopayLinkOrder, setAutopayLinkOrder] = useState<OrderType | null>(null);
    // Restricted edit of approved orders (admin / approve / update_approved)
    const [approvedEditOrder, setApprovedEditOrder] = useState<OrderType | null>(null);

    const [addingOrder, setAddingOrder] = useState(false);
    // Create form: a Registration of this student being completed as the admission
    const [convertingOrder, setConvertingOrder] = useState<OrderType | null>(null);
    const [studentNotice, setStudentNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
    const [lookingUpStudent, setLookingUpStudent] = useState(false);
    // MOM 2026-12-19: punch for team / company, mandatory order for a lead stage, decisions
    const [searchParams, setSearchParams] = useSearchParams();
    const [punchOptions, setPunchOptions] = useState<{ canPunchForOthers: boolean; companyName: string; members: { _id: string; name: string; employeeId?: string }[] }>({ canPunchForOthers: false, companyName: 'Company', members: [] });
    const [mandatoryTask, setMandatoryTask] = useState<any>(null);
    const [decision, setDecision] = useState<{ order: any; action: DecisionAction } | null>(null);
    const [detailsOrderId, setDetailsOrderId] = useState<string | null>(null);
    // Student name on an order -> that lead's full history
    const [historyOrder, setHistoryOrder] = useState<OrderLeadRef | null>(null);
    const [updatingOrder, setUpdatingOrder] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const [leadSearchTerm, setLeadSearchTerm] = useState('');
    const [courseSearchTerm, setCourseSearchTerm] = useState('');
    const [loanPartners, setLoanPartners] = useState<LoanPartnerType[]>([]);
    const [loadingLoanPartners, setLoadingLoanPartners] = useState(false);
    const permissions = JSON.parse(localStorage.getItem("permissions") || "[]");
    const navigate = useNavigate();

    // Calculate final fee with GST
    // GST is entered as a % (default 18) of the fee after discount; the amount is calculated.
    const roundMoney = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
    const feeBeforeGst = roundMoney((Number(orderForm.totalFee) || 0) - (Number(orderForm.discount) || 0));
    const gstPercentage = orderForm.GSTPercentage ?? 18;
    const gstAmount = orderForm.GSTEnabled ? roundMoney((feeBeforeGst * (Number(gstPercentage) || 0)) / 100) : 0;
    const calculateFinalFee = useCallback(
        () => roundMoney(feeBeforeGst + gstAmount),
        [feeBeforeGst, gstAmount],
    );

    // Build query params
   const buildQueryParams = useCallback(() => {
    const params: Record<string, any> = {};
    params.page = filters.page;  // Use filters.page instead of page
    params.limit = filters.limit; // Use filters.limit instead of limit

    if (filters.search) params.search = filters.search;
    if (filters.paymentMode && filters.paymentMode !== "all") params.paymentMode = filters.paymentMode;
    if (filters.status && filters.status !== "all") params.status = filters.status;
    if (filters.orderType && filters.orderType !== "all") params.orderType = filters.orderType;
    if (filters.approvalStatus && filters.approvalStatus !== "all") params.approvalStatus = filters.approvalStatus;
    if (filters.dateFilter === "custom") {
      if (filters.fromDate) params.fromDate = filters.fromDate;
      if (filters.toDate) params.toDate = filters.toDate;
    } else if (filters.dateFilter && filters.dateFilter !== "all") params.dateFilter = filters.dateFilter;
    // Counsellor picker is only visible in Group mode – don't send a hidden selection
    if (filters.groupFilter) {
      params.group = true;
      if (filters.counsellorId && filters.counsellorId !== "all") params.counsellorId = filters.counsellorId;
    }

    return params;
}, [filters]);

    // Fetch orders
const fetchOrders = async () => {
    try {
        setLoading(true);
        const queryParams = buildQueryParams();
        console.log('Fetching with params:', queryParams); // Debug log
        const response = await getDataHandlerWithToken("Order", queryParams, null);
        if (response.data) {
            setOrders(response.data);
            setTotalOrders(response.total);
            setTotalPages(response.totalPages);
        }
    } catch (error) {
        toast({
            title: "Error",
            description: "Failed to fetch orders",
            variant: "destructive",
        });
    } finally {
        setLoading(false);
    }
};

// Update the handleFilterChange function to properly update page
const handleFilterChange = (key: keyof Filters, value: any) => {
    setFilters(prev => ({
        ...prev,
        [key]: value,
        ...(key !== 'page' && key !== 'limit' ? { page: 1 } : {}) // Reset to page 1 when changing filters
    }));
};

    // Fetch leads for suggestion
    const fetchLeads = async () => {
        try {
            setLoadingLeads(true);
            const response = await getDataHandlerWithToken("getAllLeads", { page: 1, limit: 1000 }, null);
            if (response?.data) {
                setLeads(response.data);
            }
        } catch (error) {
            console.error("Failed to fetch leads", error);
        } finally {
            setLoadingLeads(false);
        }
    };

    // Fetch courses
    const fetchCourses = async () => {
        try {
            setLoadingCourses(true);
            const response = await axios.get("https://api.upskillab.com/course/display");
            if (response.data.data) {
                setCourses(response.data.data);
            }
        } catch (error) {
            console.error("Failed to fetch courses", error);
        } finally {
            setLoadingCourses(false);
        }
    };

    // Fetch pools
    const fetchPools = async () => {
        try {
            setLoadingPools(true);
            const response = await getDataHandlerWithToken("getAllPools", null, null);
            if (response) {
                setPools(response);
            }
        } catch (error) {
            console.error("Failed to fetch pools", error);
        } finally {
            setLoadingPools(false);
        }
    };

    const fetchCounsellors = async () => {
        try {
            setLoadingCounsellors(true);
            const response = await getDataHandlerWithToken("getAllUser", null, null);
            if (response) {
                setCounsellors(response);
            }
        } catch (error: any) {
            console.error("Failed to fetch counsellors", error);
        } finally {
            setLoadingCounsellors(false);
        }
    };

    // Fetch loan partners
    const fetchLoanPartners = async () => {
        try {
            setLoadingLoanPartners(true);
            const response = await getDataHandlerWithToken("getLoanPartners", null, null);
            if (response) {
                setLoanPartners(response);
            }
        } catch (error) {
            console.error("Failed to fetch loan partners", error);
        } finally {
            setLoadingLoanPartners(false);
        }
    };

    // Fetch payment history for an order
    const fetchPaymentHistory = async (orderId: string) => {
        try {
            setLoadingPayments(true);
            const response = await getDataHandlerWithToken(ApiConfig.getPaymentbyOrderId(orderId), null, null, true);
            if (response) {
                setPaymentHistory(response);
            }
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to fetch payment history",
                variant: "destructive",
            });
        } finally {
            setLoadingPayments(false);
        }
    };

    // Initialize data
    useEffect(() => {
        if (hasModulePermission(permissions, "orders")) {
            fetchOrders();
        }
        fetchLeads();
        fetchCourses();
        fetchPools();
        fetchLoanPartners();
        fetchCounsellors();
    }, []);

    // Refresh when filters or pagination changes
    useEffect(() => {
        fetchOrders();
    }, [filters]);

    // Team members / company a manager can punch an order for (MOM 2026-12-19)
    useEffect(() => {
        if (!hasPermission(permissions, 'orders', 'create')) return;
        getDataHandlerWithToken(ApiConfig.orderPunchOptions, {}, null, true)
            .then((res: any) => res && setPunchOptions(res))
            .catch(() => undefined);
    }, []);

    // Lead moved to Registration / Admission Done -> its order must be punched now
    // (opened from the mandatory pop-up with ?pendingTask=...).
    useEffect(() => {
        const taskId = searchParams.get('pendingTask');
        if (!taskId) return;
        let alive = true;
        (async () => {
            try {
                const res: any = await getDataHandlerWithToken(ApiConfig.myPendingOrderTasks, {}, null, true);
                const task = (res?.tasks || []).find((t: any) => t._id === taskId);
                if (!alive) return;
                if (!task) {
                    // already punched (or closed by a senior)
                    setMandatoryTask(null);
                    setSearchParams({}, { replace: true });
                    refreshOrderWorkflow();
                    return;
                }
                resetForm();
                setMandatoryTask(task);
                setOrderForm({
                    ...emptyOrderForm(),
                    studentName: task.leadName || '',
                    mobile: task.leadPhone || '',
                    email: task.leadEmail || '',
                    leadId: task.leadId,
                    orderType: task.stage === 'Registration' ? 'Registration' : 'Admission',
                });
                setCreateModalOpen(true);
            } catch {
                /* the gate will show the task again */
            }
        })();
        return () => {
            alive = false;
        };
    }, [searchParams]);

    // Once the mandatory form is open, pick up an existing registration of the lead.
    useEffect(() => {
        if (createModalOpen && mandatoryTask) {
            lookupStudent({ leadId: mandatoryTask.leadId, email: mandatoryTask.leadEmail, mobile: mandatoryTask.leadPhone });
        }
    }, [createModalOpen, mandatoryTask?._id]);

    /** The create form cannot be closed while it is a mandatory order (MOM 2026-12-19). */
    const handleCreateModalChange = (open: boolean) => {
        if (!open && mandatoryTask) {
            toast({
                title: 'Order required',
                description: `${mandatoryTask.leadName} is marked ${mandatoryTask.stage} Done. Please complete this order to continue.`,
                variant: 'destructive',
            });
            return;
        }
        setCreateModalOpen(open);
    };

    /** EMI date may not be before the order date or the loan date. */
    const loanDateErrors = (form: OrderForm) => {
        if (form.orderType === 'Registration') return [] as string[];
        const orderDay = String(form.orderDate || '').slice(0, 10);
        const day = (v: any) => (v ? String(v).slice(0, 10) : '');
        return (form.payments.loans || []).flatMap((l: any, i: number) => {
            // a saved loan is checked only when one of its dates was changed (same as the server)
            if (l.orig && ['loanDate', 'firstEmiDate', 'disbursementDate'].every((k) => day(l[k]) === day(l.orig?.[k]))) return [];
            const label = form.payments.loans.length > 1 ? `Loan #${i + 1}` : 'Loan';
            const emi = day(l.firstEmiDate);
            const loanDay = day(l.loanDate);
            const disb = day(l.disbursementDate);
            const out: string[] = [];
            if (emi && orderDay && emi < orderDay) out.push(`${label}: first EMI date cannot be before the order date`);
            else if (emi && loanDay && emi < loanDay) out.push(`${label}: first EMI date cannot be before the loan date`);
            if (disb && loanDay && disb < loanDay) out.push(`${label}: disbursement date cannot be before the loan date`);
            else if (disb && emi && disb >= emi) out.push(`${label}: disbursement date must be before the first EMI date`);
            return out;
        });
    };

    // Handle lead selection from search input
    const handleLeadSelectFromSearch = (selectedLead: LeadType) => {
        setOrderForm({
            ...orderForm,
            mobile: selectedLead.phone,
            email: selectedLead.email,
            studentName: selectedLead.name,
            leadId: selectedLead.leadId,
        });
        lookupStudent({ leadId: selectedLead.leadId, email: selectedLead.email, mobile: selectedLead.phone });
    };

    /** Form values of an existing order (edit, or registration -> admission). */
    const formFromOrder = (order: OrderType, payments: PaymentSourcesDraft, stage: OrderStage): OrderForm => {
        const regEntry = payments.lumpsumPayments[0];
        return {
            mobile: order.mobile,
            email: order.email,
            studentName: order.studentName,
            fatherName: order.fatherName || '',
            dob: order.dob ? new Date(order.dob).toISOString().slice(0, 10) : '',
            education: order.education || '',
            address: order.address || '',
            city: order.city || '',
            state: order.state || '',
            courseVertical: (order.courseVertical as any)?._id || (order.courseVertical as any) || '',
            courseName: order.courseName,
            courseDuration: order.courseDuration,
            totalFee: order.totalFee,
            discount: order.discount,
            GSTEnabled: order.GSTEnabled || false,
            GSTAmount: order.GSTAmount || 0,
            // old orders saved only the amount: derive their rate from it
            GSTPercentage:
                order.GSTPercentage ??
                (order.GSTEnabled && order.GSTAmount && (order.totalFee || 0) - (order.discount || 0) > 0
                    ? Math.round((order.GSTAmount / ((order.totalFee || 0) - (order.discount || 0))) * 10000) / 100
                    : 18),
            orderDate: new Date(order.orderDate).toISOString().slice(0, 16),
            feeDepositDate: new Date(order.feeDepositDate || order.orderDate).toISOString().slice(0, 16),
            remarks: order.remarks || '',
            payments,
            orderType: stage,
            registration: {
                registrationAmount: toMoney(order.registrationAmount ?? regEntry?.registrationAmount),
                registrationDate: toDateInput(order.registrationDate || regEntry?.paymentDate || order.orderDate) || todayInput(),
                registrationMode: regEntry?.paymentMode || 'UPI',
            },
            leadId: order.leadId,
        };
    };

    /** Registration of this student -> fill the create form and switch it to Admission. */
    const openRegistrationAsAdmission = async (order: OrderType) => {
        try {
            setLookingUpStudent(true);
            const financials: OrderFinancials = await getDataHandlerWithToken(ApiConfig.getOrderFinancials(order._id), null, null, true);
            setOrderForm(formFromOrder(order, draftFromOrder(financials), 'Admission'));
            setConvertingOrder(order);
            setStudentNotice({
                tone: 'info',
                text: `Registration of ${formatINR(order.registrationAmount || 0)} paid on ${formatDateShort(order.registrationDate || order.orderDate)} found. The details are filled in and the order is switched to Admission.`,
            });
            setPaymentServerErrors([]);
        } catch (error) {
            toast({ title: "Error", description: extractApiError(error, "Could not load the registration").message, variant: "destructive" });
        } finally {
            setLookingUpStudent(false);
        }
    };

    /** Looks for an existing order of the student (lead / email / mobile). */
    const lookupStudent = async (q: { leadId?: number; email?: string; mobile?: string }) => {
        if (!createModalOpen) return;
        const params: Record<string, any> = {};
        if (q.leadId) params.leadId = q.leadId;
        if (q.email?.trim()) params.email = q.email.trim();
        if ((q.mobile || '').replace(/\D/g, '').length >= 10) params.mobile = q.mobile;
        if (!Object.keys(params).length) return;
        try {
            setLookingUpStudent(true);
            const res: StudentLookup = await getDataHandlerWithToken(ApiConfig.orderLookupStudent, params, null, true);
            if (!res?.found) {
                if (convertingOrder) {
                    // a different student now: back to a new order
                    setConvertingOrder(null);
                    setOrderForm(prev => ({ ...prev, payments: emptyPaymentSources(), orderType: 'Admission' }));
                }
                setStudentNotice(null);
                return;
            }
            if (res.orderType === 'Registration' && res.accessible && res.order) {
                if (convertingOrder?._id !== res.order._id) await openRegistrationAsAdmission(res.order);
                return;
            }
            if (res.orderType === 'Registration') {
                setStudentNotice({
                    tone: 'warn',
                    text: `${res.studentName || 'This student'} already has a registration under ${res.counsellorName || 'another counsellor'}. Ask them or their senior to complete the admission.`,
                });
            } else {
                setStudentNotice({
                    tone: 'warn',
                    text: `${res.studentName || 'This student'} already has an admission order${res.counsellorName ? ` (by ${res.counsellorName})` : ''}. A second order with the same email cannot be created.`,
                });
            }
        } catch {
            // lookup is a convenience only
        } finally {
            setLookingUpStudent(false);
        }
    };

    // Handle course selection from search input
    const handleCourseSelectFromSearch = (selectedCourse: CourseType) => {
        setOrderForm({
            ...orderForm,
            courseName: selectedCourse.courseName,
            courseDuration: selectedCourse.courseDuration.toString(),
            totalFee: selectedCourse.totalFee,
        });
    };

    // ===== Order payments v2 =====

    // Client-side checks of the payment structure (the API re-validates and returns errors[]).
    // The order remark is mandatory; the credit remark is checked in validateDraft.
    const getPaymentErrors = () => [
        ...(orderForm.remarks?.trim() ? [] : ['Order remark is required']),
        ...loanDateErrors(orderForm),
        ...(orderForm.orderType === 'Registration'
            ? registrationErrors(orderForm.registration, calculateFinalFee())
            : validateDraft(orderForm.payments, calculateFinalFee())),
    ];

    /**
     * Registration payment as the API arrays: one lumpsum entry whose registration
     * amount is what was paid. An existing entry is sent with only what changed.
     */
    const buildRegistrationPayload = (form: OrderForm) => {
        const reg = form.registration;
        const existing = form.payments.lumpsumPayments[0];
        const draft: PaymentSourcesDraft = {
            ...emptyPaymentSources(),
            lumpsumPayments: [
                {
                    ...(existing || { key: 'registration', remarks: 'Registration amount' }),
                    registrationAmount: toMoney(reg.registrationAmount),
                    amountReceived: toMoney(reg.registrationAmount),
                    paymentDate: reg.registrationDate,
                    paymentMode: reg.registrationMode || 'UPI',
                    remarks: existing?.remarks || 'Registration amount',
                } as any,
            ],
        };
        return {
            orderType: 'Registration',
            registrationAmount: toMoney(reg.registrationAmount),
            registrationDate: new Date(`${reg.registrationDate}T12:00:00`).toISOString(),
            ...buildPaymentSourcesPayload(draft),
        };
    };

    const showApiError = (error: any, fallback: string) => {
        const { message, errors } = extractApiError(error, fallback);
        if (errors.length) setPaymentServerErrors(errors);
        toast({
            title: "Error",
            description: errors.length ? `${message}: ${errors[0]}${errors.length > 1 ? ` (+${errors.length - 1} more)` : ''}` : message,
            variant: "destructive",
        });
    };

    /** Address, city, state and Pool (course vertical) are compulsory; GST % must be 0-100. */
    const requiredFieldError = () => {
        if (!String(orderForm.address || '').trim()) return 'Address is required';
        if (!String(orderForm.city || '').trim()) return 'City is required';
        if (!String(orderForm.state || '').trim()) return 'State is required';
        if (!orderForm.courseVertical) return 'Select the Pool (Course Vertical)';
        if (orderForm.GSTEnabled && !(Number(gstPercentage) >= 0 && Number(gstPercentage) <= 100)) return 'GST percentage must be between 0 and 100';
        return '';
    };

    // Create order
    const handleCreateOrder = async () => {
        try {
            setAddingOrder(true);
            setPaymentServerErrors([]);

            // Validate required fields
            if (!orderForm.studentName || !orderForm.mobile || !orderForm.email || !orderForm.courseName) {
                toast({
                    title: "Error",
                    description: "Please fill all required fields",
                    variant: "destructive",
                });
                return;
            }
            const requiredError = requiredFieldError();
            if (requiredError) {
                toast({ title: "Required", description: requiredError, variant: "destructive" });
                return;
            }
            // Orders are always punched against an existing lead (MOM 2026-12-19).
            if (!orderForm.leadId) {
                toast({
                    title: "Lead required",
                    description: "Search and select the student's lead from the list. Create the lead first if it does not exist.",
                    variant: "destructive",
                });
                return;
            }
            if (orderForm.punchedFor === 'subordinate' && !orderForm.punchCounsellorId) {
                toast({ title: "Counsellor required", description: "Select the counsellor this order is for.", variant: "destructive" });
                return;
            }
            const paymentErrors = getPaymentErrors();
            if (paymentErrors.length) {
                toast({ title: "Payment structure", description: paymentErrors[0], variant: "destructive" });
                return;
            }

            const finalFee = calculateFinalFee();
            const isRegistration = orderForm.orderType === 'Registration';
            const dataToSend: any = {
                mobile: orderForm.mobile,
                email: orderForm.email,
                studentName: orderForm.studentName,
                fatherName: orderForm.fatherName,
                dob: orderForm.dob ? new Date(orderForm.dob).toISOString() : new Date().toISOString(),
                education: orderForm.education,
                address: orderForm.address,
                city: orderForm.city,
                state: orderForm.state,
                courseVertical: orderForm.courseVertical,
                courseName: orderForm.courseName,
                courseDuration: orderForm.courseDuration,
                totalFee: orderForm.totalFee,
                finalFee: finalFee,
                discount: orderForm.discount,
                orderDate: new Date(orderForm.orderDate).toISOString(),
                feeDepositDate: new Date(orderForm.feeDepositDate).toISOString(),
                remarks: orderForm.remarks,
                GSTEnabled: orderForm.GSTEnabled,
                GSTPercentage: orderForm.GSTEnabled ? Number(gstPercentage) || 0 : 0,
                GSTAmount: gstAmount,
                ...(orderForm.leadId ? { leadId: Number(orderForm.leadId) } : {}),
                ...(orderForm.punchedFor && orderForm.punchedFor !== 'self' && !convertingOrder
                    ? { punchedFor: orderForm.punchedFor, ...(orderForm.punchedFor === 'subordinate' ? { counsellorId: orderForm.punchCounsellorId } : {}) }
                    : {}),
                // paymentMode is derived by the API from the sources
                ...(isRegistration
                    ? buildRegistrationPayload(orderForm)
                    : { orderType: 'Admission', ...buildPaymentSourcesPayload(orderForm.payments) }),
            };

            if (convertingOrder) {
                // Same record: the registration becomes the admission (history kept).
                await postDataHandlerWithToken(ApiConfig.convertOrderToAdmission(convertingOrder._id), { ...dataToSend, orderType: 'Admission' }, true);
                toast({ title: "Admission created", description: "The registration was completed as the admission order." });
            } else {
                await postDataHandlerWithToken("Order", dataToSend);
                toast({
                    title: "Success",
                    description: isRegistration ? "Registration created. Complete the admission later from the same student." : "Order created successfully",
                });
            }

            resetForm();
            setCreateModalOpen(false);
            if (mandatoryTask) {
                setMandatoryTask(null);
                setSearchParams({}, { replace: true });
            }
            // goes to Pending Manager Approval; the pop-ups refresh at once
            refreshOrderWorkflow();
            fetchOrders();
        } catch (error: any) {
            console.log(error);
            showApiError(error, "Failed to create order");
        } finally {
            setAddingOrder(false);
        }
    };

    // Update order (only unapproved orders; approved orders change payments via "Payments & Credits")
    const handleUpdateOrder = async () => {
        if (!selectedOrder) return;

        try {
            setUpdatingOrder(true);
            setPaymentServerErrors([]);

            const requiredError = requiredFieldError();
            if (requiredError) {
                toast({ title: "Required", description: requiredError, variant: "destructive" });
                return;
            }

            const paymentErrors = getPaymentErrors();
            if (paymentErrors.length) {
                toast({ title: "Payment structure", description: paymentErrors[0], variant: "destructive" });
                return;
            }

            const finalFee = calculateFinalFee();
            const dataToSend: any = {
                mobile: orderForm.mobile,
                email: orderForm.email,
                studentName: orderForm.studentName,
                fatherName: orderForm.fatherName,
                dob: orderForm.dob ? new Date(orderForm.dob).toISOString() : new Date().toISOString(),
                education: orderForm.education,
                address: orderForm.address,
                city: orderForm.city,
                state: orderForm.state,
                courseVertical: orderForm.courseVertical,
                courseName: orderForm.courseName,
                courseDuration: orderForm.courseDuration,
                totalFee: orderForm.totalFee,
                discount: orderForm.discount,
                finalFee: finalFee,
                orderDate: new Date(orderForm.orderDate).toISOString(),
                feeDepositDate: new Date(orderForm.feeDepositDate).toISOString(),
                remarks: orderForm.remarks,
                GSTEnabled: orderForm.GSTEnabled,
                GSTPercentage: orderForm.GSTEnabled ? Number(gstPercentage) || 0 : 0,
                GSTAmount: gstAmount,
                // Registration stays a registration, or (switched to Admission) is converted.
                // Items with _id update, items without _id are added, missing items are removed.
                ...(isRegistrationOrder(selectedOrder) && orderForm.orderType === 'Registration'
                    ? buildRegistrationPayload(orderForm)
                    : {
                        ...(isRegistrationOrder(selectedOrder) ? { orderType: 'Admission' } : {}),
                        ...buildPaymentSourcesPayload(orderForm.payments),
                    }),
            };
            const endpoint = ApiConfig.updateOrder(selectedOrder._id);
            await patchTokenDataHandler(endpoint, dataToSend, true);

            const wasReturned = ['Sent Back', 'Rejected'].includes(approvalStatusOf(selectedOrder));
            toast({
                title: "Success",
                description: wasReturned ? "Order corrected and resubmitted for manager approval" : "Order updated successfully",
            });

            setEditModalOpen(false);
            refreshOrderWorkflow();
            fetchOrders();
        } catch (error: any) {
            showApiError(error, "Failed to update order");
        } finally {
            setUpdatingOrder(false);
        }
    };

    const currentUser = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || 'null');
        } catch {
            return null;
        }
    })();
    const currentUserId = String(currentUser?.id || currentUser?._id || '');
    // Admin gives the final approval; a senior of the creator with order approve access gives the manager approval.
    const isAdminApprover = currentUser?.role?.name === 'Admin' || !!currentUser?.role?.isSuperAdmin;
    const canManagerApprove = !isAdminApprover &&
        (hasPermission(permissions, 'orders', 'approve') || hasPermission(permissions, 'orders', 'manager_approve'));

    // Manager (first-level) approval; the order still needs the admin approval
    const handleManagerApprove = async (orderId: string) => {
        try {
            setApprovingOrder(true);
            await patchTokenDataHandler(ApiConfig.managerApproveOrder(orderId), null, true);
            toast({ title: "Manager approved", description: "The order now waits for admin approval." });
            fetchOrders();
        } catch (error: any) {
            const { message, errors } = extractApiError(error, "Failed to approve the order");
            toast({
                title: "Cannot approve",
                description: errors.length ? `${message}: ${errors.join('; ')}` : message,
                variant: "destructive",
            });
        } finally {
            setApprovingOrder(false);
        }
    };

    // Reload the order list and the LMS details of the order open in the view modal
    const refreshSelectedLms = async (orderId: string) => {
        fetchOrders();
        try {
            const res: any = await getDataHandlerWithToken(ApiConfig.getOrderById(orderId), null, null, true);
            const fresh = res?.data && !res?._id ? res.data : res;
            setSelectedOrder((prev) => (prev && prev._id === orderId ? { ...prev, lms: fresh?.lms } : prev));
        } catch {
            /* the list refresh is enough */
        }
    };

    // Open the invoice PDF (auth header needed, so fetch as a blob)
    const handleDownloadInvoice = async (orderId: string) => {
        try {
            const res = await axios.get(ApiConfig.orderInvoice(orderId), {
                responseType: 'blob',
                headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` },
            });
            const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
            window.open(url, '_blank', 'noopener');
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch {
            toast({ title: "Error", description: "Could not load the invoice", variant: "destructive" });
        }
    };

    // Final (admin) approval – refused by the API when sources + credits do not equal the final fee.
    // On success the invoice PDF is emailed to the student and the counsellor.
    const handleApproveOrder = async (orderId: string, currentApprovalStatus: boolean) => {
        if (!currentApprovalStatus) {
            // Final approval goes through the dialog that also asks about the Upskillab LMS user.
            const target = orders.find((o) => o._id === orderId) || (selectedOrder?._id === orderId ? selectedOrder : null);
            if (target) {
                setApproveTarget(target);
                return;
            }
            if (!window.confirm('Give final approval to this order?\n\nThe invoice will be emailed to the student and the counsellor.')) return;
        }
        try {
            setApprovingOrder(true);
            const endpoint = ApiConfig.toggleOrder(orderId);
            await patchTokenDataHandler(endpoint, null, true);

            toast({
                title: "Success",
                description: !currentApprovalStatus ? 'Order approved. The invoice is being emailed to the student and the counsellor.' : 'Order unapproved',
            });

            fetchOrders();
        } catch (error: any) {
            const { message, errors } = extractApiError(error, "Failed to update order approval status");
            toast({
                title: "Cannot approve",
                description: errors.length ? `${message}: ${errors.join('; ')}` : message,
                variant: "destructive",
            });
        } finally {
            setApprovingOrder(false);
        }
    };

    // Outstanding (not yet received) amount of the active lumpsum payments
    const getLumpsumOutstanding = (financials: OrderFinancials | null, entryId?: string) => {
        if (!financials) return 0;
        return toMoney(
            (financials.lumpsumPayments || [])
                .filter(e => !['Failed', 'Refunded'].includes(e.status))
                .filter(e => !entryId || e._id === entryId)
                .reduce((sum, e) => sum + Math.max(0, toMoney(e.amount) - toMoney(e.amountReceived)), 0)
        );
    };

    // Create payment link (lumpsum balance, one lumpsum entry, or one credit)
    const handleCreatePaymentLink = async () => {
        if (!selectedOrder || !paymentLinkTarget) return;

        try {
            setPaymentLoading(true);

            const data: any = {
                name: selectedOrder.studentName,
                email: selectedOrder.email,
                phone: selectedOrder.mobile,
                amount: paymentAmount,
                orderId: selectedOrder._id,
                paymentType,
            };
            if (paymentLinkTarget.type === 'credit') {
                data.creditId = paymentLinkTarget.creditId;
            } else if (paymentLinkTarget.lumpsumEntryId) {
                data.lumpsumEntryId = paymentLinkTarget.lumpsumEntryId;
            }

            const response = await postDataHandlerWithToken(ApiConfig.createPaymentLink, data, true);

            if (response?.paymentLink || response?.authLink) {
                const paymentLink = response.paymentLink || response.authLink;
                setGeneratedLink(paymentLink);
                setPaymentModalOpen(false);
                setGeneratedLinkModalOpen(true);
                toast({
                    title: "Success",
                    description: "Payment link generated successfully",
                });
                setPaymentType('UPI');
            }
        } catch (error: any) {
            toast({
                title: "Error",
                description: extractApiError(error, "Failed to create payment link").message,
                variant: "destructive",
            });
        } finally {
            setPaymentLoading(false);
        }
    };

    // Max amount for the selected payment link target
    const getMaxAmount = () => {
        if (!selectedOrder || !paymentLinkTarget) return 0;
        if (paymentLinkTarget.type === 'credit') return paymentLinkTarget.amount;
        if (paymentLinkFinancials) return getLumpsumOutstanding(paymentLinkFinancials, paymentLinkTarget.lumpsumEntryId);
        return paymentLinkTarget.amount;
    };

    // Reset form
    const resetForm = () => {
        setOrderForm(emptyOrderForm());
        setPaymentServerErrors([]);
        setConvertingOrder(null);
        setStudentNotice(null);
    };

    // Edit order - populate form (payment entries come from /financials so legacy orders work too)
    const handleEditOrder = async (order: OrderType) => {
        setSelectedOrder(order);
        setPaymentServerErrors([]);
        const stage: OrderStage = isRegistrationOrder(order) ? 'Registration' : 'Admission';
        setOrderForm(formFromOrder(order, draftFromOrder(order), stage));
        setEditModalOpen(true);

        try {
            setLoadingEditPayments(true);
            const financials: OrderFinancials = await getDataHandlerWithToken(ApiConfig.getOrderFinancials(order._id), null, null, true);
            const payments = draftFromOrder(financials);
            setOrderForm(prev => ({ ...prev, payments, registration: formFromOrder(order, payments, stage).registration }));
        } catch (error) {
            toast({
                title: "Error",
                description: extractApiError(error, "Failed to load the payment sources of this order").message,
                variant: "destructive",
            });
        } finally {
            setLoadingEditPayments(false);
        }
    };

    // View order details
    const handleViewOrder = (order: OrderType) => {
        setSelectedOrder(order);
        setViewModalOpen(true);
    };

    // Open the payment link modal; target defaults to the outstanding lumpsum balance
    const handlePaymentModal = async (order: OrderType, target?: PaymentLinkTarget) => {
        setSelectedOrder(order);
        setPaymentType('UPI');
        setPaymentLinkFinancials(null);
        setPaymentLinkTarget(target || null);
        setPaymentAmount(target?.amount || 0);
        setPaymentModalOpen(true);

        try {
            setLoadingPaymentLinkInfo(true);
            const financials: OrderFinancials = await getDataHandlerWithToken(ApiConfig.getOrderFinancials(order._id), null, null, true);
            setPaymentLinkFinancials(financials);
            if (!target) {
                const outstanding = getLumpsumOutstanding(financials);
                const firstUnpaidCredit = (financials.credits || []).find(c => c.status !== 'Paid');
                const initial: PaymentLinkTarget | null = outstanding > 0
                    ? { type: 'lumpsum', amount: outstanding }
                    : firstUnpaidCredit
                        ? { type: 'credit', creditId: firstUnpaidCredit._id, amount: toMoney(firstUnpaidCredit.amount) }
                        : null;
                setPaymentLinkTarget(initial);
                setPaymentAmount(initial?.amount || 0);
            }
        } catch (error) {
            toast({
                title: "Error",
                description: extractApiError(error, "Failed to load the order balance").message,
                variant: "destructive",
            });
        } finally {
            setLoadingPaymentLinkInfo(false);
        }
    };

    // Payment link target picker value: 'lumpsum', 'lumpsum:<entryId>' or 'credit:<creditId>'
    const paymentLinkTargetValue = !paymentLinkTarget
        ? ''
        : paymentLinkTarget.type === 'credit'
            ? `credit:${paymentLinkTarget.creditId}`
            : paymentLinkTarget.lumpsumEntryId ? `lumpsum:${paymentLinkTarget.lumpsumEntryId}` : 'lumpsum';

    const handlePaymentLinkTargetChange = (value: string) => {
        if (!paymentLinkFinancials) return;
        const [kind, id] = value.split(':');
        let next: PaymentLinkTarget | null = null;
        if (kind === 'credit') {
            const credit = paymentLinkFinancials.credits.find(c => c._id === id);
            if (credit) next = { type: 'credit', creditId: credit._id, amount: toMoney(credit.amount) };
        } else {
            next = { type: 'lumpsum', lumpsumEntryId: id, amount: getLumpsumOutstanding(paymentLinkFinancials, id) };
        }
        setPaymentLinkTarget(next);
        setPaymentAmount(next?.amount || 0);
    };

    const resetSubscriptionState = () => {
        setSubscriptionPlanId('');
        setSubscriptionSessionId('');
        setSubscriptionAuthUrl('');
    };

    // Open subscription create modal
    const openSubscriptionCreateModal = (order: OrderType) => {
        setSelectedOrder(order);
        resetSubscriptionState();
        setSubscriptionModalOpen(true);
    };

    const openSubscriptionAuthModal = (order: OrderType, sessionId: string) => {
        setSelectedOrder(order);
        resetSubscriptionState();
        setSubscriptionSessionId(sessionId);
        setSubscriptionAuthModalOpen(true);
    };

    // Subscription action: plans are charged by Razorpay autopay (created on admin approval).
    // Orders linked to Cashfree before Razorpay keep the old Cashfree auth link dialog.
    const handleSubscriptionAction = async (order: OrderType) => {
        try {
            setSubscriptionLoading(true);
            const financials: OrderFinancials = await getDataHandlerWithToken(ApiConfig.getOrderFinancials(order._id), null, null, true);
            const entries = financials?.subscriptions || [];
            setSubscriptionEntries(entries);

            if (entries.length === 1 && entries[0].cashfreeSubscriptionId && entries[0].gateway !== 'Razorpay') {
                setSubscriptionEntryId(entries[0]._id);
                openSubscriptionAuthModal(order, entries[0].cashfreeSubscriptionId);
                return;
            }

            if (entries.length === 0 && order.subscriptionDetails?.cashfreeSubscriptionId) {
                // Legacy order without plan entries: fall back to the subscription record.
                const response = await getDataHandlerWithToken(ApiConfig.getSubscriptionByOrderId(order._id), null, null, true);
                const subscription = response?.data || response;
                const sessionId = subscription?.cashfreeSubscriptionId;
                if (!sessionId) {
                    throw new Error('Cashfree subscription ID was not found for this order.');
                }
                openSubscriptionAuthModal(order, sessionId);
                return;
            }

            setRazorpayOrder(order);
        } catch (error: any) {
            toast({
                title: 'Error',
                description: extractApiError(error, 'Failed to load subscription details').message,
                variant: 'destructive',
            });
        } finally {
            setSubscriptionLoading(false);
        }
    };

    // Selected plan in the subscription modal that already has a Cashfree session
    const selectedLinkedSubscription = subscriptionEntries.find(
        e => e._id === subscriptionEntryId && !!e.cashfreeSubscriptionId
    );

    // Open the payments & credits dialog
    const handleOpenFinancials = (order: OrderType) => {
        setSelectedOrder(order);
        setFinancialsOrder(order);
    };

    const getCashfreeMode = () => {
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            return 'sandbox';
        }
        return 'production';
    };

    const buildSubscriptionAuthUrl = (sessionId: string) => {
        const params = new URLSearchParams({
            session: sessionId,
            mode: getCashfreeMode(),
        });

        return `${window.location.origin}/cashfree/subscription-auth?${params.toString()}`;
    };

    const handleCreateSubscription = async () => {
        if (!selectedOrder) return;

        try {
            setSubscriptionCreating(true);

            const payload: Record<string, string> = {
                orderId: selectedOrder._id,
            };

            // Which of the order's subscription plans to link (required when there are several)
            if (subscriptionEntryId) {
                payload.subscriptionEntryId = subscriptionEntryId;
            }

            if (subscriptionPlanId.trim()) {
                payload.planId = subscriptionPlanId.trim();
            }

            const response = await postDataHandlerWithToken(ApiConfig.createSubscription, payload, true);
            const sessionId =
                response?.cashfreeSubscriptionId ||
                response?.subscription_session_id ||
                response?.subscriptionSessionId ||
                response?.data?.cashfreeSubscriptionId ||
                response?.data?.subscription_session_id;

            if (!sessionId) {
                throw new Error('Cashfree subscription session ID was not returned.');
            }

            setSubscriptionSessionId(sessionId);
            setSubscriptionAuthUrl('');
            setSubscriptionModalOpen(false);
            setSubscriptionAuthModalOpen(true);

            toast({
                title: 'Success',
                description: 'Subscription created successfully. Generate the auth link to continue.',
            });
        } catch (error: any) {
            toast({
                title: 'Error',
                description: extractApiError(error, 'Failed to create subscription').message,
                variant: 'destructive',
            });
        } finally {
            setSubscriptionCreating(false);
        }
    };

    const handleGenerateSubscriptionAuthLink = async () => {
        if (!subscriptionSessionId) return;

        try {
            setSubscriptionAuthUrl(buildSubscriptionAuthUrl(subscriptionSessionId));
            toast({
                title: 'Success',
                description: 'Subscription auth link generated.',
            });
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error?.message || 'Failed to generate auth link',
                variant: 'destructive',
            });
        }
    };

    // Open payment history modal
    const handlePaymentHistory = async (order: OrderType) => {
        setSelectedOrder(order);
        await fetchPaymentHistory(order._id);
        setPaymentHistoryModalOpen(true);
    };

    // Format date
    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    // Format datetime
    const formatDateTime = (dateString: string) => {
        return new Date(dateString).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    // Format currency
    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
        }).format(amount);
    };

    // Get status badge
    const getStatusBadge = (status: string, approved: boolean) => {
        if (!approved) {
            return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">Pending Approval</Badge>;
        }

        switch (status) {
            case 'Fully Paid':
                return <Badge className="bg-green-100 text-green-700 border-green-200">Fully Paid</Badge>;
            case 'Partially Paid':
                return <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-200">Partially Paid</Badge>;
            case 'Pending':
            case 'Pending Payment':
                return <Badge variant="outline" className="bg-orange-100 text-orange-700 border-orange-200">{status}</Badge>;
            case 'Loan Processing':
                return <Badge variant="outline" className="bg-violet-100 text-violet-700 border-violet-200">Loan Processing</Badge>;
            case 'Cancelled':
                return <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-200">Cancelled</Badge>;
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    // Reset filters
    const resetFilters = () => {
        setFilters({
            search: '',
            paymentMode: 'all',
            status: 'all',
            dateFilter: 'all',
            fromDate: '',
            toDate: '',
            counsellorId: 'all',
            groupFilter: false,
            orderType: 'all',
            approvalStatus: 'all',
            page: 1,
            limit: 10
        });
    };

    return (
        <div className="space-y-4 md:space-y-6 p-2 md:p-0">
           {/* Header */}
<div className="flex justify-between items-center">
    <div>
        <h1 className="text-3xl font-bold text-slate-800 tracking-tight">
            Order Management
        </h1>
        <p className="text-slate-500 mt-1">
            Manage and track all orders
        </p>
    </div>
    <div className="flex items-center gap-2">
        {/* Additional action buttons – styled as outline */}
        {hasPermission(permissions, 'orders', 'read_payment_history') && (
            <Button
                variant="outline"
                onClick={() => navigate('/bd/payments')}
                className="border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl"
            >
                <History className="w-4 h-4 mr-2" />
                Payment History
            </Button>
        )}
        {hasPermission(permissions, 'orders', 'read_pending_credits') && (
            <Button
                variant="outline"
                onClick={() => navigate(`${window.location.pathname.startsWith('/admin') ? '/admin' : '/bd'}/pending-credits`)}
                className="border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl"
            >
                <Clock className="w-4 h-4 mr-2" />
                Pending Credits
            </Button>
        )}
        {hasPermission(permissions, 'orders', 'read_loans') && (
            <Button
                variant="outline"
                onClick={() => navigate('/bd/loan-management')}
                className="border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl"
            >
                <Users className="w-4 h-4 mr-2" />
                Loan Management
            </Button>
        )}
        {/* Primary action button */}
        {hasPermission(permissions, 'orders', 'create') && (
            <Button
                onClick={() => {
                    resetForm();
                    setCreateModalOpen(true);
                }}
                className="bg-orange-600 hover:bg-orange-700 text-white shadow-lg hover:shadow-xl transition-all duration-200 rounded-xl px-5 py-2"
            >
                <Plus className="w-4 h-4 mr-2" />
                Create Order
            </Button>
        )}
    </div>
</div>
            {/* Group Toggle */}
<div className="flex items-center gap-3 bg-white p-3 rounded-xl shadow-sm border border-slate-100">
    <div
        className="flex items-center gap-2 cursor-pointer"
        onClick={() => handleFilterChange('groupFilter', !filters.groupFilter)}
    >
        <div
            className={`w-4 h-4 rounded border ${
                filters.groupFilter ? 'bg-orange-600 border-orange-600' : 'border-slate-300'
            } flex items-center justify-center transition-all`}
        >
            {filters.groupFilter && <div className="w-2 h-2 bg-white rounded-sm" />}
        </div>
        <span className="text-sm font-medium text-slate-700">Groups</span>
    </div>
</div>

            {/* Filters Header */}
<div className="flex justify-between items-center">
  <Button
    variant="outline"
    onClick={() => setShowFilters(!showFilters)}
    className="border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl"
  >
    <Filter className="w-4 h-4 mr-2" />
    {showFilters ? 'Hide Filters' : 'Show Filters'}
    {showFilters ? <ChevronUp className="w-4 h-4 ml-2" /> : <ChevronDown className="w-4 h-4 ml-2" />}
  </Button>
  <Button variant="ghost" onClick={resetFilters} className="text-slate-500 hover:text-slate-700 rounded-xl">
    <RefreshCw className="w-4 h-4 mr-2" />
    Reset
  </Button>
</div>

{/* Filters Panel */}
{showFilters && (
  <Card className="p-5 bg-white border-0 shadow-sm">
    {/* First row – 4 columns */}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {/* Search */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Search</Label>
        <div className="relative mt-1.5">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search by name, email, phone..."
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            className="pl-9 rounded-xl border-slate-200"
          />
        </div>
      </div>

      {/* Payment Mode */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Payment Mode</Label>
        <Select
          value={filters.paymentMode}
          onValueChange={(value) => handleFilterChange('paymentMode', value)}
        >
          <SelectTrigger className="mt-1.5 rounded-xl">
            <SelectValue placeholder="All Modes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {PAYMENT_MODE_FILTERS.map(mode => (
              <SelectItem key={mode} value={mode}>{mode}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Registration / Admission */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Order Type</Label>
        <Select
          value={filters.orderType}
          onValueChange={(value) => handleFilterChange('orderType', value)}
        >
          <SelectTrigger className="mt-1.5 rounded-xl">
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="Registration">Registration</SelectItem>
            <SelectItem value="Admission">Admission</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Status */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Status</Label>
        <Select
          value={filters.status}
          onValueChange={(value) => handleFilterChange('status', value)}
        >
          <SelectTrigger className="mt-1.5 rounded-xl">
            <SelectValue placeholder="All Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {ORDER_STATUS_FILTERS.map(status => (
              <SelectItem key={status} value={status}>{status}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Approval workflow */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Approval</Label>
        <Select
          value={filters.approvalStatus}
          onValueChange={(value) => handleFilterChange('approvalStatus', value)}
        >
          <SelectTrigger className="mt-1.5 rounded-xl">
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {APPROVAL_STATUSES.map((st) => (
              <SelectItem key={st} value={st}>{st}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Date Filter */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Date</Label>
        <Select
          value={filters.dateFilter}
          onValueChange={(value) => handleFilterChange('dateFilter', value)}
        >
          <SelectTrigger className="mt-1.5 rounded-xl">
            <SelectValue placeholder="Select" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="week">This Week</SelectItem>
            <SelectItem value="month">This Month</SelectItem>
            <SelectItem value="year">This Year</SelectItem>
            <SelectItem value="custom">Custom Range</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>

    {/* Custom Date Range (only when "custom" is selected) */}
    {filters.dateFilter === 'custom' && (
      <div className="grid grid-cols-2 gap-4 mt-4">
        <Input
          type="date"
          placeholder="From"
          value={filters.fromDate}
          onChange={(e) => handleFilterChange('fromDate', e.target.value)}
          className="rounded-xl"
        />
        <Input
          type="date"
          placeholder="To"
          value={filters.toDate}
          onChange={(e) => handleFilterChange('toDate', e.target.value)}
          className="rounded-xl"
        />
      </div>
    )}

    {/* Counsellor Filter (only when grouped view is active) */}
    {filters.groupFilter && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <div>
          <Label className="text-xs font-semibold text-slate-500 uppercase">Counsellor</Label>
          <SearchableDropdown
            options={[
              { value: 'all', label: 'All Counsellors' },
              ...counsellors.filter(user => user.status == "active").map(counsellor => ({
                value: counsellor._id,
                label: counsellor.name,
                empId: counsellor.employeeId
              }))
            ]}
            value={filters.counsellorId}
            onValueChange={(value) => handleFilterChange('counsellorId', value)}
            placeholder="Select counsellor"
            searchPlaceholder="Search by name, email or ID..."
            emptyMessage="No counsellors found"
            disabled={loadingCounsellors}
            className="mt-1.5"
          />
        </div>
      </div>
    )}
  </Card>
)}

          {/* Orders Table */}
<Card className="bg-white border-0 shadow-sm overflow-hidden">
  {/* Table Header with Title & Pagination */}
<div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
    <h2 className="font-semibold text-slate-800">Order Records</h2>
    <div className="flex items-center gap-3 text-sm text-slate-500">
        <span>Page {filters.page} of {totalPages}</span>
        <div className="flex gap-1">
            <Button
                variant="outline"
                size="sm"
                onClick={() => handleFilterChange('page', Math.max(1, filters.page - 1))}
                disabled={filters.page === 1 || loading}
                className="h-8 w-8 p-0 rounded-lg"
            >
                <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
                variant="outline"
                size="sm"
                onClick={() => handleFilterChange('page', Math.min(totalPages, filters.page + 1))}
                disabled={filters.page === totalPages || loading}
                className="h-8 w-8 p-0 rounded-lg"
            >
                <ChevronRight className="w-4 h-4" />
            </Button>
        </div>
        <Select
            value={filters.limit.toString()}
            onValueChange={v => handleFilterChange('limit', parseInt(v))}
        >
            <SelectTrigger className="w-20 h-8 text-sm rounded-lg">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
            </SelectContent>
        </Select>
    </div>
</div>

  {/* Table Content */}
  {loading ? (
    <div className="py-16 text-center">
      <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-400" />
      <p className="mt-3 text-slate-500">Loading orders...</p>
    </div>
  ) : orders.length === 0 ? (
    <div className="py-16 text-center">
      <DollarSign className="w-12 h-12 mx-auto text-slate-300" />
      <h3 className="mt-3 text-base font-medium text-slate-700">No orders found</h3>
      <p className="text-sm text-slate-400">Adjust filters or create a new order</p>
    </div>
  ) : (
    <div className="w-full overflow-x-auto">
      {/* Fixed minimum width: on small screens the table scrolls sideways instead of squeezing the text */}
      <Table className="min-w-[1280px] [&_td]:px-3 [&_td]:align-middle">
        <TableHeader>
          <TableRow className="bg-slate-50 border-b border-slate-100">
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Order ID</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sticky left-0 z-10 bg-slate-50">Student</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Course</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Created By</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Amount</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Payment Mode</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Status</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Approval</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Order Date</TableHead>
            <TableHead className="h-10 whitespace-nowrap px-3 text-xs font-semibold uppercase tracking-wide text-slate-500 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((order) => (
            <TableRow
              key={order._id}
              className="group border-b border-slate-50 hover:bg-slate-50/50 cursor-pointer transition-colors"
            >
              <TableCell className="py-3 whitespace-nowrap">
                <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">#{order._id.slice(-8)}</span>
              </TableCell>
              <TableCell className="sticky left-0 z-[1] bg-white group-hover:bg-slate-50">
                <div className="flex w-[200px] items-center gap-2.5">
                  <Avatar name={order.studentName} className="w-8 h-8 shrink-0 text-[11px]" />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHistoryOrder({ leadId: order.leadId, studentName: order.studentName, orderId: order._id, courseName: order.courseName, mobile: order.mobile });
                      }}
                      title={order.leadId ? `Open lead #${order.leadId} history` : order.studentName}
                      className="block max-w-full truncate whitespace-nowrap text-left text-sm font-semibold text-slate-900 underline decoration-dotted decoration-slate-300 underline-offset-4 hover:text-orange-600 hover:decoration-orange-400"
                    >
                      {order.studentName}
                    </button>
                    <div className="whitespace-nowrap text-[11px] text-slate-400">{order.mobile}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <div className="w-[190px]">
                  <div className="truncate whitespace-nowrap text-sm font-medium text-slate-800" title={order.courseName}>{order.courseName}</div>
                  <div className="whitespace-nowrap text-xs text-slate-400">{order.courseDuration} days</div>
                </div>
              </TableCell>
              <TableCell>
                {(() => {
                  const creator = (typeof order.counsellorId === 'object' && order.counsellorId?.name) || order.counsellorName || '';
                  const creatorEmail = typeof order.counsellorId === 'object' ? order.counsellorId?.email : '';
                  return creator ? (
                    <div className="flex w-[160px] items-center gap-2" title={creatorEmail || creator}>
                      <Avatar name={creator} className="w-7 h-7 shrink-0 text-[10px]" />
                      <span className="truncate whitespace-nowrap text-sm font-medium text-slate-700">{creator}</span>
                    </div>
                  ) : (
                    <span className="text-sm text-slate-400">—</span>
                  );
                })()}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <div className="font-bold text-slate-900 text-sm tabular-nums">{formatCurrency(order.finalFee)}</div>
                {order.discount > 0 && (
                  <div className="text-xs text-slate-400 line-through">{formatCurrency(order.totalFee)}</div>
                )}
                {!!order.GSTEnabled && !!order.GSTAmount && (
                  <div className="text-xs text-slate-400">+GST{order.GSTPercentage ? ` ${order.GSTPercentage}%` : ''}: {formatCurrency(order.GSTAmount)}</div>
                )}
              </TableCell>
              <TableCell>
                <div className="flex w-[170px] flex-wrap gap-1">
                  {getOrderModes(order).map(mode => (
                    <span
                      key={mode}
                      className={cn("inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-lg border", PAYMENT_MODE_BADGE[mode] || PAYMENT_MODE_BADGE.Mixed)}
                    >
                      {mode}
                    </span>
                  ))}
                </div>
                {!!order.paymentSummary?.pendingCreditCount && (
                  <div className="mt-1 whitespace-nowrap text-[11px] text-amber-600">
                    {order.paymentSummary.pendingCreditCount} credit{order.paymentSummary.pendingCreditCount > 1 ? 's' : ''} · {formatCurrency(order.paymentSummary.pendingCreditAmount)} due
                  </div>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {getStatusBadge(order.status, order.Approved)}
              </TableCell>
              <TableCell>
                <div className="flex flex-col gap-1">
                  {isRegistrationOrder(order) && (
                    <span
                      title="Only the registration amount is taken. It is approved by the manager and admin now, and again when it becomes the admission."
                      className="inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200"
                    >
                      Registration · {formatINR(order.registrationAmount || 0)}
                    </span>
                  )}
                  {[
                    { label: 'Manager', done: !!(order.managerApproved || order.Approved), by: order.managerApprovedBy?.name },
                    { label: 'Admin', done: !!order.Approved, by: order.approvedBy?.name },
                  ].map((step) => (
                    <span
                      key={step.label}
                      title={step.done ? `${step.label} approved${step.by ? ` by ${step.by}` : ''}` : `Waiting for ${step.label.toLowerCase()} approval`}
                      className={cn(
                        "inline-flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset",
                        step.done ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"
                      )}
                    >
                      {step.done ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {step.label} {step.done ? 'approved' : 'pending'}
                    </span>
                  ))}
                  {(() => {
                    const st = approvalStatusOf(order);
                    if (st !== 'Sent Back' && st !== 'Rejected') return null;
                    return (
                      <span
                        title={order.approvalRemarks || st}
                        className={cn("inline-flex w-fit max-w-[220px] items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", APPROVAL_TONE[st])}
                      >
                        {st}{order.approvalRemarks ? `: ${order.approvalRemarks}` : ''}
                      </span>
                    );
                  })()}
                  {order.createdByName && order.createdByName !== order.counsellorName && (
                    <span className="text-[11px] text-slate-500">Punched by {order.createdByName}</span>
                  )}
                  {order.lms && <LmsBadge lms={order.lms} className="w-fit" />}
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm text-slate-600">
                {formatDate(order.orderDate)}
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1 whitespace-nowrap [&>button]:shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewOrder(order)}
                    className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                    title="View Details"
                  >
                    <Eye className="w-4 h-4 text-slate-400" />
                  </Button>
                  {!order.Approved && (hasPermission(permissions, 'orders', 'read_loans') ||
                    (['Sent Back', 'Rejected'].includes(approvalStatusOf(order)) && hasPermission(permissions, 'orders', 'update'))) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditOrder(order)}
                      className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                      title="Edit Order"
                    >
                      <Edit className="w-4 h-4 text-slate-400" />
                    </Button>
                  )}
                  {order.Approved && (isAdminApprover || hasPermission(permissions, 'orders', 'approve') || hasPermission(permissions, 'orders', 'update_approved')) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setApprovedEditOrder(order)}
                      className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                      title="Edit details (approved order — restricted)"
                    >
                      <Edit className="w-4 h-4 text-orange-500" />
                    </Button>
                  )}
                  {isRegistrationOrder(order) && hasPermission(permissions, 'orders', 'create') && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        resetForm();
                        setCreateModalOpen(true);
                        openRegistrationAsAdmission(order);
                      }}
                      className="h-8 gap-1 rounded-lg border-violet-200 px-2 text-xs font-semibold text-violet-700 hover:bg-violet-50 hover:text-violet-800"
                      title="Complete this registration as the admission"
                    >
                      <GraduationCap className="w-3.5 h-3.5" /> Admission
                    </Button>
                  )}
                  {canManagerApprove && !order.Approved && !order.managerApproved &&
                    String(order.counsellorId?._id || order.counsellorId) !== currentUserId && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleManagerApprove(order._id)}
                      className="h-8 gap-1 rounded-lg border-sky-200 px-2 text-xs font-semibold text-sky-700 hover:bg-sky-50 hover:text-sky-800"
                      title="Manager approval (admin approval still required)"
                      disabled={approvingOrder}
                    >
                      <UserCheck className="w-3.5 h-3.5" /> Manager
                    </Button>
                  )}
                  {!order.Approved && !['Sent Back', 'Rejected'].includes(approvalStatusOf(order)) &&
                    (isAdminApprover || (canManagerApprove && !order.managerApproved &&
                      String(order.counsellorId?._id || order.counsellorId) !== currentUserId &&
                      String(order.createdBy || '') !== currentUserId)) && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDecision({ order, action: 'send_back' })}
                        className="h-8 w-8 p-0 rounded-lg hover:bg-orange-50"
                        title="Send back for correction"
                      >
                        <RotateCcw className="w-4 h-4 text-orange-600" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDecision({ order, action: 'reject' })}
                        className="h-8 w-8 p-0 rounded-lg hover:bg-rose-50"
                        title="Reject order"
                      >
                        <XCircle className="w-4 h-4 text-rose-600" />
                      </Button>
                    </>
                  )}
                  {isAdminApprover && !order.Approved && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleApproveOrder(order._id, order.Approved)}
                      className="h-8 gap-1 rounded-lg border-emerald-200 px-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                      title={order.managerApproved ? "Final approval – emails the invoice" : "Final approval (also marks the manager step) – emails the invoice"}
                      disabled={approvingOrder}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Admin
                    </Button>
                  )}
                  {order.Approved && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDownloadInvoice(order._id)}
                      className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                      title={order.GSTEnabled ? "Tax invoice PDF" : "Fee receipt PDF"}
                    >
                      <FileDown className="w-4 h-4 text-slate-500" />
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleOpenFinancials(order)}
                    className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                    title="Payments & Credits"
                  >
                    <Wallet className="w-4 h-4 text-orange-500" />
                  </Button>
                  {order.Approved && getOrderModes(order).includes('Subscription') && (() => {
                    const linked = (order.subscriptions || []).some(s => !!s.cashfreeSubscriptionId?.trim() || !!s.gatewaySubscriptionId?.trim())
                      || !!order.subscriptionDetails?.cashfreeSubscriptionId?.trim();
                    return (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSubscriptionAction(order)}
                        className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                        title={linked ? "Subscription autopay: link & installments" : "Create subscription autopay"}
                        disabled={subscriptionLoading}
                      >
                        {linked ? (
                          <ExternalLink className="w-4 h-4 text-blue-500" />
                        ) : (
                          <Receipt className="w-4 h-4 text-blue-500" />
                        )}
                      </Button>
                    );
                  })()}
                  {order.Approved && autopayLinksOf(order).length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setAutopayLinkOrder(order)}
                      className="h-8 w-8 p-0 rounded-lg hover:bg-emerald-50"
                      title="Autopay link — copy / share with the student"
                    >
                      <Link2 className="w-4 h-4 text-emerald-600" />
                    </Button>
                  )}
                  {hasPermission(permissions, 'orders', 'payment_link_generator') &&
                    order.Approved && order.status !== 'Fully Paid' &&
                    (getOrderModes(order).includes('Lumpsum') || getOrderModes(order).includes('Credit')) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePaymentModal(order)}
                        className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                        title="Generate Payment Link"
                      >
                        <CreditCard className="w-4 h-4 text-slate-400" />
                      </Button>
                  )}
                  {hasPermission(permissions, 'orders', 'read_payment_history') &&
                    (getOrderModes(order).includes('Lumpsum') || getOrderModes(order).includes('Credit')) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handlePaymentHistory(order)}
                        className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"
                        title="View Payment History"
                      >
                        <Receipt className="w-4 h-4 text-slate-400" />
                      </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )}

  {/* Footer Pagination */}
<div className="px-5 py-3 border-t border-slate-100 flex justify-between items-center text-sm text-slate-500">
    <span>
        Showing {((filters.page - 1) * filters.limit) + 1} to {Math.min(filters.page * filters.limit, totalOrders)} of {totalOrders}
    </span>
    <div className="flex gap-2">
        <Button 
            variant="outline" 
            size="sm" 
            onClick={() => handleFilterChange('page', Math.max(1, filters.page - 1))} 
            disabled={filters.page === 1 || loading} 
            className="rounded-lg"
        >
            Previous
        </Button>
        <Button 
            variant="outline" 
            size="sm" 
            onClick={() => handleFilterChange('page', Math.min(totalPages, filters.page + 1))} 
            disabled={filters.page === totalPages || loading} 
            className="rounded-lg"
        >
            Next
        </Button>
    </div>
</div>
</Card>

           {/* Create Order Modal */}
<OrderDetailsDialog orderId={detailsOrderId} open={!!detailsOrderId} onOpenChange={(v) => !v && setDetailsOrderId(null)} />
<OrderLeadHistory order={historyOrder} onClose={() => setHistoryOrder(null)} />
<OrderDecisionDialog
  order={decision?.order || null}
  action={decision?.action || 'send_back'}
  open={!!decision}
  onOpenChange={(v) => !v && setDecision(null)}
  onDone={fetchOrders}
/>
<Dialog open={createModalOpen} onOpenChange={handleCreateModalChange}>
  <DialogContent
    hideClose={!!mandatoryTask}
    onEscapeKeyDown={(e) => { if (mandatoryTask) e.preventDefault(); }}
    onInteractOutside={(e) => { if (mandatoryTask) e.preventDefault(); }}
    className="rounded-2xl max-w-4xl max-h-[90vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">{convertingOrder ? 'Complete Admission' : 'Create New Order'}</DialogTitle>
      <DialogDescription>
        {convertingOrder
          ? `Registration of ${convertingOrder.studentName} – add the admission payment plan`
          : 'Search the lead first: an existing registration is filled in automatically'}
      </DialogDescription>
    </DialogHeader>

    <div className="space-y-6 py-2">
      {mandatoryTask && (
        <div className="flex items-start gap-2 rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>{mandatoryTask.leadName}</b> (lead #{mandatoryTask.leadId}) was marked <b>{mandatoryTask.stage} Done</b>. Punching this
            order is mandatory – this form stays open until the order is saved.
          </span>
        </div>
      )}
      {punchOptions.canPunchForOthers && !convertingOrder && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-sky-100 bg-sky-50/50 p-4 md:grid-cols-2">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Punch this order for</Label>
            <Select
              value={orderForm.punchedFor || 'self'}
              onValueChange={(v) => setOrderForm(prev => ({ ...prev, punchedFor: v as any, punchCounsellorId: v === 'subordinate' ? prev.punchCounsellorId : '' }))}
            >
              <SelectTrigger className="mt-1.5 rounded-xl bg-white"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="self">Myself</SelectItem>
                <SelectItem value="subordinate">Another counsellor</SelectItem>
                <SelectItem value="company">The company ({punchOptions.companyName})</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {orderForm.punchedFor === 'subordinate' && (
            <div>
              <Label className="text-xs font-semibold text-slate-500 uppercase">Counsellor *</Label>
              <Select value={orderForm.punchCounsellorId || undefined} onValueChange={(v) => setOrderForm(prev => ({ ...prev, punchCounsellorId: v }))}>
                <SelectTrigger className="mt-1.5 rounded-xl bg-white"><SelectValue placeholder="Select counsellor" /></SelectTrigger>
                <SelectContent>
                  {punchOptions.members.map((m) => (
                    <SelectItem key={m._id} value={m._id}>{m.name}{m.employeeId ? ` (${m.employeeId})` : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {orderForm.punchedFor === 'company' && (
            <p className="self-end text-xs text-slate-600">The order is recorded in the company's name; you stay the person who punched it. It is not credited to any counsellor in the reports.</p>
          )}
        </div>
      )}
      {(studentNotice || lookingUpStudent) && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
            studentNotice?.tone === 'warn' ? "border-amber-200 bg-amber-50 text-amber-800" : "border-violet-200 bg-violet-50 text-violet-800"
          )}
        >
          {lookingUpStudent ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" /> : studentNotice?.tone === 'warn' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{lookingUpStudent && !studentNotice ? 'Checking for an existing order of this student…' : studentNotice?.text}</span>
        </div>
      )}
      {/* Student Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-800 mb-4">Student Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Student Name *</Label>
            <div className="relative mt-1.5">
              <Input
                value={orderForm.studentName}
                onChange={(e) => {
                  const value = e.target.value;
                  setOrderForm({ ...orderForm, studentName: value });
                  if (value.length > 0) {
                    const filteredLeads = leads.filter(lead =>
                      lead.name.toLowerCase().includes(value.toLowerCase()) ||
                      lead.phone.includes(value) ||
                      lead.leadId.toString().includes(value)
                    );
                    setFilteredLeads(filteredLeads.slice(0, 5));
                    setShowLeadSuggestions(true);
                  } else {
                    setShowLeadSuggestions(false);
                  }
                }}
                onFocus={() => {
                  if (orderForm.studentName.length > 0) {
                    const filteredLeads = leads.filter(lead =>
                      lead.name.toLowerCase().includes(orderForm.studentName.toLowerCase()) ||
                      lead.phone.includes(orderForm.studentName) ||
                      lead.leadId.toString().includes(orderForm.studentName)
                    );
                    setFilteredLeads(filteredLeads.slice(0, 5));
                    setShowLeadSuggestions(true);
                  }
                }}
                placeholder="Type student name to search leads..."
                className={cn("rounded-xl border-slate-200", !orderForm.leadId && orderForm.studentName && "border-amber-300")}
                disabled={!!mandatoryTask}
              />
              <p className={cn("mt-1 text-[11px]", orderForm.leadId ? "text-emerald-600" : "text-amber-600")}>
                {orderForm.leadId ? `Lead #${orderForm.leadId} selected` : 'Required: pick the lead from the search list (create the lead first if it is missing)'}
              </p>
              {showLeadSuggestions && filteredLeads.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredLeads.map((lead) => (
                    <div
                      key={lead._id}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50 last:border-0 transition-colors"
                      onClick={() => {
                        handleLeadSelectFromSearch(lead);
                        setShowLeadSuggestions(false);
                        setFilteredLeads([]);
                      }}
                    >
                      <div className="font-medium text-sm">{lead.name}</div>
                      <div className="text-xs text-slate-400">{lead.phone} | ID: {lead.leadId}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Father's Name</Label>
            <Input
              value={orderForm.fatherName}
              onChange={(e) => setOrderForm({ ...orderForm, fatherName: e.target.value })}
              placeholder="Enter father's name"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Mobile Number *</Label>
            <Input
              value={orderForm.mobile}
              onChange={(e) => setOrderForm({ ...orderForm, mobile: e.target.value })}
              onBlur={() => !convertingOrder && lookupStudent({ mobile: orderForm.mobile })}
              placeholder="Enter mobile number"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Email *</Label>
            <Input
              type="email"
              value={orderForm.email}
              onChange={(e) => setOrderForm({ ...orderForm, email: e.target.value })}
              onBlur={() => !convertingOrder && lookupStudent({ email: orderForm.email })}
              placeholder="Enter email address"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Date of Birth</Label>
            <Input
              type="date"
              value={orderForm.dob}
              onChange={(e) => setOrderForm({ ...orderForm, dob: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Education</Label>
            <Input
              value={orderForm.education}
              onChange={(e) => setOrderForm({ ...orderForm, education: e.target.value })}
              placeholder="Enter education qualification"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Address <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.address}
              onChange={(e) => setOrderForm({ ...orderForm, address: e.target.value })}
              placeholder="Enter address"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">City <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.city}
              onChange={(e) => setOrderForm({ ...orderForm, city: e.target.value })}
              placeholder="Enter city"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">State <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.state}
              onChange={(e) => setOrderForm({ ...orderForm, state: e.target.value })}
              placeholder="Enter state"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Course Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-800 mb-4">Course Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Pool (Course Vertical) <span className="text-rose-500">*</span></Label>
            <Select
              value={orderForm.courseVertical}
              onValueChange={(value) => setOrderForm({ ...orderForm, courseVertical: value })}
            >
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue placeholder="Select pool" />
              </SelectTrigger>
              <SelectContent>
                {pools.map((pool) => (
                  <SelectItem key={pool._id} value={pool._id}>{pool.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Select Course *</Label>
            <div className="relative mt-1.5">
              <Input
                value={orderForm.courseName}
                onChange={(e) => {
                  const value = e.target.value;
                  setOrderForm({ ...orderForm, courseName: value });
                  if (value.length > 0) {
                    const filteredCourses = courses.filter(course =>
                      course.courseName.toLowerCase().includes(value.toLowerCase())
                    );
                    setFilteredCourses(filteredCourses.slice(0, 5));
                    setShowCourseSuggestions(true);
                  } else {
                    setShowCourseSuggestions(false);
                  }
                }}
                onFocus={() => {
                  if (orderForm.courseName.length > 0) {
                    const filteredCourses = courses.filter(course =>
                      course.courseName.toLowerCase().includes(orderForm.courseName.toLowerCase())
                    );
                    setFilteredCourses(filteredCourses.slice(0, 5));
                    setShowCourseSuggestions(true);
                  }
                }}
                placeholder="Type course name to search..."
                className="rounded-xl border-slate-200"
              />
              {showCourseSuggestions && filteredCourses.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {filteredCourses.map((course) => (
                    <div
                      key={course._id}
                      className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50 last:border-0 transition-colors"
                      onClick={() => {
                        handleCourseSelectFromSearch(course);
                        setShowCourseSuggestions(false);
                        setFilteredCourses([]);
                      }}
                    >
                      <div className="font-medium text-sm">{course.courseName}</div>
                      <div className="text-xs text-slate-400">
                        Duration: {course.courseDuration} days | Fee: {formatCurrency(course.totalFee)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Course Name</Label>
            <Input
              value={orderForm.courseName}
              onChange={(e) => setOrderForm({ ...orderForm, courseName: e.target.value })}
              placeholder="Course name"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Course Duration (days)</Label>
            <Input
              value={orderForm.courseDuration}
              onChange={(e) => setOrderForm({ ...orderForm, courseDuration: e.target.value })}
              placeholder="Duration in days"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Total Fee *</Label>
            <Input
              type="number"
              value={orderForm.totalFee}
              onChange={(e) => setOrderForm({ ...orderForm, totalFee: parseInt(e.target.value) || 0 })}
              placeholder="Total fee amount"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Discount</Label>
            <Input
              type="number"
              value={orderForm.discount}
              onChange={(e) => setOrderForm({ ...orderForm, discount: parseInt(e.target.value) || 0 })}
              placeholder="Discount amount"
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>

        {/* GST Section */}
        <div className="border-t border-slate-100 mt-4 pt-4">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => setOrderForm({ ...orderForm, GSTEnabled: !orderForm.GSTEnabled, GSTPercentage: orderForm.GSTPercentage ?? 18 })}
            >
              <div className={`w-4 h-4 rounded border ${orderForm.GSTEnabled ? 'bg-orange-600 border-orange-600' : 'border-slate-300'} flex items-center justify-center transition-all`}>
                {orderForm.GSTEnabled && <div className="w-2 h-2 bg-white rounded-sm" />}
              </div>
              <span className="text-sm font-medium text-slate-700">Enable GST</span>
            </div>
          </div>
          {orderForm.GSTEnabled && (
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase">GST %</Label>
                <div className="relative mt-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={orderForm.GSTPercentage ?? 18}
                    onChange={(e) => setOrderForm({ ...orderForm, GSTPercentage: e.target.value === '' ? 0 : Number(e.target.value) })}
                    placeholder="18"
                    className="rounded-xl border-slate-200 pr-8"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Default 18%, on the fee after discount</p>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase">GST Amount (calculated)</Label>
                <div className="mt-1.5 flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
                  {formatCurrency(gstAmount)}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {formatCurrency(feeBeforeGst)} × {Number(gstPercentage) || 0}% · added to the final fee
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-50 rounded-xl p-4 mt-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Final Fee</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{formatCurrency(calculateFinalFee())}</p>
          {orderForm.GSTEnabled && gstAmount > 0 && (
            <p className="text-xs text-slate-400 mt-1">
              {formatCurrency(feeBeforeGst)} + GST {Number(gstPercentage) || 0}% ({formatCurrency(gstAmount)})
            </p>
          )}
        </div>
      </div>

      {/* Payment Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-800">Payment Information</h3>
            <p className="text-xs text-slate-500">
              {orderForm.orderType === 'Registration'
                ? 'Only the registration amount is recorded now.'
                : 'Combine any payment sources. Lumpsum + loans + subscriptions + credits must equal the final fee exactly.'}
            </p>
          </div>
          <OrderStageSwitch
            value={orderForm.orderType}
            onChange={(orderType) => setOrderForm(prev => ({ ...prev, orderType }))}
            disabled={addingOrder}
            lockedReason={convertingOrder ? 'Registration found – this order is completed as the admission.' : undefined}
          />
        </div>
        {orderForm.orderType === 'Registration' ? (
          <RegistrationFields
            value={orderForm.registration}
            onChange={(registration) => setOrderForm(prev => ({ ...prev, registration }))}
            finalFee={calculateFinalFee()}
            disabled={addingOrder}
            locked={!!convertingOrder && !isAdminApprover}
          />
        ) : (
          <>
            {convertingOrder && (
              <div className="mb-4 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-800">
                The registration of <b>{formatINR(convertingOrder.registrationAmount || 0)}</b> paid on{' '}
                <b>{formatDateShort(convertingOrder.registrationDate || convertingOrder.orderDate)}</b> is Lumpsum #1 (registration amount).
                Raise its amount received by the admission fee paid now, and add a loan, subscription or credit for the rest.
              </div>
            )}
            <PaymentSourcesEditor
              value={orderForm.payments}
              onChange={(payments) => {
                setOrderForm(prev => ({ ...prev, payments }));
                if (paymentServerErrors.length) setPaymentServerErrors([]);
              }}
              finalFee={calculateFinalFee()}
              loanPartners={loanPartners}
              loadingLoanPartners={loadingLoanPartners}
              disabled={addingOrder}
              serverErrors={paymentServerErrors}
              // completing a registration as the admission: the registration amount is frozen for everyone
              lockRegistration={!isAdminApprover || !!convertingOrder}
              orderDate={orderForm.orderDate}
            />
          </>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Order Date</Label>
            <Input
              type="datetime-local"
              value={orderForm.orderDate}
              onChange={(e) => setOrderForm({ ...orderForm, orderDate: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>

        <div className="mt-4">
          <Label className="text-xs font-semibold text-slate-500 uppercase">Order remark *</Label>
          <Textarea
            value={orderForm.remarks}
            onChange={(e) => setOrderForm({ ...orderForm, remarks: e.target.value })}
            placeholder="Add any remarks or notes..."
            rows={3}
            className="mt-1.5 rounded-xl border-slate-200"
          />
        </div>
      </div>
    </div>

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
  {getPaymentErrors().length > 0 && (
    <p className="mr-auto flex items-center gap-1 text-xs text-amber-700">
      <AlertTriangle className="h-3.5 w-3.5" />
      {getPaymentErrors()[0]}
    </p>
  )}
  {!mandatoryTask && (
    <Button variant="outline" onClick={() => setCreateModalOpen(false)} disabled={addingOrder} className="rounded-xl">
      Cancel
    </Button>
  )}
  <Button
    onClick={handleCreateOrder}
    disabled={addingOrder || getPaymentErrors().length > 0}
    className="bg-orange-600 hover:bg-orange-700 rounded-xl"
  >
    {addingOrder ? (
      <>
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Saving...
      </>
    ) : convertingOrder ? (
      'Complete Admission'
    ) : orderForm.orderType === 'Registration' ? (
      'Create Registration'
    ) : (
      'Create Order'
    )}
  </Button>
</DialogFooter>
  </DialogContent>
</Dialog>

            {/* View Order Modal */}
<ApproveOrderDialog
  order={approveTarget}
  onClose={() => setApproveTarget(null)}
  onApproved={() => fetchOrders()}
/>
<AutopayLinkDialog order={autopayLinkOrder} onClose={() => setAutopayLinkOrder(null)} />
<ApprovedOrderEditDialog order={approvedEditOrder as any} onClose={() => setApprovedEditOrder(null)} onSaved={() => fetchOrders()} />
<RazorpaySubscriptionDialog
  order={razorpayOrder}
  isAdmin={isAdminApprover}
  onClose={() => setRazorpayOrder(null)}
  onChanged={() => fetchOrders()}
  onOpenCashfree={(sessionId) => {
    const target = razorpayOrder;
    setRazorpayOrder(null);
    if (target) openSubscriptionAuthModal(target, sessionId);
  }}
/>
<Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
  <DialogContent className="rounded-2xl max-w-4xl max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Order Details</DialogTitle>
      <DialogDescription>Complete information about the order</DialogDescription>
    </DialogHeader>

    {selectedOrder && (
      <div className="space-y-5">
        {/* Order Summary Header (simple key-value rows) */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Order ID</p>
            <p className="mt-1 font-mono text-sm text-slate-800">{selectedOrder._id}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Order Date</p>
            <p className="mt-1 text-slate-800">{formatDate(selectedOrder.orderDate)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Payment Status</p>
            <p className="mt-1">
              {selectedOrder.status === 'Fully Paid' ? (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="w-3 h-3" />Fully Paid</span>
              ) : selectedOrder.status === 'Partially Paid' ? (
                <span className="inline-flex items-center gap-1 text-xs text-amber-600"><Clock className="w-3 h-3" />Partially Paid</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-red-600"><XCircle className="w-3 h-3" />Pending</span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Payment Mode</p>
            <p className="mt-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">
                {selectedOrder.paymentMode}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 uppercase font-semibold">Stage</p>
            <p className="mt-1 text-sm text-slate-800">
              {isRegistrationOrder(selectedOrder) ? (
                <span className="inline-flex items-center rounded-lg bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">Registration (admission pending)</span>
              ) : (
                <>Admission{selectedOrder.admissionDate ? ` · ${formatDate(selectedOrder.admissionDate)}` : ''}</>
              )}
            </p>
          </div>
          {!!selectedOrder.registrationAmount && (
            <div>
              <p className="text-xs text-slate-500 uppercase font-semibold">Registration</p>
              <p className="mt-1 text-sm text-slate-800">
                {formatINR(selectedOrder.registrationAmount)}
                {selectedOrder.registrationDate ? ` · paid ${formatDate(selectedOrder.registrationDate)}` : ''}
              </p>
            </div>
          )}
        </div>

        {/* Upskillab LMS link: status, retry, amount sync */}
        <OrderLmsPanel
          order={selectedOrder}
          approved={!!selectedOrder.Approved}
          canManage={isAdminApprover}
          onChanged={() => refreshSelectedLms(selectedOrder._id)}
        />

        {/* Sections: Student, Course, Payment, Additional */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Student Information */}
          <div className="bg-white rounded-xl border border-slate-100 p-5">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Student Information</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Full Name</p>
                  <p className="text-sm text-slate-800 mt-1">{selectedOrder.studentName}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Father's Name</p>
                  <p className="text-sm text-slate-800 mt-1">{selectedOrder.fatherName || '—'}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Mobile Number</p>
                  <p className="text-sm font-mono text-slate-800 mt-1">{selectedOrder.mobile}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Email Address</p>
                  <p className="text-sm text-slate-800 truncate mt-1">{selectedOrder.email}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Date of Birth</p>
                  <p className="text-sm text-slate-800 mt-1">{formatDate(selectedOrder.dob) || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Education</p>
                  <p className="text-sm text-slate-800 mt-1">{selectedOrder.education || '—'}</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Address</p>
                <p className="text-sm text-slate-800 mt-1">
                  {selectedOrder.address}, {selectedOrder.city}, {selectedOrder.state}
                </p>
              </div>
            </div>
          </div>

          {/* Course Information */}
          <div className="bg-white rounded-xl border border-slate-100 p-5">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Course Information</h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Course Name</p>
                <p className="text-sm text-slate-800 mt-1">{selectedOrder.courseName}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Duration</p>
                  <p className="text-sm text-slate-800 mt-1">{selectedOrder.courseDuration} days</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Course Vertical</p>
                  <p className="text-sm text-slate-800 mt-1">{selectedOrder.courseVertical?.name || '—'}</p>
                </div>
              </div>
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Total Fee</span>
                  <span className="text-slate-800">{formatCurrency(selectedOrder.totalFee)}</span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600 mt-2">
                    <span>Discount</span>
                    <span>-{formatCurrency(selectedOrder.discount)}</span>
                  </div>
                )}
                {!!selectedOrder.GSTEnabled && !!selectedOrder.GSTAmount && (
                  <div className="flex justify-between text-sm text-blue-600 mt-2">
                    <span>GST{selectedOrder.GSTPercentage ? ` (${selectedOrder.GSTPercentage}%)` : ''}</span>
                    <span>+{formatCurrency(selectedOrder.GSTAmount)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 mt-3 pt-3 flex justify-between font-semibold">
                  <span className="text-slate-700">Final Fee</span>
                  <span className="text-slate-800 text-lg">{formatCurrency(selectedOrder.finalFee)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Payment Details – balance sheet */}
          <div className="bg-white rounded-xl border border-slate-100 p-5 md:col-span-2">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Payment Details</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Order Date</p>
                  <p className="text-sm text-slate-800 mt-1">{formatDate(selectedOrder.orderDate)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Fee Deposit Date</p>
                  <p className="text-sm text-slate-800 mt-1">{formatDate(selectedOrder.feeDepositDate)}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {getOrderModes(selectedOrder).map(mode => (
                  <span key={mode} className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", PAYMENT_MODE_BADGE[mode] || PAYMENT_MODE_BADGE.Mixed)}>
                    {mode}
                  </span>
                ))}
              </div>

              <PaymentBalanceSheet order={selectedOrder} loanPartners={loanPartners} />

              <Button
                variant="outline"
                size="sm"
                className="rounded-xl w-full"
                onClick={() => {
                  setViewModalOpen(false);
                  handleOpenFinancials(selectedOrder);
                }}
              >
                <Wallet className="w-4 h-4 mr-2" />
                Payments &amp; Credits
              </Button>
            </div>
          </div>

          {/* Additional Information */}
          <div className="bg-white rounded-xl border border-slate-100 p-5">
            <h3 className="text-base font-semibold text-slate-800 mb-4">Additional Information</h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-slate-500 uppercase font-semibold">Counsellor</p>
                <div className="flex items-center gap-2 mt-1">
                  <div className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center">
                    <Users className="w-3 h-3 text-slate-500" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{selectedOrder.counsellorName}</p>
                    <p className="text-xs text-slate-400">{selectedOrder.counsellorId?.email}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Created At</p>
                  <p className="text-sm text-slate-800 mt-1">{formatDate(selectedOrder.createdAt)}</p>
                  <p className="text-xs text-slate-400">{format(new Date(selectedOrder.createdAt), 'hh:mm a')}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase font-semibold">Last Updated</p>
                  <p className="text-sm text-slate-800 mt-1">{formatDate(selectedOrder.updatedAt)}</p>
                  <p className="text-xs text-slate-400">{format(new Date(selectedOrder.updatedAt), 'hh:mm a')}</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs text-slate-500 uppercase font-semibold mb-2">Approvals</p>
                <div className="space-y-2">
                  {[
                    { label: 'Manager approval', done: !!(selectedOrder.managerApproved || selectedOrder.Approved), by: selectedOrder.managerApprovedBy?.name, at: selectedOrder.managerApprovedAt },
                    { label: 'Admin approval', done: !!selectedOrder.Approved, by: selectedOrder.approvedBy?.name, at: selectedOrder.approvedAt },
                  ].map((step) => (
                    <div key={step.label} className="flex items-start gap-2">
                      {step.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500" /> : <XCircle className="mt-0.5 h-4 w-4 text-amber-500" />}
                      <div>
                        <p className="text-sm font-medium text-slate-800">{step.label}</p>
                        <p className="text-xs text-slate-500">
                          {step.done ? [step.by && `by ${step.by}`, step.at && formatDate(step.at)].filter(Boolean).join(' · ') || 'Approved' : 'Pending'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                {selectedOrder.Approved && (
                  <Button variant="outline" size="sm" className="mt-3 w-full rounded-lg" onClick={() => handleDownloadInvoice(selectedOrder._id)}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Invoice {selectedOrder.invoiceNumber || ''}
                    {selectedOrder.invoiceSentAt && <span className="ml-1 text-xs text-slate-400">· emailed {formatDate(selectedOrder.invoiceSentAt)}</span>}
                  </Button>
                )}
              </div>

              {selectedOrder.remarks && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <p className="text-xs text-amber-600 uppercase font-semibold mb-1">Order remark</p>
                  <p className="text-sm text-amber-700">{selectedOrder.remarks}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    )}

    <DialogFooter className="pt-4 border-t border-slate-100">
      <Button variant="outline" onClick={() => setViewModalOpen(false)} className="rounded-xl">
        Close
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Edit Order Modal */}
<Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
  <DialogContent className="rounded-2xl max-w-4xl max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Edit Order</DialogTitle>
      <DialogDescription>Update order information</DialogDescription>
    </DialogHeader>

    <div className="space-y-6 py-2">
      {/* Student Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-800 mb-4">Student Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Student Name *</Label>
            <Input
              value={orderForm.studentName}
              onChange={(e) => setOrderForm({ ...orderForm, studentName: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Father's Name</Label>
            <Input
              value={orderForm.fatherName}
              onChange={(e) => setOrderForm({ ...orderForm, fatherName: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Mobile Number *</Label>
            <Input
              value={orderForm.mobile}
              onChange={(e) => setOrderForm({ ...orderForm, mobile: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Email *</Label>
            <Input
              type="email"
              value={orderForm.email}
              onChange={(e) => setOrderForm({ ...orderForm, email: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Date of Birth</Label>
            <Input
              type="date"
              value={orderForm.dob}
              onChange={(e) => setOrderForm({ ...orderForm, dob: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Education</Label>
            <Input
              value={orderForm.education}
              onChange={(e) => setOrderForm({ ...orderForm, education: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Address <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.address}
              onChange={(e) => setOrderForm({ ...orderForm, address: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">City <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.city}
              onChange={(e) => setOrderForm({ ...orderForm, city: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">State <span className="text-rose-500">*</span></Label>
            <Input
              value={orderForm.state}
              onChange={(e) => setOrderForm({ ...orderForm, state: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>
      </div>

      {/* Course Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-800 mb-4">Course Information</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Pool (Course Vertical) <span className="text-rose-500">*</span></Label>
            <Select
              value={orderForm.courseVertical}
              onValueChange={(value) => setOrderForm({ ...orderForm, courseVertical: value })}
            >
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue placeholder="Select pool" />
              </SelectTrigger>
              <SelectContent>
                {pools.map((pool) => (
                  <SelectItem key={pool._id} value={pool._id}>
                    {pool.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Course Name</Label>
            <Input
              value={orderForm.courseName}
              onChange={(e) => setOrderForm({ ...orderForm, courseName: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Course Duration (days)</Label>
            <Input
              value={orderForm.courseDuration}
              onChange={(e) => setOrderForm({ ...orderForm, courseDuration: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Total Fee *</Label>
            <Input
              type="number"
              value={orderForm.totalFee}
              onChange={(e) => setOrderForm({ ...orderForm, totalFee: parseInt(e.target.value) || 0 })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Discount</Label>
            <Input
              type="number"
              value={orderForm.discount}
              onChange={(e) => setOrderForm({ ...orderForm, discount: parseInt(e.target.value) || 0 })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>

        {/* GST Section */}
        <div className="border-t border-slate-100 mt-4 pt-4">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center gap-2 cursor-pointer"
              onClick={() => setOrderForm({ ...orderForm, GSTEnabled: !orderForm.GSTEnabled, GSTPercentage: orderForm.GSTPercentage ?? 18 })}
            >
              <div className={`w-4 h-4 rounded border ${orderForm.GSTEnabled ? 'bg-orange-600 border-orange-600' : 'border-slate-300'} flex items-center justify-center transition-all`}>
                {orderForm.GSTEnabled && <div className="w-2 h-2 bg-white rounded-sm" />}
              </div>
              <span className="text-sm font-medium text-slate-700">Enable GST</span>
            </div>
          </div>
          {orderForm.GSTEnabled && (
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase">GST %</Label>
                <div className="relative mt-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={orderForm.GSTPercentage ?? 18}
                    onChange={(e) => setOrderForm({ ...orderForm, GSTPercentage: e.target.value === '' ? 0 : Number(e.target.value) })}
                    placeholder="18"
                    className="rounded-xl border-slate-200 pr-8"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">%</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Default 18%, on the fee after discount</p>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase">GST Amount (calculated)</Label>
                <div className="mt-1.5 flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800">
                  {formatCurrency(gstAmount)}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {formatCurrency(feeBeforeGst)} × {Number(gstPercentage) || 0}% · added to the final fee
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-50 rounded-xl p-4 mt-4">
          <p className="text-xs font-semibold text-slate-500 uppercase">Final Fee</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{formatCurrency(calculateFinalFee())}</p>
          {orderForm.GSTEnabled && gstAmount > 0 && (
            <p className="text-xs text-slate-400 mt-1">
              {formatCurrency(feeBeforeGst)} + GST {Number(gstPercentage) || 0}% ({formatCurrency(gstAmount)})
            </p>
          )}
        </div>
      </div>

      {/* Payment Information */}
      <div className="bg-white border-0 shadow-sm rounded-xl p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-800">Payment Information</h3>
            <p className="text-xs text-slate-500">
              {orderForm.orderType === 'Registration'
                ? 'Registration only. Switch to Admission to complete the order.'
                : 'Lumpsum + loans + subscriptions + credits must equal the final fee. Removing an entry that has received money is refused.'}
            </p>
          </div>
          {isRegistrationOrder(selectedOrder) && (
            <OrderStageSwitch
              value={orderForm.orderType}
              onChange={(orderType) => setOrderForm(prev => ({ ...prev, orderType }))}
              disabled={updatingOrder || loadingEditPayments}
            />
          )}
        </div>
        {loadingEditPayments ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-orange-400" />
            Loading payment sources…
          </div>
        ) : orderForm.orderType === 'Registration' ? (
          <RegistrationFields
            value={orderForm.registration}
            onChange={(registration) => setOrderForm(prev => ({ ...prev, registration }))}
            finalFee={calculateFinalFee()}
            disabled={updatingOrder}
            locked={!isAdminApprover && (selectedOrder?.registrationAmount || 0) > 0}
          />
        ) : (
          <PaymentSourcesEditor
            value={orderForm.payments}
            onChange={(payments) => {
              setOrderForm(prev => ({ ...prev, payments }));
              if (paymentServerErrors.length) setPaymentServerErrors([]);
            }}
            finalFee={calculateFinalFee()}
            loanPartners={loanPartners}
            loadingLoanPartners={loadingLoanPartners}
            disabled={updatingOrder}
            serverErrors={paymentServerErrors}
            // an admission that came from a registration keeps its registration amount frozen for everyone
            lockRegistration={!isAdminApprover || (selectedOrder?.orderType === 'Admission' && (selectedOrder?.registrationAmount || 0) > 0)}
            orderDate={orderForm.orderDate}
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Order Date</Label>
            <Input
              type="datetime-local"
              value={orderForm.orderDate}
              onChange={(e) => setOrderForm({ ...orderForm, orderDate: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Fee Deposit Date</Label>
            <Input
              type="datetime-local"
              value={orderForm.feeDepositDate}
              onChange={(e) => setOrderForm({ ...orderForm, feeDepositDate: e.target.value })}
              className="mt-1.5 rounded-xl border-slate-200"
            />
          </div>
        </div>

        <div className="mt-4">
          <Label className="text-xs font-semibold text-slate-500 uppercase">Order remark *</Label>
          <Textarea
            value={orderForm.remarks}
            onChange={(e) => setOrderForm({ ...orderForm, remarks: e.target.value })}
            rows={3}
            className="mt-1.5 rounded-xl border-slate-200"
          />
        </div>
      </div>
    </div>

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
      {!loadingEditPayments && getPaymentErrors().length > 0 && (
        <p className="mr-auto flex items-center gap-1 text-xs text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          {getPaymentErrors()[0]}
        </p>
      )}
      <Button variant="outline" onClick={() => setEditModalOpen(false)} disabled={updatingOrder} className="rounded-xl">
        Cancel
      </Button>
      <Button
        onClick={handleUpdateOrder}
        disabled={updatingOrder || loadingEditPayments || getPaymentErrors().length > 0}
        className="bg-orange-600 hover:bg-orange-700 rounded-xl"
      >
        {updatingOrder ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Updating...
          </>
        ) : isRegistrationOrder(selectedOrder) && orderForm.orderType === 'Admission' ? (
          'Complete Admission'
        ) : (
          'Update Order'
        )}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Payment Link Modal */}
{/* Payment Link Modal */}
<Dialog open={paymentModalOpen} onOpenChange={setPaymentModalOpen}>
  <DialogContent className="rounded-2xl max-w-md max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Generate Payment Link</DialogTitle>
      <DialogDescription>Create a payment link for this order</DialogDescription>
    </DialogHeader>

    {selectedOrder && (
      <div className="space-y-5">
        {/* Order Summary */}
        <div className="bg-slate-50 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase">Order Summary</p>
          <div className="text-sm text-slate-700 space-y-1">
            <p><span className="font-medium">Student:</span> {selectedOrder.studentName}</p>
            <p><span className="font-medium">Order ID:</span> <span className="font-mono text-xs">{selectedOrder._id}</span></p>
            <p><span className="font-medium">Payment Mode:</span> {getOrderModes(selectedOrder).join(', ')}</p>
            <p><span className="font-medium">Total Amount:</span> {formatCurrency(selectedOrder.finalFee)}</p>
            {paymentLinkFinancials && (
              <p><span className="font-medium">Received:</span> {formatCurrency(paymentLinkFinancials.revenue?.total || 0)}</p>
            )}
          </div>
        </div>

        {loadingPaymentLinkInfo ? (
          <div className="py-6 text-center text-sm text-slate-500">
            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-orange-400" />
            Loading balance…
          </div>
        ) : paymentLinkFinancials && !paymentLinkTarget ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Nothing to collect by payment link: no lumpsum balance and no unpaid credit on this order.
          </div>
        ) : (
          <>
            {/* What the link collects */}
            {paymentLinkFinancials && (
              <div>
                <Label className="text-xs font-semibold text-slate-500 uppercase">Collect for *</Label>
                <Select value={paymentLinkTargetValue} onValueChange={handlePaymentLinkTargetChange}>
                  <SelectTrigger className="mt-1.5 rounded-xl">
                    <SelectValue placeholder="Select what this link pays" />
                  </SelectTrigger>
                  <SelectContent>
                    {getLumpsumOutstanding(paymentLinkFinancials) > 0 && (
                      <SelectItem value="lumpsum">
                        Lumpsum balance · {formatCurrency(getLumpsumOutstanding(paymentLinkFinancials))}
                      </SelectItem>
                    )}
                    {paymentLinkFinancials.lumpsumPayments
                      .filter(e => !['Failed', 'Refunded'].includes(e.status) && getLumpsumOutstanding(paymentLinkFinancials, e._id) > 0)
                      .map((e, i) => (
                        <SelectItem key={e._id} value={`lumpsum:${e._id}`}>
                          Lumpsum #{i + 1} · {formatCurrency(getLumpsumOutstanding(paymentLinkFinancials, e._id))} due
                        </SelectItem>
                      ))}
                    {paymentLinkFinancials.credits
                      .filter(c => c.status !== 'Paid')
                      .map(c => (
                        <SelectItem key={c._id} value={`credit:${c._id}`}>
                          Credit · {formatCurrency(c.amount)} · due {formatDate(c.dueDate)}{c.status === 'Overdue' ? ' (overdue)' : ''}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Payment Amount Input */}
            <div>
              <Label htmlFor="paymentAmount" className="text-xs font-semibold text-slate-500 uppercase">
                Payment Amount *
              </Label>
              <Input
                id="paymentAmount"
                type="number"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(parseFloat(e.target.value) || 0)}
                placeholder="Enter amount"
                max={getMaxAmount()}
                min={1}
                step={1}
                disabled={paymentLinkTarget?.type === 'credit'}
                className="mt-1.5 rounded-xl border-slate-200"
              />
              <p className="text-xs text-slate-400 mt-1">
                {paymentLinkTarget?.type === 'credit'
                  ? 'A credit is collected in full; the amount must equal the credit amount.'
                  : `Max amount: ${formatCurrency(getMaxAmount())}`}
              </p>
            </div>
          </>
        )}
      </div>
    )}

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
      <Button
        variant="outline"
        onClick={() => {
          setPaymentModalOpen(false);
          setPaymentAmount(0);
          setPaymentType('UPI');
        }}
        disabled={paymentLoading}
        className="rounded-xl"
      >
        Cancel
      </Button>
      <Button
        onClick={handleCreatePaymentLink}
        disabled={paymentLoading || loadingPaymentLinkInfo || !paymentLinkTarget || paymentAmount <= 0 || paymentAmount > getMaxAmount() + 0.01}
        className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
      >
        {paymentLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4 mr-2" />
            Generate Link
          </>
        )}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            <Dialog open={paymentHistoryModalOpen} onOpenChange={setPaymentHistoryModalOpen}>
  <DialogContent className="rounded-2xl max-w-3xl max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Payment History</DialogTitle>
      <DialogDescription>
        {selectedOrder && `Payment transactions for order: ${selectedOrder._id}`}
      </DialogDescription>
    </DialogHeader>

    {loadingPayments ? (
      <div className="py-16 text-center">
        <Loader2 className="w-8 h-8 animate-spin mx-auto text-orange-400" />
        <p className="mt-3 text-slate-500">Loading payment history...</p>
      </div>
    ) : paymentHistory.length === 0 ? (
      <div className="py-16 text-center">
        <CreditCard className="w-12 h-12 mx-auto text-slate-300" />
        <h3 className="mt-3 text-base font-medium text-slate-700">No payments found</h3>
        <p className="text-sm text-slate-400">No payment transactions recorded for this order</p>
      </div>
    ) : (
      <div className="space-y-5 py-2">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border-0 shadow-sm rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Payments</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{paymentHistory.length}</p>
          </div>
          <div className="bg-white border-0 shadow-sm rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-500 uppercase">Total Amount Paid</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {formatCurrency(paymentHistory.reduce((sum, p) => sum + p.link_amount_paid, 0))}
            </p>
          </div>
          <div className="bg-white border-0 shadow-sm rounded-xl p-4">
            <p className="text-xs font-semibold text-slate-500 uppercase">Successful</p>
            <p className="text-2xl font-bold text-green-600 mt-1">
              {paymentHistory.filter(p => p.transaction_status === 'SUCCESS').length}
            </p>
          </div>
        </div>

        {/* Payments Table */}
        <div className="bg-white border-0 shadow-sm rounded-xl overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 border-b border-slate-100">
                <TableHead className="text-xs font-semibold text-slate-500 uppercase">Date</TableHead>
                <TableHead className="text-xs font-semibold text-slate-500 uppercase">Amount</TableHead>
                <TableHead className="text-xs font-semibold text-slate-500 uppercase">Transaction ID</TableHead>
                <TableHead className="text-xs font-semibold text-slate-500 uppercase">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paymentHistory.map((payment) => (
                <TableRow key={payment._id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors">
                  <TableCell className="whitespace-nowrap text-sm text-slate-600">
                    {formatDateTime(payment.event_time || payment.createdAt)}
                  </TableCell>
                  <TableCell className="text-sm text-slate-800">
                    {formatCurrency(payment.link_amount_paid)}
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs text-slate-600">
                      {payment.transaction_id}
                    </span>
                  </TableCell>
                  <TableCell>
                    {payment.transaction_status === 'SUCCESS' ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                        <CheckCircle2 className="w-3 h-3" />
                        Success
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                        <Clock className="w-3 h-3" />
                        {payment.transaction_status}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    )}

    <DialogFooter className="pt-4 border-t border-slate-100">
      <Button onClick={() => setPaymentHistoryModalOpen(false)} className="rounded-xl">
        Close
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Subscription Creation Modal */}
<Dialog open={subscriptionModalOpen} onOpenChange={setSubscriptionModalOpen}>
  <DialogContent className="rounded-2xl max-w-md max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Create Subscription</DialogTitle>
      <DialogDescription>
        Create the Cashfree subscription session for the approved order.
      </DialogDescription>
    </DialogHeader>

    {selectedOrder && (
      <div className="space-y-5">
        {/* Order Summary */}
        <div className="bg-slate-50 rounded-xl p-4 space-y-2">
          <p className="text-xs font-semibold text-slate-500 uppercase">Order Summary</p>
          <div className="text-sm text-slate-700 space-y-1">
            <p><span className="font-medium">Student:</span> {selectedOrder.studentName}</p>
            <p><span className="font-medium">Order ID:</span> <span className="font-mono text-xs">{selectedOrder._id}</span></p>
            <p><span className="font-medium">Payment Mode:</span> {getOrderModes(selectedOrder).join(', ')}</p>
            <p><span className="font-medium">Total Amount:</span> {formatCurrency(selectedOrder.finalFee)}</p>
          </div>
        </div>

        {/* Subscription plan of the order to link (an order can have several) */}
        {subscriptionEntries.length > 0 && (
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase">Subscription plan *</Label>
            <Select value={subscriptionEntryId} onValueChange={setSubscriptionEntryId}>
              <SelectTrigger className="mt-1.5 rounded-xl">
                <SelectValue placeholder="Select plan" />
              </SelectTrigger>
              <SelectContent>
                {subscriptionEntries.map((entry, i) => (
                  <SelectItem key={entry._id} value={entry._id}>
                    Plan #{i + 1} · {formatCurrency(entry.installmentAmount)} × {entry.numberOfInstallments}
                    {entry.cashfreeSubscriptionId ? ' · linked' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {/* Plan ID Input */}
        <div>
          <Label htmlFor="subscriptionPlanId" className="text-xs font-semibold text-slate-500 uppercase">
            Plan ID (optional)
          </Label>
          <Input
            id="subscriptionPlanId"
            value={subscriptionPlanId}
            onChange={(e) => setSubscriptionPlanId(e.target.value)}
            placeholder="Enter Cashfree plan ID"
            className="mt-1.5 rounded-xl border-slate-200"
          />
          <p className="text-xs text-slate-400 mt-1">
            Leave blank to create the subscription with only the order ID.
          </p>
        </div>
      </div>
    )}

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
      <Button
        variant="outline"
        onClick={() => setSubscriptionModalOpen(false)}
        disabled={subscriptionCreating}
        className="rounded-xl"
      >
        Cancel
      </Button>
      {selectedLinkedSubscription ? (
        <Button
          onClick={() => {
            setSubscriptionModalOpen(false);
            if (selectedOrder) openSubscriptionAuthModal(selectedOrder, selectedLinkedSubscription.cashfreeSubscriptionId!);
          }}
          className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
        >
          <ExternalLink className="mr-2 h-4 w-4" />
          Open Auth Link
        </Button>
      ) : (
      <Button
        onClick={handleCreateSubscription}
        disabled={subscriptionCreating || (subscriptionEntries.length > 1 && !subscriptionEntryId)}
        className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
      >
        {subscriptionCreating ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Creating...
          </>
        ) : (
          'Create Subscription'
        )}
      </Button>
      )}
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Subscription Auth Modal */}
<Dialog open={subscriptionAuthModalOpen} onOpenChange={setSubscriptionAuthModalOpen}>
  <DialogContent className="rounded-2xl max-w-xl max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Subscription Auth Link</DialogTitle>
      <DialogDescription>
        Generate the shareable Cashfree auth link for the created subscription session.
      </DialogDescription>
    </DialogHeader>

    <div className="space-y-5 py-2">
      {/* Subscription Session Summary */}
      <div className="bg-slate-50 rounded-xl p-4 space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase">Subscription Session</p>
        <div className="text-sm text-slate-700 space-y-1">
          <p><span className="font-medium">Student:</span> {selectedOrder?.studentName}</p>
          <p><span className="font-medium">Email:</span> {selectedOrder?.email}</p>
          <p><span className="font-medium">Phone:</span> {selectedOrder?.mobile}</p>
        </div>
      </div>

      {/* Auth Link Section */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Auth Link</Label>
        {subscriptionAuthUrl ? (
          <div className="mt-1.5 space-y-2">
            <div className="flex items-center gap-2">
              <Input
                value={subscriptionAuthUrl}
                readOnly
                className="font-mono text-sm rounded-xl border-slate-200 flex-1"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(subscriptionAuthUrl);
                  toast({
                    title: 'Copied!',
                    description: 'Subscription auth link copied to clipboard.',
                  });
                }}
                className="shrink-0 rounded-xl border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mr-2"
                >
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                Copy
              </Button>
            </div>
            <p className="text-xs text-slate-400">
              Link generated – copy or open to share the Cashfree subscription checkout.
            </p>
          </div>
        ) : (
          <div className="mt-1.5">
            <Button
              onClick={handleGenerateSubscriptionAuthLink}
              className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
            >
              Generate Auth Link
            </Button>
            <p className="text-xs text-slate-400 mt-1">
              Generate the link, then copy or open it to share the Cashfree subscription checkout.
            </p>
          </div>
        )}
      </div>
    </div>

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
      <Button
        variant="outline"
        onClick={() => setSubscriptionAuthModalOpen(false)}
        className="rounded-xl"
      >
        Close
      </Button>
      <Button
        onClick={() => {
          if (subscriptionAuthUrl) {
            window.open(subscriptionAuthUrl, '_blank');
          }
        }}
        disabled={!subscriptionAuthUrl}
        className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
      >
        <ExternalLink className="mr-2 h-4 w-4" />
        Open Auth Link
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Generated Link Modal */}
<Dialog open={generatedLinkModalOpen} onOpenChange={setGeneratedLinkModalOpen}>
  <DialogContent className="rounded-2xl max-w-xl max-h-[80vh] overflow-y-auto 
    [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
    
    <DialogHeader>
      <DialogTitle className="text-xl">Payment Link Generated</DialogTitle>
      <DialogDescription>
        Share this payment link with the student to complete the payment
      </DialogDescription>
    </DialogHeader>

    <div className="space-y-5 py-2">
      {/* Payment Summary */}
      <div className="bg-slate-50 rounded-xl p-4 space-y-2">
        <p className="text-xs font-semibold text-slate-500 uppercase">Payment Summary</p>
        <div className="text-sm text-slate-700 space-y-1">
          <p><span className="font-medium">Student:</span> {selectedOrder?.studentName}</p>
          <p><span className="font-medium">Amount:</span> {formatCurrency(paymentAmount)}</p>
          <p><span className="font-medium">Payment Mode:</span> {selectedOrder?.paymentMode}</p>
          <p><span className="font-medium">Order ID:</span> <span className="font-mono text-xs">{selectedOrder?._id}</span></p>
        </div>
      </div>

      {/* Payment Link Display */}
      <div>
        <Label className="text-xs font-semibold text-slate-500 uppercase">Payment Link</Label>
        <div className="mt-1.5 flex items-center gap-2">
          <Input
            value={generatedLink}
            readOnly
            className="font-mono text-sm rounded-xl border-slate-200 flex-1"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              navigator.clipboard.writeText(generatedLink);
              toast({
                title: "Copied!",
                description: "Payment link copied to clipboard",
              });
            }}
            className="shrink-0 rounded-xl border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mr-2"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            Copy
          </Button>
        </div>
        <p className="text-xs text-slate-400 mt-1">
          Share this link with the student to complete the payment
        </p>
      </div>
    </div>

    <DialogFooter className="pt-4 border-t border-slate-100 gap-2">
      <Button
        variant="outline"
        onClick={() => setGeneratedLinkModalOpen(false)}
        className="rounded-xl"
      >
        Close
      </Button>
      <Button
        onClick={() => {
          window.open(generatedLink, '_blank');
        }}
        className="bg-orange-600 hover:bg-orange-700 text-white rounded-xl"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mr-2"
        >
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
        Open Link
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

            {/* Payments & Credits (sources, credits, received revenue, audit log) */}
            <OrderFinancialsDialog
                open={!!financialsOrder}
                onOpenChange={(open) => { if (!open) setFinancialsOrder(null); }}
                orderId={financialsOrder?._id || null}
                studentName={financialsOrder?.studentName}
                permissions={permissions}
                loanPartners={loanPartners}
                loadingLoanPartners={loadingLoanPartners}
                onChanged={fetchOrders}
                onCollectViaLink={(target) => {
                    const order = financialsOrder;
                    setFinancialsOrder(null);
                    if (order) handlePaymentModal(order, target);
                }}
            />
        </div>
    );
}
