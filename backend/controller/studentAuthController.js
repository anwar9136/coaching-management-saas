import mongoose from "mongoose";
import User from "../models/User.js";
import Program from "../models/Program.js";
import Course from "../models/Course.js";
import StudentApplication from "../models/StudentApplication.js";
import AccountActivationToken from "../models/AccountActivationToken.js";
import { createOTP, verifyOTP, resendOTP, OtpError } from "../services/otpService.js";
import {
    hashActivationToken,
    invalidateUserActivationTokens
} from "../services/activationTokenService.js";

const STUDENT_REGISTRATION_PURPOSE = "STUDENT_REGISTRATION";

const normalizeEmail = (email = "") => String(email).trim().toLowerCase();

const handleOtpError = (res, error) => {
    if (error instanceof OtpError) {
        return res.status(error.statusCode).json({
            success: false,
            code: error.code,
            message: error.message,
            ...(error.retryAfterSeconds !== undefined
                ? { retryAfterSeconds: error.retryAfterSeconds }
                : {}),
            ...(error.attemptsRemaining !== undefined
                ? { attemptsRemaining: error.attemptsRemaining }
                : {})
        });
    }

    if (error?.name === "ValidationError") {
        return res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: Object.values(error.errors).map((e) => ({
                field: e.path,
                message: e.message
            }))
        });
    }

    if (error?.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "A pending or active application already exists for this email address."
        });
    }

    console.error("Student Auth OTP Error:", error?.message || error);
    return res.status(500).json({
        success: false,
        message: "Server error. Please try again later."
    });
};

// Explicit allowlist prevents clients from injecting emailVerified, status, reviewedBy, etc.
const pickApplicationFields = (body) => {
    const allowed = [
        "fullName",
        "email",
        "mobileNumber",
        "dateOfBirth",
        "gender",
        "address",
        "city",
        "state",
        "pincode",
        "guardianName",
        "guardianRelationship",
        "fatherName",
        "fatherMobile",
        "motherName",
        "motherMobile",
        "previousQualification",
        "schoolOrCollege",
        "currentClass",
        "programId"
    ];

    const data = {};
    for (const key of allowed) {
        if (body[key] !== undefined && body[key] !== "") {
            data[key] = body[key];
        }
    }
    if (data.email) {
        data.email = normalizeEmail(data.email);
    }
    return data;
};

/**
 * POST /api/student-auth/send-otp
 * Validates student registration payload, stages StudentApplication as PENDING_VERIFICATION,
 * and sends a 6-digit STUDENT_REGISTRATION OTP via Resend.
 */
export const sendStudentOtp = async (req, res) => {
    try {
        const applicationData = pickApplicationFields(req.body || {});
        const { email, programId } = applicationData;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required."
            });
        }

        if (!mongoose.Types.ObjectId.isValid(programId)) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid program."
            });
        }

        // Reject if a User account already exists for this email
        const existingUser = await User.findOne({ email }).select("_id");
        if (existingUser) {
            return res.status(409).json({
                success: false,
                code: "EMAIL_EXISTS",
                message: "An account with this email address already exists."
            });
        }

        // Reject if an already-verified or approved application exists for this email
        const blockingApp = await StudentApplication.findOne({
            email,
            status: { $in: ["PENDING_APPROVAL", "APPROVED"] }
        }).select("_id status");

        if (blockingApp) {
            const msg =
                blockingApp.status === "APPROVED"
                    ? "Your student application for this email has already been approved."
                    : "A verified student application for this email is already pending admin approval.";
            return res.status(409).json({
                success: false,
                code: "DUPLICATE_APPLICATION",
                message: msg
            });
        }

        // Validate Program existence (students enroll in a Program, not an individual Course)
        const program = await Program.findById(programId).select("_id");

        if (!program) {
            return res.status(404).json({
                success: false,
                message: "Selected program does not exist."
            });
        }

        // Validate application schema BEFORE triggering email delivery
        const existingStaged = await StudentApplication.findOne({
            email,
            status: "PENDING_VERIFICATION"
        });

        let candidateApp;
        if (existingStaged) {
            Object.assign(existingStaged, applicationData, {
                emailVerified: false,
                status: "PENDING_VERIFICATION",
                reviewedBy: null,
                reviewedAt: null,
                rejectionReason: null
            });
            await existingStaged.validate();
            candidateApp = existingStaged;
        } else {
            candidateApp = new StudentApplication({
                ...applicationData,
                emailVerified: false,
                status: "PENDING_VERIFICATION"
            });
            await candidateApp.validate();
        }

        // Send OTP first so failed email delivery does not persist an unverified record
        const otpMeta = await createOTP({
            email,
            purpose: STUDENT_REGISTRATION_PURPOSE,
            recipientName: candidateApp.fullName
        });

        await candidateApp.save();

        return res.status(200).json({
            success: true,
            message: "Verification code sent to your email address.",
            data: {
                applicationId: candidateApp._id,
                email: otpMeta.email,
                expiresAt: otpMeta.expiresAt,
                expiresInSeconds: otpMeta.expiresInSeconds,
                cooldownSeconds: otpMeta.cooldownSeconds
            }
        });
    } catch (error) {
        return handleOtpError(res, error);
    }
};

/**
 * POST /api/student-auth/verify-otp
 * Verifies the STUDENT_REGISTRATION OTP and atomically transitions the
 * staged StudentApplication to PENDING_APPROVAL with emailVerified=true.
 * Does NOT create User/Student accounts or issue a JWT.
 */
export const verifyStudentOtp = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        const otp = req.body?.otp;

        if (!email || !otp) {
            return res.status(400).json({
                success: false,
                message: "Email and 6-digit verification code are required."
            });
        }

        const stagedApp = await StudentApplication.findOne({
            email,
            status: "PENDING_VERIFICATION"
        }).select("_id email status");

        if (!stagedApp) {
            return res.status(404).json({
                success: false,
                code: "APPLICATION_NOT_FOUND",
                message: "No pending student registration found for this email address."
            });
        }

        await verifyOTP({
            email,
            purpose: STUDENT_REGISTRATION_PURPOSE,
            otp
        });

        const updatedApp = await StudentApplication.findOneAndUpdate(
            { _id: stagedApp._id, status: "PENDING_VERIFICATION" },
            {
                $set: {
                    emailVerified: true,
                    status: "PENDING_APPROVAL"
                }
            },
            { returnDocument: "after" }
        ).select("_id email status emailVerified");

        if (!updatedApp) {
            return res.status(409).json({
                success: false,
                code: "APPLICATION_ALREADY_VERIFIED",
                message: "This application has already been verified."
            });
        }

        return res.status(200).json({
            success: true,
            message:
                "Your email has been verified successfully. Your student application is now pending admin approval.",
            data: {
                applicationId: updatedApp._id,
                email: updatedApp.email,
                status: updatedApp.status,
                emailVerified: updatedApp.emailVerified
            }
        });
    } catch (error) {
        return handleOtpError(res, error);
    }
};

/**
 * POST /api/student-auth/resend-otp
 * Resends a fresh STUDENT_REGISTRATION OTP (60s cooldown, invalidates previous active OTP).
 */
export const resendStudentOtp = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required."
            });
        }

        const stagedApp = await StudentApplication.findOne({
            email,
            status: "PENDING_VERIFICATION"
        }).select("_id fullName email");

        if (!stagedApp) {
            return res.status(404).json({
                success: false,
                code: "APPLICATION_NOT_FOUND",
                message: "No pending student registration found for this email address."
            });
        }

        const otpMeta = await resendOTP({
            email,
            purpose: STUDENT_REGISTRATION_PURPOSE,
            recipientName: stagedApp.fullName
        });

        return res.status(200).json({
            success: true,
            message: "A new verification code has been sent to your email address.",
            data: {
                email: otpMeta.email,
                expiresAt: otpMeta.expiresAt,
                expiresInSeconds: otpMeta.expiresInSeconds,
                cooldownSeconds: otpMeta.cooldownSeconds
            }
        });
    } catch (error) {
        return handleOtpError(res, error);
    }
};

/**
 * GET /api/student-auth/programs
 * Public read-only catalog of available programs for student self-registration.
 * Keeps existing /api/programs routes strictly protected.
 */
export const getPublicPrograms = async (_req, res) => {
    try {
        const programs = await Program.find()
            .select("_id name description")
            .sort({ name: 1 });

        return res.status(200).json({
            success: true,
            count: programs.length,
            data: programs
        });
    } catch (error) {
        console.error("Public Programs Fetch Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to load programs. Please try again later."
        });
    }
};

/**
 * GET /api/student-auth/courses
 * Public read-only catalog of available courses (optionally filtered by programId).
 * Keeps existing /api/courses routes strictly protected.
 */
export const getPublicCourses = async (req, res) => {
    try {
        const filter = {};
        const { programId } = req.query;

        if (programId !== undefined && programId !== "") {
            if (!mongoose.Types.ObjectId.isValid(programId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid program ID."
                });
            }
            filter.programId = programId;
        }

        const courses = await Course.find(filter)
            .select("_id name level description programId")
            .populate("programId", "name")
            .sort({ name: 1 });

        return res.status(200).json({
            success: true,
            count: courses.length,
            data: courses
        });
    } catch (error) {
        console.error("Public Courses Fetch Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to load courses. Please try again later."
        });
    }
};

/**
 * POST /api/student-auth/activate-account
 * Activates a student account using the one-time activation token and sets their password.
 * NEVER accepts userId, email, or role from the client — resolves the account strictly from the token.
 * Does NOT auto-login or issue a JWT.
 */
export const activateStudentAccount = async (req, res) => {
    try {
        const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
        const password = typeof req.body?.password === "string" ? req.body.password : "";
        const confirmPassword =
            req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : undefined;

        if (!rawToken) {
            return res.status(400).json({
                success: false,
                code: "TOKEN_REQUIRED",
                message: "Activation token is required."
            });
        }

        if (!password || password.length < 6) {
            return res.status(400).json({
                success: false,
                code: "INVALID_PASSWORD",
                message: "Password must be at least 6 characters long."
            });
        }

        if (confirmPassword !== undefined && password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                code: "PASSWORD_MISMATCH",
                message: "Passwords do not match."
            });
        }

        const tokenHash = hashActivationToken(rawToken);
        const now = new Date();

        const tokenDoc = await AccountActivationToken.findOne({ tokenHash }).select("+tokenHash");
        if (!tokenDoc) {
            return res.status(400).json({
                success: false,
                code: "INVALID_TOKEN",
                message:
                    "This activation link is invalid. Please check the link or contact the administration team."
            });
        }

        if (tokenDoc.usedAt) {
            return res.status(400).json({
                success: false,
                code: "TOKEN_USED",
                message:
                    "This activation link has already been used. You can sign in with your password."
            });
        }

        if (tokenDoc.invalidatedAt) {
            return res.status(400).json({
                success: false,
                code: "TOKEN_INVALIDATED",
                message:
                    "This activation link is no longer valid because a newer link was sent. Please use the latest email."
            });
        }

        if (tokenDoc.expiresAt <= now) {
            return res.status(400).json({
                success: false,
                code: "TOKEN_EXPIRED",
                message:
                    "This activation link has expired. Please ask the administration team to resend a new link."
            });
        }

        // Resolve the User strictly from the verified token — never from req.body
        const user = await User.findById(tokenDoc.userId);
        if (!user || user.role !== "student") {
            return res.status(400).json({
                success: false,
                code: "INVALID_ACCOUNT",
                message: "No eligible student account was found for this activation link."
            });
        }

        if (user.isActive) {
            return res.status(409).json({
                success: false,
                code: "ALREADY_ACTIVATED",
                message: "This account has already been activated. Please sign in."
            });
        }

        // Atomically consume the token so concurrent requests cannot reuse it
        const consumed = await AccountActivationToken.findOneAndUpdate(
            {
                _id: tokenDoc._id,
                usedAt: null,
                invalidatedAt: null,
                expiresAt: { $gt: now }
            },
            {
                $set: { usedAt: now }
            },
            { returnDocument: "after" }
        );

        if (!consumed) {
            return res.status(400).json({
                success: false,
                code: "TOKEN_USED",
                message: "This activation link has already been used or expired."
            });
        }

        // Existing User.pre('save') hashes password with bcryptjs automatically
        user.password = password;
        user.isActive = true;
        await user.save();

        // Invalidate any other unused activation tokens for this user
        await invalidateUserActivationTokens(user._id);

        return res.status(200).json({
            success: true,
            message:
                "Your student account has been activated successfully. You can now sign in with your email and password."
        });
    } catch (error) {
        console.error("Activate Student Account Error:", error?.message || error);
        return res.status(500).json({
            success: false,
            message: "Unable to activate your account right now. Please try again later."
        });
    }
};

export default {
    getPublicPrograms,
    getPublicCourses,
    sendStudentOtp,
    verifyStudentOtp,
    resendStudentOtp,
    activateStudentAccount
};
