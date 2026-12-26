import express from "express";
import studentAuthController from "../controller/studentAuthController.js";
import {
    otpIpLimiter,
    otpSendEmailLimiter,
    otpVerifyLimiter
} from "../middleware/otpRateLimiter.js";

const router = express.Router();

// Public read-only catalog endpoints for student self-registration
router.get("/programs", studentAuthController.getPublicPrograms);
router.get("/courses", studentAuthController.getPublicCourses);

router.post(
    "/send-otp",
    otpIpLimiter,
    otpSendEmailLimiter,
    studentAuthController.sendStudentOtp
);

router.post(
    "/verify-otp",
    otpVerifyLimiter,
    studentAuthController.verifyStudentOtp
);

router.post(
    "/resend-otp",
    otpIpLimiter,
    otpSendEmailLimiter,
    studentAuthController.resendStudentOtp
);

export default router;
