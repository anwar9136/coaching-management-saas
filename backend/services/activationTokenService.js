import crypto from "node:crypto";
import AccountActivationToken from "../models/AccountActivationToken.js";
import { sendStudentActivationEmail } from "./emailService.js";

export const ACTIVATION_TOKEN_EXPIRY_MINUTES = 30;
export const ACTIVATION_TOKEN_EXPIRY_MS = ACTIVATION_TOKEN_EXPIRY_MINUTES * 60 * 1000;

export class ActivationTokenError extends Error {
    constructor(message, statusCode = 400, code = "ACTIVATION_TOKEN_ERROR") {
        super(message);
        this.name = "ActivationTokenError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

/**
 * Generate a 256-bit cryptographically secure random activation token.
 */
export const generateActivationToken = () => {
    return crypto.randomBytes(32).toString("hex");
};

/**
 * Hash a raw activation token with SHA-256 before storing or querying in MongoDB.
 */
export const hashActivationToken = (rawToken) => {
    return crypto
        .createHash("sha256")
        .update(String(rawToken ?? "").trim())
        .digest("hex");
};

/**
 * Build the frontend activation URL from FRONTEND_URL env var.
 * Never hardcodes localhost or production URLs.
 */
export const buildActivationUrl = (rawToken) => {
    const baseUrl = process.env.FRONTEND_URL?.trim();
    if (!baseUrl) {
        throw new ActivationTokenError(
            "Activation link could not be generated because FRONTEND_URL is not configured on the server.",
            500,
            "MISSING_FRONTEND_URL"
        );
    }
    const cleanBase = baseUrl.replace(/\/+$/, "");
    return `${cleanBase}/activate-student-account?token=${encodeURIComponent(rawToken)}`;
};

/**
 * Invalidate all unused activation tokens for a given user.
 */
export const invalidateUserActivationTokens = async (userId) => {
    await AccountActivationToken.updateMany(
        {
            userId,
            usedAt: null,
            invalidatedAt: null
        },
        {
            $set: { invalidatedAt: new Date() }
        }
    );
};

/**
 * Generate a new activation token, email the link FIRST via Resend, and only
 * upon delivery success invalidate prior unused tokens and persist the new hash.
 * Never returns or logs the raw token or tokenHash.
 */
export const createAndSendActivationEmail = async ({
    userId,
    studentId,
    email,
    name,
    programName,
    emailSender = sendStudentActivationEmail
}) => {
    const rawToken = generateActivationToken();
    const tokenHash = hashActivationToken(rawToken);
    const activationUrl = buildActivationUrl(rawToken);
    const expiresAt = new Date(Date.now() + ACTIVATION_TOKEN_EXPIRY_MS);

    // Send BEFORE invalidating existing tokens or saving the new one
    await emailSender({
        to: email,
        name,
        programName,
        activationUrl,
        expiresInMinutes: ACTIVATION_TOKEN_EXPIRY_MINUTES
    });

    await invalidateUserActivationTokens(userId);

    await AccountActivationToken.create({
        userId,
        studentId,
        tokenHash,
        expiresAt,
        usedAt: null,
        invalidatedAt: null
    });

    return {
        sent: true,
        sentAt: new Date(),
        expiresAt
    };
};

export default {
    ACTIVATION_TOKEN_EXPIRY_MINUTES,
    generateActivationToken,
    hashActivationToken,
    buildActivationUrl,
    invalidateUserActivationTokens,
    createAndSendActivationEmail,
    ActivationTokenError
};
