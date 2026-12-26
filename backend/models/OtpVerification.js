import mongoose from "mongoose";

export const OTP_PURPOSES = [
    "STUDENT_REGISTRATION",
    "INSTRUCTOR_REGISTRATION",
    "STUDENT_ACTIVATION",
    "PASSWORD_RESET"
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const otpVerificationSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: [true, "Email is required"],
            lowercase: true,
            trim: true,
            match: [EMAIL_REGEX, "Please provide a valid email address"]
        },
        otpHash: {
            type: String,
            required: [true, "OTP hash is required"],
            select: false
        },
        purpose: {
            type: String,
            enum: OTP_PURPOSES,
            required: [true, "OTP purpose is required"]
        },
        expiresAt: {
            type: Date,
            required: [true, "Expiration timestamp is required"]
        },
        attempts: {
            type: Number,
            default: 0,
            min: [0, "Attempts cannot be negative"]
        },
        lastSentAt: {
            type: Date,
            default: Date.now,
            required: true
        },
        verifiedAt: {
            type: Date,
            default: null
        },
        invalidatedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: { createdAt: true, updatedAt: false }
    }
);

// Prevent accidental exposure of otpHash during serialization or logging
const stripSensitiveFields = (_doc, ret) => {
    delete ret.otpHash;
    return ret;
};

otpVerificationSchema.set("toJSON", { transform: stripSensitiveFields });
otpVerificationSchema.set("toObject", { transform: stripSensitiveFields });

// TTL index: MongoDB automatically purges documents once expiresAt is reached
otpVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Fast lookup of the latest OTP record for a given email and purpose
otpVerificationSchema.index({ email: 1, purpose: 1, createdAt: -1 });

const OtpVerification = mongoose.model("OtpVerification", otpVerificationSchema);

export default OtpVerification;
