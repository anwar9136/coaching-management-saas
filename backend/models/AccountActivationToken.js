import mongoose from "mongoose";

const accountActivationTokenSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        studentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Student",
            required: true
        },
        // SHA-256 hash of a 32-byte cryptographically random token — raw token is never stored
        tokenHash: {
            type: String,
            required: true,
            select: false
        },
        expiresAt: {
            type: Date,
            required: true
        },
        usedAt: {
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

const stripSensitiveFields = (_doc, ret) => {
    delete ret.tokenHash;
    return ret;
};

accountActivationTokenSchema.set("toJSON", { transform: stripSensitiveFields });
accountActivationTokenSchema.set("toObject", { transform: stripSensitiveFields });

// Unique lookup by token hash
accountActivationTokenSchema.index({ tokenHash: 1 }, { unique: true });

// Lookup / invalidate active tokens for a user
accountActivationTokenSchema.index({ userId: 1, usedAt: 1, invalidatedAt: 1 });

// TTL index: automatically purge expired activation tokens
accountActivationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AccountActivationToken = mongoose.model(
    "AccountActivationToken",
    accountActivationTokenSchema
);

export default AccountActivationToken;
