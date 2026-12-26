import { useState, useEffect, useCallback } from "react";
import { studentApplicationService } from "../../services/studentApplicationService";
import { Card, CardContent } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { Modal } from "../../components/ui/Modal";
import { EmptyState } from "../../components/ui/EmptyState";
import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell
} from "../../components/ui/Table";
import StudentApplicationDetailModal from "../../components/admin/StudentApplicationDetailModal";
import {
    ClipboardList,
    Search,
    Eye,
    CheckCircle2,
    XCircle,
    MailCheck,
    AlertCircle,
    Loader2,
    Mail,
    Phone,
    Calendar,
    BookOpen,
    Send,
    RefreshCw
} from "lucide-react";

const FILTER_TABS = [
    { key: "PENDING_APPROVAL", label: "Pending Approval" },
    { key: "APPROVED", label: "Approved" },
    { key: "REJECTED", label: "Rejected" }
];

const STATUS_BADGE = {
    PENDING_APPROVAL: { variant: "warning", label: "Pending Approval" },
    APPROVED: { variant: "success", label: "Approved" },
    REJECTED: { variant: "danger", label: "Rejected" }
};

const formatDate = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

const getAccountStatusLabel = (app) => {
    if (!app.accountCreated) return "Account setup pending";
    if (app.userId?.isActive) return "Account activated";
    if (app.activationEmailSent) return "Awaiting activation";
    return "Activation email failed";
};

const StudentApplications = () => {
    const [activeStatus, setActiveStatus] = useState("PENDING_APPROVAL");
    const [searchInput, setSearchInput] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");

    const [applications, setApplications] = useState([]);
    const [counts, setCounts] = useState({
        PENDING_APPROVAL: 0,
        APPROVED: 0,
        REJECTED: 0
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [warningMessage, setWarningMessage] = useState("");
    const [successMessage, setSuccessMessage] = useState("");
    const [actionLoadingId, setActionLoadingId] = useState(null);

    // Detail modal state
    const [detailModalOpen, setDetailModalOpen] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [selectedApplication, setSelectedApplication] = useState(null);

    // Approve / Reject modal state
    const [actionModal, setActionModal] = useState({
        isOpen: false,
        type: null, // 'approve' | 'reject'
        application: null
    });
    const [rejectionReason, setRejectionReason] = useState("");
    const [rejectionError, setRejectionError] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Debounce search query
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
        }, 300);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const fetchApplications = useCallback(async (status, search) => {
        setLoading(true);
        setError("");
        try {
            const response = await studentApplicationService.getAll({ status, search });
            setApplications(response.data?.data || []);
            if (response.data?.counts) {
                setCounts(response.data.counts);
            }
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Failed to load student applications. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const response = await studentApplicationService.getAll({
                    status: activeStatus,
                    search: debouncedSearch
                });
                if (!active) return;
                setApplications(response.data?.data || []);
                if (response.data?.counts) {
                    setCounts(response.data.counts);
                }
                setError("");
            } catch (err) {
                if (!active) return;
                setError(
                    err.response?.data?.message ||
                        "Failed to load student applications. Please try again."
                );
            } finally {
                if (active) setLoading(false);
            }
        };
        load();
        return () => {
            active = false;
        };
    }, [activeStatus, debouncedSearch]);

    const handleTabChange = (statusKey) => {
        if (statusKey === activeStatus) return;
        setLoading(true);
        setActiveStatus(statusKey);
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
    };

    const handleOpenDetail = async (application) => {
        setDetailModalOpen(true);
        setDetailLoading(true);
        setSelectedApplication(null);
        setError("");
        try {
            const response = await studentApplicationService.getById(application._id);
            setSelectedApplication(response.data?.data || application);
        } catch (err) {
            setSelectedApplication(application);
            setError(
                err.response?.data?.message || "Failed to load full application details."
            );
        } finally {
            setDetailLoading(false);
        }
    };

    const openApproveModal = (application) => {
        setDetailModalOpen(false);
        setActionModal({ isOpen: true, type: "approve", application });
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
    };

    const openRejectModal = (application) => {
        setDetailModalOpen(false);
        setRejectionReason("");
        setRejectionError("");
        setActionModal({ isOpen: true, type: "reject", application });
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
    };

    const closeActionModal = () => {
        if (submitting) return;
        setActionModal({ isOpen: false, type: null, application: null });
        setRejectionReason("");
        setRejectionError("");
    };

    const handleConfirmAction = async (e) => {
        if (e) e.preventDefault();
        if (submitting || !actionModal.application) return;

        const { type, application } = actionModal;

        if (type === "reject") {
            const trimmed = rejectionReason.trim();
            if (!trimmed) {
                setRejectionError("Please provide a rejection reason.");
                return;
            }
            if (trimmed.length < 3) {
                setRejectionError("Rejection reason must be at least 3 characters.");
                return;
            }
            if (trimmed.length > 500) {
                setRejectionError("Rejection reason cannot exceed 500 characters.");
                return;
            }
        }

        setSubmitting(true);
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
        setRejectionError("");

        try {
            if (type === "approve") {
                const res = await studentApplicationService.approve(application._id);
                if (res.data?.activationEmailSent === false) {
                    setWarningMessage(
                        res.data?.message ||
                            `Application for ${application.fullName} was approved and the account was created, but the activation email failed to send. Use "Resend Activation" to retry.`
                    );
                } else {
                    setSuccessMessage(
                        res.data?.message ||
                            `Application for ${application.fullName} approved, account created, and activation email sent.`
                    );
                }
            } else {
                const res = await studentApplicationService.reject(
                    application._id,
                    rejectionReason.trim()
                );
                setSuccessMessage(
                    res.data?.message ||
                        `Application for ${application.fullName} has been rejected.`
                );
            }

            setActionModal({ isOpen: false, type: null, application: null });
            setRejectionReason("");
            await fetchApplications(activeStatus, debouncedSearch);
        } catch (err) {
            const msg =
                err.response?.data?.message ||
                `Failed to ${type} application. Please try again.`;
            if (type === "reject" && err.response?.status === 400) {
                setRejectionError(msg);
            } else {
                setError(msg);
                setActionModal({ isOpen: false, type: null, application: null });
                await fetchApplications(activeStatus, debouncedSearch);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const handleResendActivation = async (application) => {
        if (actionLoadingId) return;
        setActionLoadingId(application._id);
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
        setDetailModalOpen(false);
        try {
            const res = await studentApplicationService.resendActivation(application._id);
            setSuccessMessage(
                res.data?.message || `Activation email sent to ${application.email}.`
            );
            await fetchApplications(activeStatus, debouncedSearch);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Failed to resend activation email. Please try again."
            );
            await fetchApplications(activeStatus, debouncedSearch);
        } finally {
            setActionLoadingId(null);
        }
    };

    const handleRetryAccountSetup = async (application) => {
        if (actionLoadingId) return;
        setActionLoadingId(application._id);
        setError("");
        setWarningMessage("");
        setSuccessMessage("");
        setDetailModalOpen(false);
        try {
            const res = await studentApplicationService.retryAccountSetup(application._id);
            if (res.data?.activationEmailSent === false) {
                setWarningMessage(
                    res.data?.message ||
                        "Student account created, but activation email could not be sent."
                );
            } else {
                setSuccessMessage(
                    res.data?.message ||
                        `Student account created and activation email sent to ${application.email}.`
                );
            }
            await fetchApplications(activeStatus, debouncedSearch);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Failed to retry student account setup. Please try again."
            );
            await fetchApplications(activeStatus, debouncedSearch);
        } finally {
            setActionLoadingId(null);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
                        Student Applications
                    </h1>
                    <p className="text-sm text-neutral-500 mt-1">
                        Review email-verified student registration applications and account activation
                    </p>
                </div>
            </div>

            {/* Alerts */}
            {error && (
                <div
                    role="alert"
                    className="flex gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-red-600 text-sm"
                >
                    <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {warningMessage && (
                <div className="flex gap-3 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-amber-900 text-sm">
                    <AlertCircle className="h-5 w-5 mt-0.5 shrink-0 text-amber-600" />
                    <span>{warningMessage}</span>
                </div>
            )}

            {successMessage && (
                <div className="flex gap-3 rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-emerald-700 text-sm">
                    <CheckCircle2 className="h-5 w-5 mt-0.5 shrink-0" />
                    <span>{successMessage}</span>
                </div>
            )}

            {/* Filter tabs & search */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="inline-flex flex-wrap gap-1.5 rounded-2xl bg-white border border-neutral-200/70 p-1.5">
                    {FILTER_TABS.map((tab) => {
                        const isActive = activeStatus === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => handleTabChange(tab.key)}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                                    isActive
                                        ? "bg-[#ffdb5c] text-neutral-900 shadow-sm"
                                        : "text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50"
                                }`}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={`inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-xs font-semibold ${
                                        isActive
                                            ? "bg-neutral-900 text-white"
                                            : "bg-neutral-100 text-neutral-600"
                                    }`}
                                >
                                    {counts[tab.key] ?? 0}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="relative w-full lg:w-80">
                    <Search className="absolute left-3.5 top-3 h-4 w-4 text-neutral-400 pointer-events-none" />
                    <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search by student name or email..."
                        className="w-full h-10 bg-white border border-neutral-200 rounded-full pl-10 pr-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.04] focus:border-neutral-400 transition-all"
                    />
                </div>
            </div>

            {/* Content */}
            {loading ? (
                <div className="flex h-[45vh] items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-[#ffdb5c]" />
                </div>
            ) : applications.length === 0 ? (
                <Card className="border-dashed">
                    <EmptyState
                        icon={ClipboardList}
                        title={
                            debouncedSearch
                                ? "No matching applications"
                                : activeStatus === "PENDING_APPROVAL"
                                    ? "No pending applications"
                                    : activeStatus === "APPROVED"
                                        ? "No approved applications yet"
                                        : "No rejected applications"
                        }
                        description={
                            debouncedSearch
                                ? `No ${activeStatus.toLowerCase().replace("_", " ")} applications match "${debouncedSearch}".`
                                : activeStatus === "PENDING_APPROVAL"
                                    ? "All email-verified student applications have been reviewed."
                                    : "Applications with this status will appear here."
                        }
                    />
                </Card>
            ) : (
                <>
                    {/* Desktop table */}
                    <div className="hidden md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Student</TableHead>
                                    <TableHead>Mobile</TableHead>
                                    <TableHead>Program</TableHead>
                                    <TableHead>Submitted</TableHead>
                                    <TableHead>Email</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {applications.map((app) => {
                                    const badge = STATUS_BADGE[app.status] || {
                                        variant: "default",
                                        label: app.status
                                    };
                                    const canReview =
                                        app.status === "PENDING_APPROVAL" && app.emailVerified;
                                    const isApproved = app.status === "APPROVED";
                                    const isActivated = Boolean(app.userId?.isActive);
                                    const canResend =
                                        isApproved && app.accountCreated && !isActivated;
                                    const canRetrySetup = isApproved && !app.accountCreated;
                                    const isRowBusy = actionLoadingId === app._id;

                                    return (
                                        <TableRow key={app._id}>
                                            <TableCell>
                                                <div>
                                                    <p className="font-medium text-neutral-900">
                                                        {app.fullName}
                                                    </p>
                                                    <p className="text-xs text-neutral-500">
                                                        {app.email}
                                                    </p>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-neutral-700 whitespace-nowrap">
                                                {app.mobileNumber}
                                            </TableCell>
                                            <TableCell className="text-neutral-800 font-medium">
                                                {app.programId?.name || "—"}
                                            </TableCell>
                                            <TableCell className="text-neutral-600 whitespace-nowrap">
                                                {formatDate(app.createdAt)}
                                            </TableCell>
                                            <TableCell>
                                                {app.emailVerified ? (
                                                    <Badge variant="success" className="gap-1">
                                                        <MailCheck className="h-3.5 w-3.5" />
                                                        Verified
                                                    </Badge>
                                                ) : (
                                                    <Badge variant="warning">Unverified</Badge>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-col items-start gap-1">
                                                    <Badge variant={badge.variant}>
                                                        {badge.label}
                                                    </Badge>
                                                    {isApproved && (
                                                        <span className="text-[11px] text-neutral-500">
                                                            {getAccountStatusLabel(app)}
                                                        </span>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center justify-end gap-2">
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        onClick={() => handleOpenDetail(app)}
                                                    >
                                                        <Eye className="h-3.5 w-3.5 mr-1" />
                                                        View
                                                    </Button>
                                                    {canRetrySetup && (
                                                        <Button
                                                            size="sm"
                                                            className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                                                            disabled={isRowBusy}
                                                            onClick={() =>
                                                                handleRetryAccountSetup(app)
                                                            }
                                                        >
                                                            <RefreshCw
                                                                className={`h-3.5 w-3.5 mr-1 ${isRowBusy ? "animate-spin" : ""}`}
                                                            />
                                                            Retry Setup
                                                        </Button>
                                                    )}
                                                    {canResend && (
                                                        <Button
                                                            variant="secondary"
                                                            size="sm"
                                                            disabled={isRowBusy}
                                                            onClick={() =>
                                                                handleResendActivation(app)
                                                            }
                                                        >
                                                            <Send className="h-3.5 w-3.5 mr-1" />
                                                            {isRowBusy
                                                                ? "Sending..."
                                                                : "Resend Activation"}
                                                        </Button>
                                                    )}
                                                    {canReview && (
                                                        <>
                                                            <Button
                                                                size="sm"
                                                                className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                                                                onClick={() => openApproveModal(app)}
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                                                Approve
                                                            </Button>
                                                            <Button
                                                                variant="danger"
                                                                size="sm"
                                                                onClick={() => openRejectModal(app)}
                                                            >
                                                                <XCircle className="h-3.5 w-3.5 mr-1" />
                                                                Reject
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Mobile cards */}
                    <div className="grid grid-cols-1 gap-4 md:hidden">
                        {applications.map((app) => {
                            const badge = STATUS_BADGE[app.status] || {
                                variant: "default",
                                label: app.status
                            };
                            const canReview =
                                app.status === "PENDING_APPROVAL" && app.emailVerified;
                            const isApproved = app.status === "APPROVED";
                            const isActivated = Boolean(app.userId?.isActive);
                            const canResend =
                                isApproved && app.accountCreated && !isActivated;
                            const canRetrySetup = isApproved && !app.accountCreated;
                            const isRowBusy = actionLoadingId === app._id;

                            return (
                                <Card key={app._id} className="rounded-2xl">
                                    <CardContent className="p-5 space-y-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h3 className="font-semibold text-neutral-900 truncate">
                                                    {app.fullName}
                                                </h3>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                    <Badge variant={badge.variant}>
                                                        {badge.label}
                                                    </Badge>
                                                    {app.emailVerified && (
                                                        <Badge variant="success" className="gap-1">
                                                            <MailCheck className="h-3 w-3" />
                                                            Verified
                                                        </Badge>
                                                    )}
                                                </div>
                                                {isApproved && (
                                                    <p className="text-[11px] text-neutral-500 mt-1">
                                                        {getAccountStatusLabel(app)}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="space-y-2 text-xs text-neutral-600">
                                            <div className="flex items-center gap-2">
                                                <Mail className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                                                <span className="truncate">{app.email}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Phone className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                                                <span>{app.mobileNumber}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <BookOpen className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                                                <span>{app.programId?.name || "—"}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
                                                <span>Submitted {formatDate(app.createdAt)}</span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-100">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                className="flex-1"
                                                onClick={() => handleOpenDetail(app)}
                                            >
                                                <Eye className="h-3.5 w-3.5 mr-1" />
                                                View
                                            </Button>
                                            {canRetrySetup && (
                                                <Button
                                                    size="sm"
                                                    className="flex-1 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                                                    disabled={isRowBusy}
                                                    onClick={() => handleRetryAccountSetup(app)}
                                                >
                                                    Retry Setup
                                                </Button>
                                            )}
                                            {canResend && (
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    className="flex-1"
                                                    disabled={isRowBusy}
                                                    onClick={() => handleResendActivation(app)}
                                                >
                                                    {isRowBusy ? "Sending..." : "Resend Activation"}
                                                </Button>
                                            )}
                                            {canReview && (
                                                <>
                                                    <Button
                                                        size="sm"
                                                        className="flex-1 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                                                        onClick={() => openApproveModal(app)}
                                                    >
                                                        Approve
                                                    </Button>
                                                    <Button
                                                        variant="danger"
                                                        size="sm"
                                                        className="flex-1"
                                                        onClick={() => openRejectModal(app)}
                                                    >
                                                        Reject
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Detail Modal */}
            <StudentApplicationDetailModal
                isOpen={detailModalOpen}
                onClose={() => setDetailModalOpen(false)}
                application={selectedApplication}
                loading={detailLoading}
                onApproveClick={openApproveModal}
                onRejectClick={openRejectModal}
                onResendActivation={handleResendActivation}
                onRetryAccountSetup={handleRetryAccountSetup}
                actionLoadingId={actionLoadingId}
            />

            {/* Approve / Reject Confirmation Modal */}
            <Modal
                isOpen={actionModal.isOpen}
                onClose={closeActionModal}
                title={
                    actionModal.type === "approve"
                        ? "Approve Student Application"
                        : "Reject Student Application"
                }
                className="mx-4 rounded-2xl"
            >
                {actionModal.type === "approve" ? (
                    <div className="space-y-5 py-1">
                        <p className="text-sm text-neutral-600 leading-relaxed">
                            Are you sure you want to approve the student application for{" "}
                            <strong className="text-neutral-900">
                                {actionModal.application?.fullName}
                            </strong>{" "}
                            ({actionModal.application?.programId?.name || "Program"})?
                        </p>
                        <div className="rounded-xl bg-amber-50/80 border border-amber-200/70 p-3 text-xs text-amber-900">
                            Approving this application will create an inactive student account,
                            permanent student profile, and Program enrollment in a single
                            transaction, then email a 30-minute activation link to set their
                            password.
                        </div>
                        <div className="flex justify-end gap-3">
                            <Button
                                variant="secondary"
                                onClick={closeActionModal}
                                disabled={submitting}
                            >
                                Cancel
                            </Button>
                            <Button
                                className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                                onClick={handleConfirmAction}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                        Approving...
                                    </>
                                ) : (
                                    "Confirm Approval"
                                )}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleConfirmAction} className="space-y-4 py-1">
                        <p className="text-sm text-neutral-600">
                            Please provide a reason for rejecting{" "}
                            <strong className="text-neutral-900">
                                {actionModal.application?.fullName}
                            </strong>
                            &apos;s application.
                        </p>
                        <div>
                            <label
                                htmlFor="rejectionReason"
                                className="block text-xs font-medium text-neutral-600 mb-1.5"
                            >
                                Rejection Reason <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                id="rejectionReason"
                                rows={4}
                                maxLength={500}
                                value={rejectionReason}
                                onChange={(e) => {
                                    setRejectionReason(e.target.value);
                                    if (rejectionError) setRejectionError("");
                                }}
                                placeholder="e.g., Incomplete documents, ineligible program, etc."
                                className={`w-full rounded-xl border p-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 transition-all ${
                                    rejectionError
                                        ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                                        : "border-neutral-200 focus:border-neutral-400 focus:ring-neutral-900/[0.04]"
                                }`}
                            />
                            <div className="flex items-center justify-between mt-1 text-xs">
                                {rejectionError ? (
                                    <span className="text-red-600">{rejectionError}</span>
                                ) : (
                                    <span className="text-neutral-400">Minimum 3 characters</span>
                                )}
                                <span className="text-neutral-400">
                                    {rejectionReason.length}/500
                                </span>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-1">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={closeActionModal}
                                disabled={submitting}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="danger" disabled={submitting}>
                                {submitting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                                        Rejecting...
                                    </>
                                ) : (
                                    "Confirm Rejection"
                                )}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
};

export default StudentApplications;
