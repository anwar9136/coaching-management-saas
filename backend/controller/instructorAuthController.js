import bcrypt from "bcryptjs";
import User from "../models/User.js";
import PendingInstructor from "../models/PendingInstructor.js";
import { createOTP, verifyOTP, resendOTP, OtpError } from "../services/otpService.js";

const INSTRUCTOR_REGISTRATION_PURPOSE = "INSTRUCTOR_REGISTRATION";
const PENDING_REGISTRATION_TTL_MS = 30 * 60 * 1000; // 30 minutes
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    if (error?.code === 11000) {
        return res.status(409).json({
            success: false,
            code: "EMAIL_EXISTS",
            message: "An account with this email address already exists."
        });
    }

    console.error("Instructor Auth OTP Error:", error?.message || error);
    return res.status(500).json({
        success: false,
        message: "Server error. Please try again later."
    });
};

/**
 * POST /api/auth/instructor/send-otp (also used by legacy POST /api/auth/register for instructors)
 * Validates instructor signup fields, checks for duplicate User accounts, sends an
 * INSTRUCTOR_REGISTRATION OTP via Resend, and securely stages the registration with
 * a bcrypt-hashed password until email verification succeeds.
 */
export const sendInstructorOtp = async (req, res) => {
    try {
        const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
        const email = normalizeEmail(req.body?.email);
        const password = typeof req.body?.password === "string" ? req.body.password : "";

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please provide name, email, and password."
            });
        }

        if (name.length < 2 || name.length > 100) {
            return res.status(400).json({
                success: false,
                message: "Name must be between 2 and 100 characters."
            });
        }

        if (!EMAIL_REGEX.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid email address."
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 6 characters long."
            });
        }

        // Prevent duplicate account registration (including existing pending/rejected/active users)
        const existingUser = await User.findOne({ email }).select("_id role");
        if (existingUser) {
            const message =
                existingUser.role === "pendingInstructor"
                    ? "An instructor application for this email is already pending admin approval."
                    : "An account with this email address already exists.";
            return res.status(409).json({
                success: false,
                code: "EMAIL_EXISTS",
                message
            });
        }

        // Hash password BEFORE storing in temporary registration storage (never plaintext)
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        // Send OTP first so provider failures never write/overwrite temporary registration data
        const otpMeta = await createOTP({
            email,
            purpose: INSTRUCTOR_REGISTRATION_PURPOSE,
            recipientName: name
        });

        const expiresAt = new Date(Date.now() + PENDING_REGISTRATION_TTL_MS);

        await PendingInstructor.findOneAndUpdate(
            { email },
            {
                $set: {
                    name,
                    email,
                    passwordHash,
                    expiresAt
                }
            },
            {
                upsert: true,
                returnDocument: "after",
                runValidators: true
            }
        );

        return res.status(200).json({
            success: true,
            requiresEmailVerification: true,
            message: "Verification code sent to your email address.",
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
 * POST /api/auth/instructor/verify-otp
 * Verifies the INSTRUCTOR_REGISTRATION OTP and creates the User record with
 * role='pendingInstructor' and emailVerified=true so it enters the existing admin approval queue.
 * Inserts the pre-hashed password directly to prevent double-hashing by User's pre('save') hook.
 */
export const verifyInstructorOtp = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);
        const otp = req.body?.otp;

        if (!email || !otp) {
            return res.status(400).json({
                success: false,
                message: "Email and 6-digit verification code are required."
            });
        }

        const pending = await PendingInstructor.findOne({
            email,
            expiresAt: { $gt: new Date() }
        }).select("+passwordHash");

        if (!pending) {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message:
                    "No pending instructor registration found or your session has expired. Please submit the form again."
            });
        }

        // Guard against race where a User was created while awaiting verification
        const existingUser = await User.findOne({ email }).select("_id");
        if (existingUser) {
            await PendingInstructor.deleteOne({ _id: pending._id });
            return res.status(409).json({
                success: false,
                code: "EMAIL_EXISTS",
                message: "An account with this email address already exists."
            });
        }

        // Atomically verify and consume the OTP
        await verifyOTP({
            email,
            purpose: INSTRUCTOR_REGISTRATION_PURPOSE,
            otp
        });

        const now = new Date();
        // Insert directly into the Users collection so the already-hashed bcrypt password
        // is NOT double-hashed by UserSchema.pre('save').
        let insertResult;
        try {
            insertResult = await User.collection.insertOne({
                name: pending.name,
                email: pending.email,
                password: pending.passwordHash,
                role: "pendingInstructor",
                isActive: true,
                emailVerified: true,
                createdAt: now,
                updatedAt: now
            });
        } catch (insertErr) {
            if (insertErr?.code === 11000) {
                await PendingInstructor.deleteOne({ _id: pending._id });
                return res.status(409).json({
                    success: false,
                    code: "EMAIL_EXISTS",
                    message: "An account with this email address already exists."
                });
            }
            throw insertErr;
        }

        await PendingInstructor.deleteOne({ _id: pending._id });

        return res.status(201).json({
            success: true,
            message:
                "Your email has been verified and your instructor application has been submitted successfully. Our administration team will review your application.",
            data: {
                _id: insertResult.insertedId,
                name: pending.name,
                email: pending.email,
                role: "pendingInstructor",
                emailVerified: true
            }
        });
    } catch (error) {
        return handleOtpError(res, error);
    }
};

/**
 * POST /api/auth/instructor/resend-otp
 * Resends a fresh INSTRUCTOR_REGISTRATION OTP for a staged instructor registration.
 */
export const resendInstructorOtp = async (req, res) => {
    try {
        const email = normalizeEmail(req.body?.email);

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Email is required."
            });
        }

        const pending = await PendingInstructor.findOne({
            email,
            expiresAt: { $gt: new Date() }
        }).select("_id name email");

        if (!pending) {
            return res.status(404).json({
                success: false,
                code: "REGISTRATION_NOT_FOUND",
                message:
                    "No pending instructor registration found or your session has expired. Please submit the form again."
            });
        }

        const existingUser = await User.findOne({ email }).select("_id");
        if (existingUser) {
            await PendingInstructor.deleteOne({ _id: pending._id });
            return res.status(409).json({
                success: false,
                code: "EMAIL_EXISTS",
                message: "An account with this email address already exists."
            });
        }

        const otpMeta = await resendOTP({
            email,
            purpose: INSTRUCTOR_REGISTRATION_PURPOSE,
            recipientName: pending.name
        });

        // Extend staged registration TTL so it outlives the new OTP window
        await PendingInstructor.updateOne(
            { _id: pending._id },
            { $set: { expiresAt: new Date(Date.now() + PENDING_REGISTRATION_TTL_MS) } }
        );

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

export default {
    sendInstructorOtp,
    verifyInstructorOtp,
    resendInstructorOtp
};
