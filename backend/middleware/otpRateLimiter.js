import { rateLimit, ipKeyGenerator } from "express-rate-limit";

const normalizeEmailFromReq = (req) => {
    const email = req.body?.email;
    return typeof email === "string" ? email.trim().toLowerCase() : "";
};

const jsonRateLimitHandler = (message) => (_req, res) => {
    return res.status(429).json({
        success: false,
        code: "RATE_LIMITED",
        message
    });
};

// Broad IP-level limiter for sending/resending OTPs
export const otpIpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    handler: jsonRateLimitHandler(
        "Too many verification code requests from this IP. Please try again after 15 minutes."
    )
});

// Per-email + IP limiter for sending/resending OTPs
export const otpSendEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip || "unknown");
        const email = normalizeEmailFromReq(req);
        return email ? `otp-send:${email}` : `otp-send-ip:${ip}`;
    },
    handler: jsonRateLimitHandler(
        "Too many verification codes requested for this email. Please wait 15 minutes before trying again."
    )
});

// Verification endpoint limiter (defense-in-depth alongside per-OTP 5-attempt cap)
export const otpVerifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip || "unknown");
        const email = normalizeEmailFromReq(req);
        return email ? `otp-verify:${ip}:${email}` : `otp-verify-ip:${ip}`;
    },
    handler: jsonRateLimitHandler(
        "Too many verification attempts. Please wait 15 minutes before trying again."
    )
});

export default {
    otpIpLimiter,
    otpSendEmailLimiter,
    otpVerifyLimiter
};
