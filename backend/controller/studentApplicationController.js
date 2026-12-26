import mongoose from "mongoose";
import StudentApplication from "../models/StudentApplication.js";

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
            .populate("reviewedBy", "name email");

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
 * Admin-only atomic approval of a verified PENDING_APPROVAL application.
 * Does NOT create User, Student, or Enrollment records (deferred to Phase 5).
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
        const reviewerId = req.user._id;

        const updated = await StudentApplication.findOneAndUpdate(
            {
                _id: id,
                status: "PENDING_APPROVAL",
                emailVerified: true
            },
            {
                $set: {
                    status: "APPROVED",
                    reviewedBy: reviewerId,
                    reviewedAt: new Date(),
                    rejectionReason: null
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
            message: "Student application approved successfully.",
            data: updated
        });
    } catch (error) {
        console.error("Approve Student Application Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to approve student application. Please try again later."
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
    rejectStudentApplication
};
