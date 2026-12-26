import mongoose from "mongoose";

export const ENROLLMENT_STATUSES = [
    "ACTIVE",
    "COMPLETED",
    "CANCELLED",
    "ON_HOLD"
];

const enrollmentSchema = new mongoose.Schema(
    {
        enrollmentId: {
            type: String,
            required: [true, "Enrollment ID is required"],
            trim: true,
            uppercase: true
        },
        studentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Student",
            required: [true, "Student reference is required"]
        },
        // Students enroll in a Program (e.g., Standard 10th) and gain access to all Courses/Lectures in it
        programId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Program",
            required: [true, "Program reference is required"]
        },
        admissionDate: {
            type: Date,
            default: Date.now,
            required: true
        },
        startDate: {
            type: Date,
            default: null
        },
        endDate: {
            type: Date,
            default: null,
            validate: {
                validator: function (value) {
                    if (!value) return true;
                    const startDate =
                        typeof this.get === "function" ? this.get("startDate") : this.startDate;
                    if (!startDate) return true;
                    return value >= startDate;
                },
                message: "End date cannot be earlier than start date"
            }
        },
        status: {
            type: String,
            enum: ENROLLMENT_STATUSES,
            default: "ACTIVE",
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Unique business identifier for each enrollment
enrollmentSchema.index({ enrollmentId: 1 }, { unique: true });

// Prevent duplicate enrollment records for the same student and program
enrollmentSchema.index({ studentId: 1, programId: 1 }, { unique: true });

// Efficient program roster and student dashboard queries
enrollmentSchema.index({ programId: 1, status: 1 });
enrollmentSchema.index({ studentId: 1, status: 1 });

const Enrollment = mongoose.model("Enrollment", enrollmentSchema);

export default Enrollment;
