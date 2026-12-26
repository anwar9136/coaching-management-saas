import mongoose from "mongoose";

export const STUDENT_STATUSES = [
    "ACTIVE",
    "INACTIVE",
    "SUSPENDED",
    "GRADUATED"
];

export const STUDENT_GENDERS = [
    "MALE",
    "FEMALE",
    "OTHER",
    "PREFER_NOT_TO_SAY"
];

const PHONE_REGEX = /^[+]?[\d\s-]{10,15}$/;
const PINCODE_REGEX = /^\d{6}$/;

const optionalPhoneValidator = {
    validator: (value) => !value || PHONE_REGEX.test(value),
    message: "Please provide a valid phone number"
};

const optionalPincodeValidator = {
    validator: (value) => !value || PINCODE_REGEX.test(value),
    message: "Please provide a valid 6-digit pincode"
};

const studentSchema = new mongoose.Schema(
    {
        // Business identifier (optional for legacy records, unique when assigned)
        studentId: {
            type: String,
            trim: true,
            uppercase: true
        },

        // Authentication & primary program references (no duplicated auth fields)
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        programId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Program",
            required: true
        },

        // Existing fee & enrollment metadata (preserved for compatibility)
        feeDetails: {
            totalFees: {
                type: Number,
                default: 0,
                min: [0, "Total fees cannot be negative"]
            },
            paidFees: {
                type: Number,
                default: 0,
                min: [0, "Paid fees cannot be negative"]
            }
        },
        enrollmentDate: {
            type: Date,
            default: Date.now
        },

        // Personal information
        dateOfBirth: {
            type: Date,
            validate: {
                validator: (value) => !value || value <= new Date(),
                message: "Date of birth cannot be in the future"
            }
        },
        gender: {
            type: String,
            enum: STUDENT_GENDERS
        },

        // Contact information (studentPhone preserved for compatibility)
        studentPhone: {
            type: String,
            trim: true,
            validate: optionalPhoneValidator
        },
        address: {
            type: String,
            trim: true
        },
        city: {
            type: String,
            trim: true
        },
        state: {
            type: String,
            trim: true
        },
        pincode: {
            type: String,
            trim: true,
            validate: optionalPincodeValidator
        },

        // Guardian & parent information (parentName/parentPhone preserved for compatibility)
        parentName: {
            type: String,
            trim: true
        },
        parentPhone: {
            type: String,
            trim: true,
            validate: optionalPhoneValidator
        },
        guardianName: {
            type: String,
            trim: true
        },
        guardianRelationship: {
            type: String,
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

        // Profile account status (distinct from User.isActive auth flag)
        status: {
            type: String,
            enum: STUDENT_STATUSES,
            default: "ACTIVE",
            required: true
        },

        // Audit metadata
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    { timestamps: true }
);

// One Student profile per User (preserved)
studentSchema.index({ userId: 1 }, { unique: true });

// Unique studentId when present (sparse allows legacy documents without studentId)
studentSchema.index({ studentId: 1 }, { unique: true, sparse: true });

// Efficient filtering by program and student status
studentSchema.index({ programId: 1, status: 1 });

const Student = mongoose.model("Student", studentSchema);

export default Student;