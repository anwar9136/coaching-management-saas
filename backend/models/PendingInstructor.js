import mongoose from "mongoose";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const pendingInstructorSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Name is required"],
            trim: true,
            minlength: [2, "Name must be at least 2 characters"],
            maxlength: [100, "Name cannot exceed 100 characters"]
        },
        email: {
            type: String,
            required: [true, "Email is required"],
            lowercase: true,
            trim: true,
            match: [EMAIL_REGEX, "Please provide a valid email address"]
        },
        // Stores bcrypt hash only — never a plaintext password
        passwordHash: {
            type: String,
            required: [true, "Password hash is required"],
            select: false
        },
        expiresAt: {
            type: Date,
            required: [true, "Expiration timestamp is required"]
        }
    },
    {
        timestamps: true
    }
);

// Prevent accidental exposure of passwordHash during serialization or logging
const stripSensitiveFields = (_doc, ret) => {
    delete ret.passwordHash;
    return ret;
};

pendingInstructorSchema.set("toJSON", { transform: stripSensitiveFields });
pendingInstructorSchema.set("toObject", { transform: stripSensitiveFields });

// At most one staged registration per email
pendingInstructorSchema.index({ email: 1 }, { unique: true });

// TTL index: automatically purge abandoned unverified instructor signups
pendingInstructorSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PendingInstructor = mongoose.model("PendingInstructor", pendingInstructorSchema);

export default PendingInstructor;
