import mongoose from "mongoose";
import StudentApplication from "../models/StudentApplication.js";
import {
    approveAndProvisionStudent,
    resendStudentActivationEmail,
    ProvisioningError
} from "../services/studentAccountService.js";

const ALLOWED_FILTER_STATUSES = ["PENDING_APPROVAL", "APPROVED", "REJECTED"];

// Escape regex special characters to prevent regex injection / ReDoS from search input
const escapeRegex = (value = "") =>
    String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SAFE_PROJECTION = "-courseId -__v";

const buildStatusFailureResponse = async (id, res) => {
    const existing = await StudentApplication.findById(id).select("status emailVerified");
    if (!existing) {
        return res.status(404).json({
            success: false,
            message: "Student application not found."
        });
    }

    if (!existing.emailVerified || existing.status === "PENDING_VERIFICATION") {
        return res.status(400).json({
            success: false,
            code: "EMAIL_NOT_VERIFIED",
            message: "Cannot review an application whose email address has not been verified."
        });
    }

    if (existing.status === "APPROVED") {
        return res.status(409).json({
            success: false,
            code: "ALREADY_APPROVED",
            message: "This application has already been approved."
        });
    }

    if (existing.status === "REJECTED") {
        return res.status(409).json({
            success: false,
            code: "ALREADY_REJECTED",
            message: "This application has already been rejected."
        });
    }

    if (existing.status === "EXPIRED") {
        return res.status(409).json({
            success: false,
            code: "APPLICATION_EXPIRED",
            message: "This application has expired and cannot be reviewed."
        });
    }

    return res.status(409).json({
        success: false,
        code: "INVALID_STATUS_TRANSITION",
        message: "This application is no longer awaiting approval."
    });
};

/**
 * GET /api/student-applications
 * Admin-only listing of student applications with status filtering and search.
 * Defaults to verified applications awaiting approval (PENDING_APPROVAL + emailVerified: true).
 */
export const getStudentApplications = async (req, res) => {
    try {
        const rawStatus = typeof req.query?.status === "string" ? req.query.status.trim() : "";
        const rawSearch = typeof req.query?.search === "string" ? req.query.search.trim() : "";

        const status = rawStatus || "PENDING_APPROVAL";
        if (!ALLOWED_FILTER_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status filter. Allowed values: ${ALLOWED_FILTER_STATUSES.join(", ")}.`
            });
        }

        const filter = { status };
        // Ensure only email-verified applications ever appear in the pending approval queue
        if (status === "PENDING_APPROVAL") {
            filter.emailVerified = true;
        }

        if (rawSearch) {
            const safePattern = new RegExp(escapeRegex(rawSearch), "i");
            filter.$or = [{ fullName: safePattern }, { email: safePattern }];
        }

        const [applications, pendingCount, approvedCount, rejectedCount] = await Promise.all([
            StudentApplication.find(filter)
                .select(SAFE_PROJECTION)
                .populate("programId", "name description")
                .populate("reviewedBy", "name email")
                .populate("userId", "isActive emailVerified role")
                .sort({ createdAt: -1 }),
            StudentApplication.countDocuments({ status: "PENDING_APPROVAL", emailVerified: true }),
            StudentApplication.countDocuments({ status: "APPROVED" }),
            StudentApplication.countDocuments({ status: "REJECTED" })
        ]);

        return res.status(200).json({
            success: true,
            count: applications.length,
            counts: {
                PENDING_APPROVAL: pendingCount,
                APPROVED: approvedCount,
                REJECTED: rejectedCount
            },
            data: applications
        });
    } catch (error) {
        console.error("Get Student Applications Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to load student applications. Please try again later."
        });
    }
};

/**
 * GET /api/student-applications/:id
 * Admin-only detail view for a single student application.
 */
export const getStudentApplicationById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        const application = await StudentApplication.findById(id)
            .select(SAFE_PROJECTION)
            .populate("programId", "name description")
            .populate("reviewedBy", "name email")
            .populate("userId", "isActive emailVerified role");

        if (!application) {
            return res.status(404).json({
                success: false,
                message: "Student application not found."
            });
        }

        return res.status(200).json({
            success: true,
            data: application
        });
    } catch (error) {
        console.error("Get Student Application Detail Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to load student application details. Please try again later."
        });
    }
};

/**
 * PATCH /api/student-applications/:id/approve
 * Admin-only transactional approval of a verified PENDING_APPROVAL application.
 * Creates User (inactive, no password), Student, and Program Enrollment atomically,
 * then sends the activation link email (without rolling back account creation on email failure).
 */
export const approveStudentApplication = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        // Always derive reviewer identity from authenticated admin session, never req.body
        const result = await approveAndProvisionStudent({
            applicationId: id,
            adminUserId: req.user._id,
            allowApproveTransition: true
        });

        const message = result.activationEmailSent
            ? "Student application approved, account created, and activation email sent successfully."
            : "Student application approved and student account created, but the activation email could not be sent. You can retry sending it from the approved applications list.";

        return res.status(200).json({
            success: true,
            message,
            accountCreated: result.accountCreated,
            activationEmailSent: result.activationEmailSent,
            activationEmailError: result.activationEmailError,
            data: result.application
        });
    } catch (error) {
        if (error instanceof ProvisioningError) {
            return res.status(error.statusCode).json({
                success: false,
                code: error.code,
                message: error.message
            });
        }
        console.error("Approve Student Application Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to approve student application. Please try again later."
        });
    }
};

/**
 * POST /api/student-applications/:id/resend-activation
 * Admin-only retry/resend of the student password activation email.
 * Never creates duplicate User, Student, or Enrollment records.
 */
export const resendActivationEmail = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        const result = await resendStudentActivationEmail({ applicationId: id });

        return res.status(200).json({
            success: true,
            message: "Activation email sent successfully.",
            activationEmailSent: result.activationEmailSent,
            data: result.application
        });
    } catch (error) {
        if (error instanceof ProvisioningError) {
            return res.status(error.statusCode).json({
                success: false,
                code: error.code,
                message: error.message
            });
        }
        console.error("Resend Activation Email Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to resend activation email. Please try again later."
        });
    }
};

/**
 * POST /api/student-applications/:id/retry-account-setup
 * Admin-only safe retry if an APPROVED application does not yet have User/Student/Enrollment created.
 */
export const retryAccountSetup = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        const result = await approveAndProvisionStudent({
            applicationId: id,
            adminUserId: req.user._id,
            allowApproveTransition: false
        });

        const message = result.activationEmailSent
            ? "Student account created and activation email sent successfully."
            : "Student account created, but the activation email could not be sent. You can retry sending it.";

        return res.status(200).json({
            success: true,
            message,
            accountCreated: result.accountCreated,
            activationEmailSent: result.activationEmailSent,
            activationEmailError: result.activationEmailError,
            data: result.application
        });
    } catch (error) {
        if (error instanceof ProvisioningError) {
            return res.status(error.statusCode).json({
                success: false,
                code: error.code,
                message: error.message
            });
        }
        console.error("Retry Account Setup Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to complete student account setup. Please try again later."
        });
    }
};

/**
 * PATCH /api/student-applications/:id/reject
 * Admin-only atomic rejection of a verified PENDING_APPROVAL application with required reason.
 */
export const rejectStudentApplication = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid application ID."
            });
        }

        const rawReason = req.body?.rejectionReason;
        const rejectionReason = typeof rawReason === "string" ? rawReason.trim() : "";

        if (!rejectionReason) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is required."
            });
        }

        if (rejectionReason.length < 3) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason must be at least 3 characters."
            });
        }

        if (rejectionReason.length > 500) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason cannot exceed 500 characters."
            });
        }

        // Always derive reviewer identity from authenticated admin session, never req.body
        const reviewerId = req.user._id;

        const updated = await StudentApplication.findOneAndUpdate(
            {
                _id: id,
                status: "PENDING_APPROVAL",
                emailVerified: true
            },
            {
                $set: {
                    status: "REJECTED",
                    reviewedBy: reviewerId,
                    reviewedAt: new Date(),
                    rejectionReason
                }
            },
            { returnDocument: "after", runValidators: true }
        )
            .select(SAFE_PROJECTION)
            .populate("programId", "name description")
            .populate("reviewedBy", "name email");

        if (!updated) {
            return buildStatusFailureResponse(id, res);
        }

        return res.status(200).json({
            success: true,
            message: "Student application rejected successfully.",
            data: updated
        });
    } catch (error) {
        console.error("Reject Student Application Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to reject student application. Please try again later."
        });
    }
};

export default {
    getStudentApplications,
    getStudentApplicationById,
    approveStudentApplication,
    rejectStudentApplication,
    resendActivationEmail,
    retryAccountSetup
};
