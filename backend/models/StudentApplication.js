 import mongoose from "mongoose";

export const APPLICATION_STATUSES = [
    "PENDING_VERIFICATION",
    "PENDING_APPROVAL",
    "APPROVED",
    "REJECTED",
    "EXPIRED"
];

export const GENDER_VALUES = [
    "MALE",
    "FEMALE",
    "OTHER",
    "PREFER_NOT_TO_SAY"
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s-]{10,15}$/;
const PINCODE_REGEX = /^\d{6}$/;

const optionalPhoneValidator = {
    validator: (value) => !value || PHONE_REGEX.test(value),
    message: "Please provide a valid mobile number"
};

const studentApplicationSchema = new mongoose.Schema(
    {
        // Personal information
        fullName: {
            type: String,
            required: [true, "Full name is required"],
            trim: true,
            minlength: [2, "Full name must be at least 2 characters"],
            maxlength: [100, "Full name cannot exceed 100 characters"]
        },
        email: {
            type: String,
            required: [true, "Email is required"],
            lowercase: true,
            trim: true,
            match: [EMAIL_REGEX, "Please provide a valid email address"]
        },
        mobileNumber: {
            type: String,
            required: [true, "Mobile number is required"],
            trim: true,
            match: [PHONE_REGEX, "Please provide a valid mobile number"]
        },
        dateOfBirth: {
            type: Date,
            required: [true, "Date of birth is required"],
            validate: {
                validator: (value) => value <= new Date(),
                message: "Date of birth cannot be in the future"
            }
        },
        gender: {
            type: String,
            enum: GENDER_VALUES
        },

        // Address information
        address: {
            type: String,
            required: [true, "Address is required"],
            trim: true
        },
        city: {
            type: String,
            required: [true, "City is required"],
            trim: true
        },
        state: {
            type: String,
            required: [true, "State is required"],
            trim: true
        },
        pincode: {
            type: String,
            required: [true, "Pincode is required"],
            trim: true,
            match: [PINCODE_REGEX, "Please provide a valid 6-digit pincode"]
        },

        // Guardian & parent information
        guardianName: {
            type: String,
            required: [true, "Guardian name is required"],
            trim: true
        },
        guardianRelationship: {
            type: String,
            required: [true, "Guardian relationship is required"],
            trim: true
        },
        fatherName: {
            type: String,
            trim: true
        },
        fatherMobile: {
            type: String,
            trim: true,
            validate: optionalPhoneValidator
        },
        motherName: {
            type: String,
            trim: true
        },
        motherMobile: {
            type: String,
            trim: true,
            validate: optionalPhoneValidator
        },

        // Academic information
        previousQualification: {
            type: String,
            trim: true
        },
        schoolOrCollege: {
            type: String,
            trim: true
        },
        currentClass: {
            type: String,
            trim: true
        },

        // Program selection (existence validated in controllers).
        // Students enroll in a Program and gain access to all Courses/Lectures in that Program.
        programId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Program",
            required: [true, "Program is required"]
        },
        // Legacy optional field preserved only for backward compatibility with older records.
        // Not required or used in the current Program-based registration flow.
        courseId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Course",
            required: false,
            default: null
        },

        // Verification & review lifecycle
        emailVerified: {
            type: Boolean,
            default: false
        },
        status: {
            type: String,
            enum: APPLICATION_STATUSES,
            default: "PENDING_VERIFICATION",
            required: true
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        reviewedAt: {
            type: Date,
            default: null
        },
        rejectionReason: {
            type: String,
            trim: true,
            maxlength: [500, "Rejection reason cannot exceed 500 characters"],
            default: null
        },

        // Post-approval account provisioning & activation tracking (safe retries)
        accountCreated: {
            type: Boolean,
            default: false
        },
        accountCreationStatus: {
            type: String,
            enum: ["NOT_CREATED", "CREATED", "FAILED"],
            default: "NOT_CREATED"
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        studentProfileId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Student",
            default: null
        },
        enrollmentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Enrollment",
            default: null
        },
        activationEmailSent: {
            type: Boolean,
            default: false
        },
        activationEmailSentAt: {
            type: Date,
            default: null
        },
        activationEmailError: {
            type: String,
            trim: true,
            maxlength: 300,
            default: null
        }
    },
    {
        timestamps: true
    }
);

// Prevent multiple active/pending applications for the same normalized email
studentApplicationSchema.index(
    { email: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: { $in: ["PENDING_VERIFICATION", "PENDING_APPROVAL"] }
        },
        name: "unique_pending_application_per_email"
    }
);

// Lookup application history by email and status
studentApplicationSchema.index({ email: 1, status: 1 });

// Admin review queue filtering and sorting
studentApplicationSchema.index({ status: 1, createdAt: -1 });

// Filter applications by program and status
studentApplicationSchema.index({ programId: 1, status: 1 });

const StudentApplication = mongoose.model("StudentApplication", studentApplicationSchema);

export default StudentApplication;
