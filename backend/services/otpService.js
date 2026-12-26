import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import OtpVerification, { OTP_PURPOSES } from "../models/OtpVerification.js";
import {
    sendOTPEmail,
    sendStudentRegistrationEmail,
    sendInstructorRegistrationEmail
} from "./emailService.js";

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MINUTES = 5;
export const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;
export const RESEND_COOLDOWN_SECONDS = 60;
export const RESEND_COOLDOWN_MS = RESEND_COOLDOWN_SECONDS * 1000;

const OTP_REGEX = /^\d{6}$/;

export class OtpError extends Error {
    constructor(message, statusCode = 400, code = "OTP_ERROR", meta = {}) {
        super(message);
        this.name = "OtpError";
        this.statusCode = statusCode;
        this.code = code;
        Object.assign(this, meta);
    }
}

const normalizeEmail = (email = "") => String(email).trim().toLowerCase();

const assertValidPurpose = (purpose) => {
    if (!OTP_PURPOSES.includes(purpose)) {
        throw new OtpError("Invalid OTP purpose.", 400, "INVALID_PURPOSE");
    }
};

/**
 * Pre-hash email + purpose + OTP with SHA-256 so the bcrypt input is ALWAYS
 * a fixed 64-byte hex string, avoiding bcrypt's silent 72-byte truncation
 * on long email addresses (which would otherwise truncate the OTP itself).
 */
const buildOtpMaterial = (otp, email, purpose) => {
    const raw = `${normalizeEmail(email)}:${purpose}:${String(otp).trim()}`;
    return crypto.createHash("sha256").update(raw).digest("hex");
};

/**
 * Generate a cryptographically secure 6-digit OTP using Node.js crypto.randomInt.
 */
export const generateOTP = () => {
    return crypto.randomInt(0, 1_000_000).toString().padStart(OTP_LENGTH, "0");
};

/**
 * Hash an OTP using bcrypt with email + purpose domain separation.
 */
export const hashOTP = async (otp, email, purpose) => {
    if (!OTP_REGEX.test(String(otp))) {
        throw new OtpError("OTP must be a 6-digit numeric code.", 400, "INVALID_OTP_FORMAT");
    }
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(buildOtpMaterial(otp, email, purpose), salt);
};

/**
 * Invalidate all currently active (unverified, non-invalidated) OTPs for an email & purpose.
 */
export const invalidateOTP = async (email, purpose) => {
    const normalizedEmail = normalizeEmail(email);
    assertValidPurpose(purpose);

    const result = await OtpVerification.updateMany(
        {
            email: normalizedEmail,
            purpose,
            verifiedAt: null,
            invalidatedAt: null
        },
        {
            $set: { invalidatedAt: new Date() }
        }
    );

    return result.modifiedCount ?? 0;
};

const defaultSendEmailForPurpose = ({ to, otp, purpose, recipientName, expiresInMinutes }) => {
    if (purpose === "STUDENT_REGISTRATION") {
        return sendStudentRegistrationEmail({ to, otp, name: recipientName, expiresInMinutes });
    }
    if (purpose === "INSTRUCTOR_REGISTRATION") {
        return sendInstructorRegistrationEmail({ to, otp, name: recipientName, expiresInMinutes });
    }
    return sendOTPEmail({ to, otp, purpose, recipientName, expiresInMinutes });
};

/**
 * Check whether an OTP was sent too recently for the given email & purpose.
 */
const enforceResendCooldown = async (normalizedEmail, purpose) => {
    const latestOtp = await OtpVerification.findOne({
        email: normalizedEmail,
        purpose
    })
        .sort({ lastSentAt: -1, createdAt: -1 })
        .select("lastSentAt");

    if (!latestOtp?.lastSentAt) return;

    const elapsedMs = Date.now() - latestOtp.lastSentAt.getTime();
    if (elapsedMs < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        throw new OtpError(
            `Please wait ${retryAfterSeconds} second(s) before requesting a new verification code.`,
            429,
            "RESEND_COOLDOWN",
            { retryAfterSeconds }
        );
    }
};

/**
 * Create, store (hashed), and email a new 6-digit OTP.
 * Invalidates prior active OTPs and rolls back the new record if email delivery fails.
 */
export const createOTP = async ({
    email,
    purpose,
    recipientName,
    enforceCooldown = true,
    emailSender = defaultSendEmailForPurpose
}) => {
    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
        throw new OtpError("Email is required.", 400, "EMAIL_REQUIRED");
    }
    assertValidPurpose(purpose);

    if (enforceCooldown) {
        await enforceResendCooldown(normalizedEmail, purpose);
    }

    const otp = generateOTP();
    const otpHash = await hashOTP(otp, normalizedEmail, purpose);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);

    // Send email BEFORE invalidating prior OTPs or persisting the new record,
    // so provider failures never destroy an existing active OTP or trigger cooldown.
    try {
        await emailSender({
            to: normalizedEmail,
            otp,
            purpose,
            recipientName,
            expiresInMinutes: OTP_EXPIRY_MINUTES
        });
    } catch (emailErr) {
        throw new OtpError(
            emailErr?.message || "Failed to send verification email. Please try again.",
            emailErr?.statusCode || 502,
            "EMAIL_DELIVERY_FAILED"
        );
    }

    // Invalidate any previous active OTPs for the same email & purpose
    await invalidateOTP(normalizedEmail, purpose);

    await OtpVerification.create({
        email: normalizedEmail,
        otpHash,
        purpose,
        expiresAt,
        attempts: 0,
        lastSentAt: now,
        verifiedAt: null,
        invalidatedAt: null
    });

    return {
        email: normalizedEmail,
        expiresAt,
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        cooldownSeconds: RESEND_COOLDOWN_SECONDS
    };
};

/**
 * Verify a 6-digit OTP atomically.
 * Enforces purpose boundary, expiration, single-use, invalidation, and max 5 attempts.
 */
export const verifyOTP = async ({ email, purpose, otp }) => {
    const normalizedEmail = normalizeEmail(email);
    assertValidPurpose(purpose);

    const candidateOtp = String(otp ?? "").trim();
    if (!OTP_REGEX.test(candidateOtp)) {
        throw new OtpError(
            "Please enter a valid 6-digit verification code.",
            400,
            "INVALID_OTP_FORMAT"
        );
    }

    const now = new Date();

    const activeRecord = await OtpVerification.findOne({
        email: normalizedEmail,
        purpose,
        verifiedAt: null,
        invalidatedAt: null
    })
        .sort({ createdAt: -1 })
        .select("+otpHash");

    if (!activeRecord) {
        // Check if the most recent OTP was exhausted, already used, or expired to give clear feedback
        const latestRecord = await OtpVerification.findOne({
            email: normalizedEmail,
            purpose
        }).sort({ createdAt: -1 });

        if (latestRecord?.verifiedAt) {
            throw new OtpError(
                "This verification code has already been used. Please request a new code.",
                400,
                "OTP_ALREADY_USED"
            );
        }
        if (latestRecord && latestRecord.attempts >= MAX_OTP_ATTEMPTS) {
            throw new OtpError(
                "Maximum verification attempts exceeded. Please request a new code.",
                429,
                "MAX_ATTEMPTS_EXCEEDED"
            );
        }
        if (latestRecord && latestRecord.expiresAt <= now) {
            throw new OtpError(
                "Verification code has expired. Please request a new code.",
                400,
                "OTP_EXPIRED"
            );
        }

        throw new OtpError(
            "No active verification code found. Please request a new code.",
            400,
            "OTP_NOT_FOUND"
        );
    }

    if (activeRecord.expiresAt <= now) {
        await OtpVerification.updateOne(
            { _id: activeRecord._id, invalidatedAt: null },
            { $set: { invalidatedAt: now } }
        );
        throw new OtpError(
            "Verification code has expired. Please request a new code.",
            400,
            "OTP_EXPIRED"
        );
    }

    if (activeRecord.attempts >= MAX_OTP_ATTEMPTS) {
        await OtpVerification.updateOne(
            { _id: activeRecord._id, invalidatedAt: null },
            { $set: { invalidatedAt: now } }
        );
        throw new OtpError(
            "Maximum verification attempts exceeded. Please request a new code.",
            429,
            "MAX_ATTEMPTS_EXCEEDED"
        );
    }

    // Atomically reserve one verification attempt BEFORE comparing the hash
    const attemptReserved = await OtpVerification.findOneAndUpdate(
        {
            _id: activeRecord._id,
            verifiedAt: null,
            invalidatedAt: null,
            expiresAt: { $gt: now },
            attempts: { $lt: MAX_OTP_ATTEMPTS }
        },
        {
            $inc: { attempts: 1 }
        },
        { returnDocument: "after" }
    ).select("+otpHash");

    if (!attemptReserved) {
        throw new OtpError(
            "Verification code is no longer valid. Please request a new code.",
            400,
            "OTP_NO_LONGER_VALID"
        );
    }

    const isMatch = await bcrypt.compare(
        buildOtpMaterial(candidateOtp, normalizedEmail, purpose),
        attemptReserved.otpHash
    );

    if (!isMatch) {
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attemptReserved.attempts);
        if (remaining === 0) {
            await OtpVerification.updateOne(
                { _id: attemptReserved._id, verifiedAt: null },
                { $set: { invalidatedAt: new Date() } }
            );
            throw new OtpError(
                "Maximum verification attempts exceeded. Please request a new code.",
                429,
                "MAX_ATTEMPTS_EXCEEDED",
                { attemptsRemaining: 0 }
            );
        }

        throw new OtpError(
            `Invalid verification code. ${remaining} attempt(s) remaining.`,
            400,
            "INVALID_OTP",
            { attemptsRemaining: remaining }
        );
    }

    // Atomically consume the OTP so concurrent requests cannot reuse it
    const consumed = await OtpVerification.findOneAndUpdate(
        {
            _id: attemptReserved._id,
            verifiedAt: null,
            invalidatedAt: null,
            expiresAt: { $gt: new Date() }
        },
        {
            $set: { verifiedAt: new Date() }
        },
        { returnDocument: "after" }
    );

    if (!consumed) {
        throw new OtpError(
            "This verification code has already been used or expired. Please request a new code.",
            400,
            "OTP_ALREADY_USED"
        );
    }

    return {
        verified: true,
        verifiedAt: consumed.verifiedAt,
        otpRecordId: consumed._id
    };
};

/**
 * Resend a fresh OTP (enforces 60s cooldown and invalidates the previous active OTP).
 */
export const resendOTP = async ({ email, purpose, recipientName, emailSender }) => {
    return createOTP({
        email,
        purpose,
        recipientName,
        enforceCooldown: true,
        emailSender
    });
};

export default {
    generateOTP,
    hashOTP,
    createOTP,
    verifyOTP,
    invalidateOTP,
    resendOTP,
    OtpError,
    OTP_LENGTH,
    OTP_EXPIRY_MINUTES,
    MAX_OTP_ATTEMPTS,
    RESEND_COOLDOWN_SECONDS
};
