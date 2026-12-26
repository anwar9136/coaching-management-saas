import { Modal } from "../ui/Modal";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import {
    CheckCircle2,
    XCircle,
    MailCheck,
    User,
    Users,
    GraduationCap,
    Clock,
    AlertCircle,
    Send,
    RefreshCw
} from "lucide-react";

const STATUS_BADGE = {
    PENDING_APPROVAL: { variant: "warning", label: "Pending Approval" },
    APPROVED: { variant: "success", label: "Approved" },
    REJECTED: { variant: "danger", label: "Rejected" },
    PENDING_VERIFICATION: { variant: "default", label: "Pending Verification" },
    EXPIRED: { variant: "default", label: "Expired" }
};

const GENDER_LABEL = {
    MALE: "Male",
    FEMALE: "Female",
    OTHER: "Other",
    PREFER_NOT_TO_SAY: "Prefer not to say"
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

const formatDateTime = (value) => {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const DetailItem = ({ label, value, fullWidth = false }) => (
    <div className={fullWidth ? "sm:col-span-2" : ""}>
        <p className="text-xs font-medium text-neutral-400">{label}</p>
        <p className="text-sm text-neutral-900 mt-0.5 break-words">{value || "—"}</p>
    </div>
);

const SectionHeading = ({ icon: Icon, title }) => (
    <div className="flex items-center gap-2 pb-2 border-b border-neutral-100">
        <Icon className="h-4 w-4 text-neutral-500" />
        <h3 className="text-sm font-semibold text-neutral-900">{title}</h3>
    </div>
);

const StudentApplicationDetailModal = ({
    isOpen,
    onClose,
    application,
    loading,
    onApproveClick,
    onRejectClick,
    onResendActivation,
    onRetryAccountSetup,
    actionLoadingId
}) => {
    const statusInfo = application
        ? STATUS_BADGE[application.status] || { variant: "default", label: application.status }
        : null;
    const canReview =
        application &&
        application.status === "PENDING_APPROVAL" &&
        application.emailVerified === true;
    const isApproved = application && application.status === "APPROVED";
    const isActivated = Boolean(application?.userId?.isActive);
    const canResendActivation =
        isApproved && application.accountCreated && !isActivated;
    const canRetrySetup = isApproved && !application.accountCreated;
    const isBusy = application && actionLoadingId === application._id;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Student Application Details"
            className="max-w-2xl mx-4 max-h-[88vh] flex flex-col p-0 overflow-hidden rounded-2xl"
        >
            <div className="px-6 pb-6 overflow-y-auto flex-1 space-y-6">
                {loading || !application ? (
                    <div className="flex h-48 items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-neutral-200 border-t-[#ffdb5c]" />
                    </div>
                ) : (
                    <>
                        {/* Top status summary */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-neutral-50 border border-neutral-200/70 p-4">
                            <div>
                                <p className="text-base font-semibold text-neutral-900">
                                    {application.fullName}
                                </p>
                                <p className="text-xs text-neutral-500 mt-0.5">
                                    Submitted on {formatDateTime(application.createdAt)}
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {application.emailVerified ? (
                                    <Badge variant="success" className="gap-1">
                                        <MailCheck className="h-3.5 w-3.5" />
                                        Email Verified
                                    </Badge>
                                ) : (
                                    <Badge variant="warning" className="gap-1">
                                        <Clock className="h-3.5 w-3.5" />
                                        Unverified
                                    </Badge>
                                )}
                                <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                            </div>
                        </div>

                        {/* Student information */}
                        <section className="space-y-3">
                            <SectionHeading icon={User} title="Student Information" />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <DetailItem label="Full Name" value={application.fullName} />
                                <DetailItem label="Email Address" value={application.email} />
                                <DetailItem label="Mobile Number" value={application.mobileNumber} />
                                <DetailItem
                                    label="Date of Birth"
                                    value={formatDate(application.dateOfBirth)}
                                />
                                <DetailItem
                                    label="Gender"
                                    value={
                                        application.gender
                                            ? GENDER_LABEL[application.gender] || application.gender
                                            : "Not specified"
                                    }
                                />
                                <DetailItem label="Pincode" value={application.pincode} />
                                <DetailItem label="City" value={application.city} />
                                <DetailItem label="State" value={application.state} />
                                <DetailItem
                                    label="Address"
                                    value={application.address}
                                    fullWidth
                                />
                            </div>
                        </section>

                        {/* Guardian information */}
                        <section className="space-y-3">
                            <SectionHeading icon={Users} title="Guardian Information" />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <DetailItem label="Guardian Name" value={application.guardianName} />
                                <DetailItem
                                    label="Relationship"
                                    value={application.guardianRelationship}
                                />
                                {(application.fatherName || application.fatherMobile) && (
                                    <>
                                        <DetailItem
                                            label="Father's Name"
                                            value={application.fatherName}
                                        />
                                        <DetailItem
                                            label="Father's Mobile"
                                            value={application.fatherMobile}
                                        />
                                    </>
                                )}
                                {(application.motherName || application.motherMobile) && (
                                    <>
                                        <DetailItem
                                            label="Mother's Name"
                                            value={application.motherName}
                                        />
                                        <DetailItem
                                            label="Mother's Mobile"
                                            value={application.motherMobile}
                                        />
                                    </>
                                )}
                            </div>
                        </section>

                        {/* Academic information */}
                        <section className="space-y-3">
                            <SectionHeading icon={GraduationCap} title="Academic Information" />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <DetailItem
                                    label="Selected Program"
                                    value={application.programId?.name || "—"}
                                />
                                <DetailItem
                                    label="Application Date"
                                    value={formatDate(application.createdAt)}
                                />
                                <DetailItem
                                    label="Email Verification Status"
                                    value={application.emailVerified ? "Verified" : "Not Verified"}
                                />
                                {application.previousQualification && (
                                    <DetailItem
                                        label="Previous Qualification"
                                        value={application.previousQualification}
                                    />
                                )}
                                {application.schoolOrCollege && (
                                    <DetailItem
                                        label="School / College"
                                        value={application.schoolOrCollege}
                                    />
                                )}
                                {application.currentClass && (
                                    <DetailItem
                                        label="Current Class / Year"
                                        value={application.currentClass}
                                    />
                                )}
                            </div>
                        </section>

                        {/* Review metadata (for already reviewed applications) */}
                        {(application.status === "APPROVED" || application.status === "REJECTED") && (
                            <section className="space-y-3">
                                <SectionHeading
                                    icon={application.status === "APPROVED" ? CheckCircle2 : AlertCircle}
                                    title="Review Summary"
                                />
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <DetailItem
                                        label="Reviewed By"
                                        value={
                                            application.reviewedBy
                                                ? `${application.reviewedBy.name} (${application.reviewedBy.email})`
                                                : "—"
                                        }
                                    />
                                    <DetailItem
                                        label="Reviewed At"
                                        value={formatDateTime(application.reviewedAt)}
                                    />
                                    {application.status === "APPROVED" && (
                                        <>
                                            <DetailItem
                                                label="Account Creation"
                                                value={
                                                    application.accountCreated
                                                        ? "Created"
                                                        : "Pending / Failed"
                                                }
                                            />
                                            <DetailItem
                                                label="Account Activation"
                                                value={
                                                    !application.accountCreated
                                                        ? "—"
                                                        : isActivated
                                                            ? "Activated"
                                                            : "Awaiting Student Activation"
                                                }
                                            />
                                            <DetailItem
                                                label="Activation Email"
                                                value={
                                                    application.activationEmailSent
                                                        ? `Sent (${formatDateTime(application.activationEmailSentAt)})`
                                                        : "Not Sent / Failed"
                                                }
                                                fullWidth
                                            />
                                            {!application.activationEmailSent &&
                                                application.activationEmailError && (
                                                    <div className="sm:col-span-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                                                        <strong>Last email error:</strong>{" "}
                                                        {application.activationEmailError}
                                                    </div>
                                                )}
                                        </>
                                    )}
                                    {application.status === "REJECTED" && (
                                        <div className="sm:col-span-2 rounded-xl bg-red-50 border border-red-100 p-3.5">
                                            <p className="text-xs font-medium text-red-700">
                                                Rejection Reason
                                            </p>
                                            <p className="text-sm text-red-900 mt-1 whitespace-pre-wrap">
                                                {application.rejectionReason || "—"}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>

            {/* Footer actions */}
            <div className="border-t border-neutral-100 bg-neutral-50/80 px-6 py-4 flex flex-wrap items-center justify-end gap-3">
                <Button variant="secondary" onClick={onClose}>
                    Close
                </Button>
                {canRetrySetup && onRetryAccountSetup && (
                    <Button
                        className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                        onClick={() => onRetryAccountSetup(application)}
                        disabled={isBusy}
                    >
                        <RefreshCw className={`h-4 w-4 mr-1.5 ${isBusy ? "animate-spin" : ""}`} />
                        {isBusy ? "Creating..." : "Retry Account Setup"}
                    </Button>
                )}
                {canResendActivation && onResendActivation && (
                    <Button
                        className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                        onClick={() => onResendActivation(application)}
                        disabled={isBusy}
                    >
                        <Send className="h-4 w-4 mr-1.5" />
                        {isBusy ? "Sending..." : "Resend Activation Email"}
                    </Button>
                )}
                {canReview && (
                    <>
                        <Button
                            variant="danger"
                            onClick={() => onRejectClick(application)}
                        >
                            <XCircle className="h-4 w-4 mr-1.5" />
                            Reject
                        </Button>
                        <Button
                            className="bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0"
                            onClick={() => onApproveClick(application)}
                        >
                            <CheckCircle2 className="h-4 w-4 mr-1.5" />
                            Approve
                        </Button>
                    </>
                )}
            </div>
        </Modal>
    );
};

export default StudentApplicationDetailModal;
