import express from 'express'
import authController from '../controller/authController.js'
import instructorAuthController from '../controller/instructorAuthController.js'
import { protect } from '../middleware/authMiddleware.js';
import {
    otpIpLimiter,
    otpSendEmailLimiter,
    otpVerifyLimiter
} from '../middleware/otpRateLimiter.js';

const router = express.Router();

// Legacy instructor registration route now initiates OTP verification instead of creating an unverified User
router.post('/register', otpIpLimiter, otpSendEmailLimiter, authController.registerUser)
router.post('/login', authController.loginUser)
router.post('/logout', protect, authController.logoutUser)

// Instructor registration email OTP endpoints
router.post('/instructor/send-otp', otpIpLimiter, otpSendEmailLimiter, instructorAuthController.sendInstructorOtp)
router.post('/instructor/verify-otp', otpVerifyLimiter, instructorAuthController.verifyInstructorOtp)
router.post('/instructor/resend-otp', otpIpLimiter, otpSendEmailLimiter, instructorAuthController.resendInstructorOtp)

export default router;