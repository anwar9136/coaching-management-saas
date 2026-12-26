import crypto from "node:crypto";
import mongoose from "mongoose";
import StudentApplication from "../models/StudentApplication.js";
import Program from "../models/Program.js";
import User from "../models/User.js";
import Student from "../models/Student.js";
import Enrollment from "../models/Enrollment.js";
import { createAndSendActivationEmail } from "./activationTokenService.js";

export class ProvisioningError extends Error {
    constructor(message, statusCode = 400, code = "PROVISIONING_ERROR") {
        super(message);
        this.name = "ProvisioningError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

const generateBusinessId = (prefix) => {
    const year = new Date().getFullYear();
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `${prefix}-${year}-${rand}`;
};

const createUniqueStudentProfile = async (payload, session) => {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const [student] = await Student.create(
                [{ ...payload, studentId: generateBusinessId("STU") }],
                { session }
            );
            return student;
        } catch (err) {
            if (err?.code === 11000 && err?.keyPattern?.studentId && attempt < 2) {
                continue;
            }
            throw err;
        }
    }
    throw new ProvisioningError("Could not generate a unique student ID.", 500, "STUDENT_ID_CONFLICT");
};

const createUniqueEnrollment = async (payload, session) => {
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const [enrollment] = await Enrollment.create(
                [{ ...payload, enrollmentId: generateBusinessId("ENR") }],
                { session }
            );
            return enrollment;
        } catch (err) {
            if (err?.code === 11000 && err?.keyPattern?.enrollmentId && attempt < 2) {
                continue;
            }
            throw err;
        }
    }
    throw new ProvisioningError("Could not generate a unique enrollment ID.", 500, "ENROLLMENT_ID_CONFLICT");
};

/**
 * Atomically approves a verified PENDING_APPROVAL application (when allowApproveTransition=true)
 * OR retries provisioning for an already-APPROVED application whose accountCreated is false,
 * creating User (inactive, no password), Student, and Program Enrollment in ONE MongoDB transaction.
 *
 * Activation email delivery runs AFTER the transaction commits so email failures never
 * roll back or corrupt the created records, and can be safely retried without duplicates.
 */
export const approveAndProvisionStudent = async ({
    applicationId,
    adminUserId,
    allowApproveTransition = true,
    emailSender
}) => {
    const session = await mongoose.startSession();
    let txResult = null;

    try {
        await session.withTransaction(async () => {
            const app = await StudentApplication.findById(applicationId).session(session);
            if (!app) {
                throw new ProvisioningError("Student application not found.", 404, "NOT_FOUND");
            }

            if (!app.emailVerified || app.status === "PENDING_VERIFICATION") {
                throw new ProvisioningError(
                    "Cannot approve an application whose email address has not been verified.",
                    400,
                    "EMAIL_NOT_VERIFIED"
                );
            }

            if (app.status === "REJECTED") {
                throw new ProvisioningError(
                    "This application has already been rejected and cannot be approved.",
                    409,
                    "ALREADY_REJECTED"
                );
            }

            if (app.status === "EXPIRED") {
                throw new ProvisioningError(
                    "This application has expired and cannot be approved.",
                    409,
                    "APPLICATION_EXPIRED"
                );
            }

            if (allowApproveTransition && app.status !== "PENDING_APPROVAL") {
                throw new ProvisioningError(
                    "This application has already been approved.",
                    409,
                    "ALREADY_APPROVED"
                );
            }

            if (!allowApproveTransition && app.status !== "APPROVED") {
                throw new ProvisioningError(
                    "Account setup retry is only allowed for approved applications.",
                    400,
                    "NOT_APPROVED"
                );
            }

            if (app.accountCreated && app.userId && app.studentProfileId && app.enrollmentId) {
                throw new ProvisioningError(
                    "Student account has already been created for this application.",
                    409,
                    "ACCOUNT_ALREADY_CREATED"
                );
            }

            // Confirm the selected Program still exists
            const program = await Program.findById(app.programId)
                .select("_id name")
                .session(session);
            if (!program) {
                throw new ProvisioningError(
                    "The selected program no longer exists. Cannot create student account.",
                    400,
                    "PROGRAM_NOT_FOUND"
                );
            }

            // Prevent duplicate User accounts with the same email
            const existingUser = await User.findOne({ email: app.email })
                .select("_id")
                .session(session);
            if (existingUser) {
                throw new ProvisioningError(
                    "A user account with this email address already exists.",
                    409,
                    "EMAIL_EXISTS"
                );
            }

            const now = new Date();

            // 1. Create central User record (role: 'student', NO password, inactive until activated)
            const [user] = await User.create(
                [
                    {
                        name: app.fullName,
                        email: app.email,
                        password: null,
                        role: "student",
                        isActive: false,
                        emailVerified: true
                    }
                ],
                { session }
            );

            // 2. Create permanent Student profile linked to User & Program
            const student = await createUniqueStudentProfile(
                {
                    userId: user._id,
                    programId: program._id,
                    enrollmentDate: now,
                    dateOfBirth: app.dateOfBirth,
                    ...(app.gender ? { gender: app.gender } : {}),
                    studentPhone: app.mobileNumber,
                    address: app.address,
                    city: app.city,
                    state: app.state,
                    pincode: app.pincode,
                    parentName: app.guardianName,
                    guardianName: app.guardianName,
                    guardianRelationship: app.guardianRelationship,
                    ...(app.fatherName ? { fatherName: app.fatherName } : {}),
                    ...(app.fatherMobile ? { fatherMobile: app.fatherMobile } : {}),
                    ...(app.motherName ? { motherName: app.motherName } : {}),
                    ...(app.motherMobile ? { motherMobile: app.motherMobile } : {}),
                    ...(app.previousQualification
                        ? { previousQualification: app.previousQualification }
                        : {}),
                    ...(app.schoolOrCollege ? { schoolOrCollege: app.schoolOrCollege } : {}),
                    ...(app.currentClass ? { currentClass: app.currentClass } : {}),
                    status: "ACTIVE",
                    createdBy: adminUserId
                },
                session
            );

            // 3. Create ONE Program Enrollment record (Student -> Enrollment -> Program -> Courses -> Lectures)
            const enrollment = await createUniqueEnrollment(
                {
                    studentId: student._id,
                    programId: program._id,
                    admissionDate: now,
                    status: "ACTIVE"
                },
                session
            );

            // 4. Update StudentApplication with approval & provisioning references atomically
            const statusFilter = allowApproveTransition
                ? { _id: app._id, status: "PENDING_APPROVAL", emailVerified: true }
                : { _id: app._id, status: "APPROVED", accountCreated: false };

            const updatedApp = await StudentApplication.findOneAndUpdate(
                statusFilter,
                {
                    $set: {
                        status: "APPROVED",
                        reviewedBy: allowApproveTransition ? adminUserId : app.reviewedBy || adminUserId,
                        reviewedAt: allowApproveTransition ? now : app.reviewedAt || now,
                        rejectionReason: null,
                        accountCreated: true,
                        accountCreationStatus: "CREATED",
                        userId: user._id,
                        studentProfileId: student._id,
                        enrollmentId: enrollment._id,
                        activationEmailSent: false,
                        activationEmailSentAt: null,
                        activationEmailError: null
                    }
                },
                { session, returnDocument: "after" }
            );

            if (!updatedApp) {
                throw new ProvisioningError(
                    "This application was already processed by another request.",
                    409,
                    "CONCURRENT_MODIFICATION"
                );
            }

            txResult = {
                applicationId: updatedApp._id,
                userId: user._id,
                studentId: student._id,
                enrollmentId: enrollment._id,
                email: user.email,
                name: user.name,
                programName: program.name
            };
        });
    } finally {
        await session.endSession();
    }

    // Outside transaction: send activation email without risking rollback of committed account
    let activationEmailSent = false;
    let activationEmailError = null;

    try {
        const emailResult = await createAndSendActivationEmail({
            userId: txResult.userId,
            studentId: txResult.studentId,
            email: txResult.email,
            name: txResult.name,
            programName: txResult.programName,
            ...(emailSender ? { emailSender } : {})
        });
        activationEmailSent = emailResult.sent;

        await StudentApplication.updateOne(
            { _id: txResult.applicationId },
            {
                $set: {
                    activationEmailSent: true,
                    activationEmailSentAt: emailResult.sentAt,
                    activationEmailError: null
                }
            }
        );
    } catch (emailErr) {
        activationEmailSent = false;
        activationEmailError = String(
            emailErr?.message || "Failed to send activation email."
        ).slice(0, 300);

        await StudentApplication.updateOne(
            { _id: txResult.applicationId },
            {
                $set: {
                    activationEmailSent: false,
                    activationEmailError
                }
            }
        ).catch(() => {});
    }

    const finalApp = await StudentApplication.findById(txResult.applicationId)
        .select("-courseId -__v")
        .populate("programId", "name description")
        .populate("reviewedBy", "name email")
        .populate("userId", "isActive emailVerified role");

    return {
        application: finalApp,
        accountCreated: true,
        activationEmailSent,
        activationEmailError
    };
};

/**
 * Safely resend a student activation email for an already-approved, unactivated account.
 * NEVER creates new User, Student, or Enrollment records.
 */
export const resendStudentActivationEmail = async ({ applicationId, emailSender }) => {
    const app = await StudentApplication.findById(applicationId)
        .populate("programId", "name");

    if (!app) {
        throw new ProvisioningError("Student application not found.", 404, "NOT_FOUND");
    }

    if (app.status !== "APPROVED") {
        throw new ProvisioningError(
            "Activation email can only be sent for approved applications.",
            400,
            "NOT_APPROVED"
        );
    }

    if (!app.accountCreated || !app.userId || !app.studentProfileId) {
        throw new ProvisioningError(
            "Student account has not been created yet. Please retry account setup first.",
            400,
            "ACCOUNT_NOT_CREATED"
        );
    }

    const user = await User.findById(app.userId).select("_id name email role isActive");
    if (!user || user.role !== "student") {
        throw new ProvisioningError("Linked student user account not found.", 404, "USER_NOT_FOUND");
    }

    if (user.isActive) {
        throw new ProvisioningError(
            "This student account is already activated.",
            409,
            "ALREADY_ACTIVATED"
        );
    }

    try {
        const emailResult = await createAndSendActivationEmail({
            userId: user._id,
            studentId: app.studentProfileId,
            email: user.email,
            name: user.name,
            programName: app.programId?.name,
            ...(emailSender ? { emailSender } : {})
        });

        await StudentApplication.updateOne(
            { _id: app._id },
            {
                $set: {
                    activationEmailSent: true,
                    activationEmailSentAt: emailResult.sentAt,
                    activationEmailError: null
                }
            }
        );

        const updatedApp = await StudentApplication.findById(app._id)
            .select("-courseId -__v")
            .populate("programId", "name description")
            .populate("reviewedBy", "name email")
            .populate("userId", "isActive emailVerified role");

        return {
            application: updatedApp,
            activationEmailSent: true,
            activationEmailError: null
        };
    } catch (emailErr) {
        const errorMsg = String(
            emailErr?.message || "Failed to send activation email."
        ).slice(0, 300);

        await StudentApplication.updateOne(
            { _id: app._id },
            {
                $set: {
                    activationEmailSent: false,
                    activationEmailError: errorMsg
                }
            }
        ).catch(() => {});

        throw new ProvisioningError(errorMsg, emailErr?.statusCode || 502, "EMAIL_DELIVERY_FAILED");
    }
};

export default {
    approveAndProvisionStudent,
    resendStudentActivationEmail,
    ProvisioningError
};
