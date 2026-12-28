// const url = "http://localhost:3000"
// VITE_API_URL (e.g. http://localhost:3000) points a local dev run at a local backend;
// builds without it keep using the live server.
const url = import.meta.env.VITE_API_URL || "https://crm.upskillab.in"
const ApiConfig = {
  url,
  login:`${url}/users/login`,
  logout:`${url}/users/Logout`,
  forgetPassword:`${url}/users/forget-password`,
  varify_otp:`${url}/users/verify-otp`,
  reset_password:`${url}/users/reset-password`,


  userStats:`${url}/lead-stats`,
  uploadImage: `${url}/profile-upload/image`,
  getAllUser:`${url}/users`,
  getAllProfile:`${url}/users/profile`,
  getMySeniors:`${url}/users/seniors/me`,
  getUserSeniors:(userId:string)=>`${url}/users/seniors/${userId}`,
  getLastActivities:`${url}/users/last-activities`,
  getUserByDepartmentId:(departmentId:string)=>`${url}/profiles/department/${departmentId}`,
  getUserBydepId:(depId:string)=>`${url}/users/${depId}`,
  getAllRoles:`${url}/roles`,
  getAllDepartments:`${url}/departments`,
  getAllStages:`${url}/lead-stages`,
  getAllPools:`${url}/pool`,
  addNewEmp:`${url}/users/register`,
  updateUser:(userId:string)=>`${url}/users/user/${userId}`,
  addNewRole:`${url}/roles`,
  addNewDepartments:`${url}/departments`,
  addNewPool:`${url}/pool`,
  addNewStage:`${url}/lead-stages`,
  updateStage:(id:string)=>`${url}/lead-stages/${id}`,
  updatePool:(id:string)=>`${url}/pool/${id}`,
  updateDepartments:(departmentId:string)=>`${url}/departments/${departmentId}`,
  updateRole:(roleId:string)=>`${url}/roles/${roleId}`,
  updateStatus:(id:string)=>`${url}/users/${id}/status`,
  togglePoolActive:(id:string)=>`${url}/pool/toggle/${id}`,
  blockUser:(id:string)=>`${url}/users/${id}/toggle-block`,
  profileGen:(id:string)=>`${url}/users/${id}/toggle-dashboard`,
  // Payroll (Phase 1: salary rules, CTC structures, revisions)
  payrollSettings:`${url}/payroll/settings`,
  payrollPreview:`${url}/payroll/structures/preview`,
  payrollEmployees:`${url}/payroll/employees`,
  payrollEmployee:(id:string)=>`${url}/payroll/employees/${id}`,
  payrollStructures:`${url}/payroll/structures`,
  payrollStructure:(id:string)=>`${url}/payroll/structures/${id}`,
  payrollApproveStructure:(id:string)=>`${url}/payroll/structures/${id}/approve`,
  payrollCancelStructure:(id:string)=>`${url}/payroll/structures/${id}/cancel`,
  payrollRevisions:`${url}/payroll/revisions`,
  // Lead filters
  suggestSourceCampaigns:`${url}/leads/source-campaigns/suggest`,
  // Employee onboarding (staff)
  getOnboarding:(id:string)=>`${url}/users/${id}/onboarding`,
  generateOnboardingLink:(id:string)=>`${url}/users/${id}/onboarding/link`,
  revokeOnboardingLink:(id:string)=>`${url}/users/${id}/onboarding/revoke`,
  approveOnboarding:(id:string)=>`${url}/users/${id}/onboarding/approve`,
  requestOnboardingChanges:(id:string)=>`${url}/users/${id}/onboarding/request-changes`,
  // Employee onboarding (public, token based)
  publicOnboarding:(token:string)=>`${url}/onboarding/${token}`,
  publicOnboardingUpload:(token:string)=>`${url}/onboarding/${token}/upload`,
  getAllLeads:`${url}/leads`,
  createNewLead:`${url}/leads`,
  updateLead:(leadid:string)=>`${url}/leads/${leadid}`,
  changeStatusLead:(leadid:string)=>`${url}/leads/${leadid}/status`,
  changeStageLead:(leadid:string)=>`${url}/leads/${leadid}/stage`,
  leadHistory:(leadid:string)=>`${url}/lead-history/${leadid}`,
  assignLead:`${url}/leads/lead/assign`,
  poolChange:`${url}/leads/pool/assign`,
  assignLeadToDepartment:`${url}/leads/lead/assign-department`,
  leaddoublicateFinder:`${url}/leads/leaddoublicate/duplicates`,
  leadmerge:`${url}/leads/leaddoublicate/merge`,

  getAllLevels: `${url}/level`,       // GET all levels
addNewLevel: `${url}/level`,  
  levelUpdate:(levelId:string)=>`${url}/level/${levelId}`,
  CallLog:`${url}/call-logs/users`,
  LeadInteractionLog:`${url}/interaction-logs/users`,
  createInteractionLog:`${url}/interaction-logs`,
  getLeadSchedules:`${url}/lead-schedules`,

  MeetingLog:`${url}/meeting-logs`,
  getMeetingLog:`${url}/meeting-logs/with-feedbacks`,
  addMettingFeedback:`${url}/meeting-logs/feeback`,
  instantnotify:(leadId:number)=>`${url}/lead-schedules/${leadId}`,

  getcallLogReview:(callId:string)=> `${url}/call-logs/callLogReview/${callId}`,
  // notifications

  getFollowUp:`${url}/lead-schedules`,
  markFollowUp:(scheduleId:string)=>`${url}/lead-schedules/${scheduleId}/complete`,
  
  notification:`${url}/notifications`,
  notificationUnreadCount:`${url}/notifications/unread-count`,
  readNotification:(id)=>`${url}/notifications/${id}/read`,
  readAllNotification:`${url}/notifications/read-all`,


  // order management
  Order:`${url}/order`,
  getOrderById:(orderId:string)=>`${url}/order/${orderId}`,
  updateOrder:(orderId:string)=>`${url}/order/${orderId}`,
  toggleOrder:(orderId:string)=>`${url}/order/approve/${orderId}`,
  managerApproveOrder:(orderId:string)=>`${url}/order/manager-approve/${orderId}`,
  // Upskillab LMS link of an approved order (admin)
  orderLmsSend:(orderId:string)=>`${url}/order/${orderId}/lms`,
  orderLmsSync:(orderId:string)=>`${url}/order/${orderId}/lms/sync`,
  orderLmsStatus:(orderId:string)=>`${url}/order/${orderId}/lms/status`,
  // Existing order of a student (registration to complete / admission already made)
  orderLookupStudent:`${url}/order/lookup/student`,
  // Registration -> Admission (create permission)
  convertOrderToAdmission:(orderId:string)=>`${url}/order/${orderId}/admission`,
  // Team-wise order report vs monthly revenue target
  orderTargetReport:`${url}/order/report/target-achievement`,
  // Orders behind a number of the order report
  orderTargetReportOrders:`${url}/order/report/target-achievement/orders`,
  orderInvoice:(orderId:string)=>`${url}/order/${orderId}/invoice`,
  // Order workflow (MOM 2026-12-19): punch for team/company, pending orders, approvals
  orderPunchOptions:`${url}/order/workflow/punch-options`,
  myPendingOrderTasks:`${url}/order/workflow/pending-tasks/mine`,
  pendingOrderTasks:`${url}/order/workflow/pending-tasks`,
  cancelPendingOrderTask:(taskId:string)=>`${url}/order/workflow/pending-tasks/${taskId}/cancel`,
  myOrderApprovals:`${url}/order/workflow/approvals/mine`,
  orderApprovals:`${url}/order/workflow/approvals`,
  rejectOrder:(orderId:string)=>`${url}/order/reject/${orderId}`,
  sendBackOrder:(orderId:string)=>`${url}/order/send-back/${orderId}`,
  // order payments v2 (multiple sources + credits)
  getOrderFinancials:(orderId:string)=>`${url}/order/${orderId}/financials`,
  updateOrderFinancials:(orderId:string)=>`${url}/order/${orderId}/financials`,
  markCreditPaid:(orderId:string, creditId:string)=>`${url}/order/${orderId}/credits/${creditId}/pay`,
  revertCreditPayment:(orderId:string, creditId:string)=>`${url}/order/${orderId}/credits/${creditId}/revert`,
  pendingCreditsReport:`${url}/order/report/pending-credits`,
  pendingCreditNotificationRuns:`${url}/order/report/pending-credits/notifications`,
  runPendingCreditNotifications:`${url}/order/report/pending-credits/notifications/run`,

  // enrolled leads (students imported from Upskillab)
  enrolledLeads:`${url}/enrolled-leads`,
  enrolledLeadsWhatsapp:`${url}/enrolled-leads/whatsapp`,
  enrolledLeadsEmail:`${url}/enrolled-leads/email`,
  enrolledLeadsEmailSenders:`${url}/enrolled-leads/email/senders`,
  enrolledLeadsEmailCampaigns:`${url}/enrolled-leads/email/campaigns`,
  enrolledLeadsEmailCampaign:(id:string)=>`${url}/enrolled-leads/email/campaigns/${id}`,
  enrolledLeadsEmailCampaignCancel:(id:string)=>`${url}/enrolled-leads/email/campaigns/${id}/cancel`,
  enrolledLeadsMeta:`${url}/enrolled-leads/meta`,
  enrolledLead:(id:string)=>`${url}/enrolled-leads/${id}`,
  enrolledLeadActivity:(id:string)=>`${url}/enrolled-leads/${id}/activity`,
  enrolledLeadsAssign:`${url}/enrolled-leads/assign`,
  enrolledLeadsBulkStage:`${url}/enrolled-leads/stage`,
  enrolledLeadsSync:`${url}/enrolled-leads/sync`,
  enrolledLeadsSyncRuns:`${url}/enrolled-leads/sync/runs`,
  enrolledStageReportOptions:`${url}/enrolled-leads/report/stage-options`,
  enrolledStageReport:`${url}/enrolled-leads/report/stages`,
  enrolledStageReportStudents:`${url}/enrolled-leads/report/stages/students`,
  enrolledLeadStages:`${url}/enrolled-leads/stages`,
  enrolledLeadStage:(id:string)=>`${url}/enrolled-leads/stages/${id}`,
  enrolledCourses:`${url}/enrolled-leads/courses`,
  enrolledBatches:`${url}/enrolled-leads/batches`,
  enrolledLeadCall:(id:string)=>`${url}/enrolled-leads/${id}/call`,
  enrolledLeadCalls:(id:string)=>`${url}/enrolled-leads/${id}/calls`,
  enrolledPendingCalls:`${url}/enrolled-leads/calls/pending`,
  enrolledCallFeedback:(callId:string)=>`${url}/enrolled-leads/calls/${callId}/feedback`,

  getLoanPartners:`${url}/loan-partner`,
  createLoanPartners:`${url}/loan-partner`,
  updateLoanPartners:(loanPartnerId:string)=>`${url}/loan-partner/${loanPartnerId}`,
  toggleLoanPartners:(loanPartnerId:string)=>`${url}/loan-partner/toggle/${loanPartnerId}`,
  createPaymentLink:`${url}/payment/create-link`,
  leadPaymentLink:`${url}/payment/leadPayment-link`,
  getPaymentHistory:`${url}/payment`,
  getPaymentbyOrderId:(orderId:string)=>`${url}/payment/by-order-id/${orderId}`,
  createSubscription:`${url}/subscription/create`,
  razorpaySubscriptions:(orderId:string)=>`${url}/razorpay/subscriptions/${orderId}`,
  subscriptionReportPayments:`${url}/razorpay/report/payments`,
  installmentPaymentLink:(subscriptionDocId:string, installmentNo:number)=>`${url}/razorpay/installment-link/${subscriptionDocId}/${installmentNo}`,
  subscriptionReportSubscriptions:`${url}/razorpay/report/subscriptions`,
  getSubscriptionByOrderId:(orderId:string)=>`${url}/subscription/${orderId}`,
  getLoanHistory:`${url}/order/loan/loan-emi`,
  sendLoanReminder:(emiId:string)=>`${url}/order/loan/reminder/${emiId}`,
  updateLoanStatus:(emiId:string)=>`${url}/order/loan/loan-emi/${emiId}`,

  stageSummery:`${url}/leads/report/stage-summary`,
  allEmpStages:`${url}/leads/report/all-employees-stages`,
  getHarericydetailStages:(employeeId:string)=>`${url}/leads/employee-team/${employeeId}`,
  getDetailofEmpStage:(employeeId:string)=>`${url}/leads/employee-stage-leads/${employeeId}`,
  stateWiseReport:`${url}/leads/report/state-wise`,
  stateWiseEmployeeReport:`${url}/leads/report/state-wise-employee`,
  stateWiseEmployeeReportTeam:`${url}/leads/report/state-wise-employee/team`,
  poolWiseStages:`${url}/leads/report/pool-wise-data`,
  poolWiseStagesleads:`${url}/leads/report/pool-wise-leads`,
  employeePoolRevenueReport:`${url}/order/report/employee-pool-revenue`,
  employeePoolRevenueReportteam:`${url}/order/report/employee-pool-revenue/team`,
  employeePoolUtilizationReport:`${url}/order/report/employee-pool-utilization`,
  employeePoolUtilizationReportTeam:`${url}/order/report/employee-pool-utilization/team`,
  employeeStageleads:`${url}/order/report/employee-stage-leads`,
  consultantPerforment:`${url}/order/report/consultant-performance`,
  consultantPerformentTeam:`${url}/order/report/consultant-performance/team`,
  consultantPerformentDetail:`${url}/order/report/consultant-performance/details`,
  employeePoolDailyUtilizationReport:`${url}/call-logs/report/employee-pool-daily-utilization`,
  employeePoolDailyUtilizationReportCalls:`${url}/call-logs/report/employee-pool-daily-utilization/calls`,
  employeePoolDailyUtilizationReportTeam:`${url}/call-logs/report/employee-pool-daily-utilization/team`,
  employeeSalarySheetReport:`${url}/attendance/report/salary-sheet`,
  getTargetReport:`${url}/targets/report`,
  getRevenueTargetReport:`${url}/targets/revenue-report`,
  userActivitySummary:`${url}/reports/user-activity-summary`,
  getTargetMy:`${url}/targets/me`,
  getTargetCompareMy:`${url}/targets/compare/me`,
  getTargetByUser:(userId:string)=>`${url}/targets/user/${userId}`,
  createTarget:`${url}/targets`,
  createTargetsBulk:`${url}/targets/bulk`,
  copyTargets:`${url}/targets/copy`,
  updateTarget:(id:string)=>`${url}/targets/${id}`,
  sourcecampaignstagesummary:`${url}/leads/report/source-campaign-stage-summary`,
  sourcecampaignwiseleadrevenue:`${url}/order/report/source-campaign-wise-lead-revenue`,
  sourceCampaignWiseLeadRevenueReport:`${url}/order/report/source-campaign-wise-lead-revenue`,
  getSourceCampaigns:`${url}/source-campaigns`,
  createSourceCampaign:`${url}/source-campaigns`,
  getSourceCampaignById:(id:string)=>`${url}/source-campaigns/${id}`,
  updateSourceCampaign:(id:string)=>`${url}/source-campaigns/${id}`,
  toggleSourceCampaign:(id:string)=>`${url}/source-campaigns/${id}/toggle`,
  
  getSourceCampaignComparisonReport:`${url}/source-campaigns/report/comparison`,
  getPublicSourceCampaign:(id:string)=>`${url}/source-campaigns/public/${id}`,
  submitPublicSourceLead:(id:string)=>`${url}/source-campaigns/public/${id}/lead`,

  // IVR section
  getMynumbers:`${url}/IVR/myNumbers`,
  createIVRUser:`${url}/users/IVR`,
  ivrNumberSetting:`${url}/IVR/number-setting`,
  ivrApplyNumberAll:`${url}/IVR/apply-number-all`,
  callToLead:`${url}/IVR/click-to-call`,
  updateCallLog:`${url}/IVR/submit-call-log`,


  // HR work
  getUserLogs:`${url}/user-logs`,
  getUserLogsByUserId:(userId:string)=>`${url}/user-logs/user/${userId}`, 
  getUserActivity:(userId:string)=>`${url}/user-activities/user/${userId}`,
  createTask:`${url}/tasks`,
  getTasks:`${url}/tasks`,
  getMyTasks:`${url}/tasks/me`,
  getMyTaskById:(taskId:string)=>`${url}/tasks/me/${taskId}`,
  getTaskById:(taskId:string)=>`${url}/tasks/${taskId}`,
  updateTask:(taskId:string)=>`${url}/tasks/${taskId}`,
  updateTaskStatus:(taskId:string)=>`${url}/tasks/${taskId}/status`,
  updateMyTaskStatus:(taskId:string)=>`${url}/tasks/me/${taskId}/status`,
  deleteTask:(taskId:string)=>`${url}/tasks/${taskId}`,

  // announcement
  createAnnouncement:`${url}/announcements`,
  getAnnouncements:`${url}/announcements`,
  getMyAnnouncements:`${url}/announcements/me`,
  getMyAnnouncementById:(announcementId:string)=>`${url}/announcements/me/${announcementId}`,
  getAnnouncementsByUserId:(userId:string)=>`${url}/announcements/user/${userId}`,
  getAnnouncementById:(announcementId:string)=>`${url}/announcements/${announcementId}`,
  deleteAnnouncement:(announcementId:string)=>`${url}/announcements/${announcementId}`,

  // performance-warnings
  createWarning:`${url}/performance-warnings`,
  getWarnings:`${url}/performance-warnings`,
  getMyWarnings:`${url}/performance-warnings/bd/me`,
  getMyWarningById:(warningId:string)=>`${url}/performance-warnings/me/${warningId}`,
  getWarningById:(warningId:string)=>`${url}/performance-warnings/${warningId}`,
  updateWarning:(warningId:string)=>`${url}/performance-warnings/${warningId}`,

  // KRA
  getKRA:`${url}/kra`,
  getKRAByRole:(roleId:string)=>`${url}/kra/role/${roleId}`,
  getKRACompare:(userId:string, roleId?: string, date?: string) => {
    const params = new URLSearchParams();
    params.set('userId', userId);
    if (roleId) params.set('roleId', roleId);
    if (date) params.set('date', date);
    return `${url}/kra/compare?${params.toString()}`;
  },
  upsertKRA:`${url}/kra`,
  updateKRA:(kraId:string)=>`${url}/kra/${kraId}`,
  deleteKRA:(kraId:string)=>`${url}/kra/${kraId}`,

  // leave
  createLeave:`${url}/leaves`,
  getLeaves:`${url}/leaves/me`,
  leavePolicies:`${url}/leaves/policies`,
  getLeavePolicyByRole:(roleId:string)=>`${url}/leaves/policies/role/${roleId}`,
  leavePolicyById:(policyId:string)=>`${url}/leaves/policies/${policyId}`,
  
  getMyLeaveSummary:`${url}/leave-balances/me/summary`,
  getMyLeaves:`${url}/leave-balances/me`,
  myLeavesbalHistory:`${url}/leave-balances/me/history`,
  
  getMyLeaveById:(leaveId:string)=>`${url}/leaves/me/${leaveId}`,
  updateMyLeave:(leaveId:string)=>`${url}/leaves/me/${leaveId}`,
  cancelMyLeave:(leaveId:string)=>`${url}/leaves/me/${leaveId}/cancel`,
  // Revoke Leave: a day of an approved leave the employee came to work
  revokeMyLeave:(leaveId:string)=>`${url}/leaves/me/${leaveId}/revoke`,
  leaveRevocations:`${url}/leaves/revocations`,
  decideLeaveRevocation:(leaveId:string, revocationId:string)=>`${url}/leaves/${leaveId}/revocations/${revocationId}/decision`,
  getLeaveRequests:`${url}/leaves/requests`,
  leaveRequestsAccess:`${url}/leaves/requests-access`,
  getLeaveRequestById:(leaveId:string)=>`${url}/leaves/requests/${leaveId}`,
  decideLeave:(leaveId:string)=>`${url}/leaves/${leaveId}/decision`,

  // PCAT
  getOngoingPcatExam:'https://api.upskillab.com/pcat/exams/ongoing/exam',
  registerPcatUser:'https://api.upskillab.com/pcat-users/register',
  registerPcatBackend:(leadId:number|string)=>`${url}/leads/${leadId}/pcat-register`,

  // attendance
  markAttendance:`${url}/attendance/mark`,
  getAttendance:`${url}/attendance`,
  getAttendanceByUserId:(userId:string)=>`${url}/attendance/user/${userId}`,
  getAttendanceByDate:(date:string)=>`${url}/attendance/date/${date}`,

  holiday:`${url}/holiday`,
  changeHoliday:(id:string)=>`${url}/holiday/${id}`,
  changeattendenceStatus:(id:string)=>`${url}/attendance/${id}/change-status`,
  myattendence:`${url}/attendance/me`,
  bulkStageChange: `${url}/leads/bulkStage/change`,
  attendenceRecheck:(id:string)=>`${url}/attendance/recheck/${id}`,
  // attendance requests (admin / HR review) + calendar
  attendanceRequests:`${url}/attendance/recheck`,
  reviewAttendanceRequest:(requestId:string)=>`${url}/attendance/recheck/${requestId}/review`,
  attendanceCalendar:`${url}/attendance/calendar`,
  attendanceCalendarOverview:`${url}/attendance/calendar/overview`,
  attendanceCalendarDay:`${url}/attendance/calendar/day`,

  // Dashboard
  revenueGraph:`${url}/order/report/monthly-revenue-graph`,
  // Whatsapp part

  bulkWhatsappSend: `${url}/campaigns/bulk-whatsapp`,
  getWhatsappTemplates: `${url}/whatsapp/templates`,
  getCompaignlogs:(compaignId:any)=>`${url}/campaigns/${compaignId}/logs`,
  getCompaigns:`${url}/campaigns`,
};

export default ApiConfig;
