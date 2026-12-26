
import User from '../models/User.js';
import Instructor from '../models/Instructor.js';
import Student from '../models/Student.js'
import jwt from 'jsonwebtoken';
import { sendInstructorOtp } from './instructorAuthController.js';

export const registerUser = async (req, res) => {
    const requestedRole = req.body?.role;

    // Never allow arbitrary roles (e.g., admin, instructor) via public registration.
    // Instructor signups must complete email OTP verification before entering the admin queue.
    if (requestedRole === 'instructor' || requestedRole === undefined) {
        return sendInstructorOtp(req, res);
    }

    return res.status(400).json({
        success: false,
        message: "Direct registration without email verification is not permitted. Use the appropriate OTP verification endpoint."
    });
};

export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Please provide email and password"
            });
        }

        const user = await User.findOne({ email }).select('+password');
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        if (!user.isActive) {
            return res.status(403).json({
                success: false,
                message: "Your account has been deactivated"
            });
        }

        // Generate JWT Token
        const token = jwt.sign(
            { id: user._id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        let instructorId = null;

        // If user is instructor, fetch their instructor profile ID
        if (user.role === 'instructor') {
            const instructorProfile = await Instructor.findOne({ userId: user._id });
            instructorId = instructorProfile?._id;
        }

        const userResponse = user.toObject();
        delete userResponse.password;

        res.status(200).json({
            success: true,
            message: "Login successful",
            token: token,
            user: {
                ...userResponse,
                instructorId: instructorId   // ← This was missing!
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Server Error",
            error: error.message
        });
    }
};

export const logoutUser = (req, res) =>{
    res.status(200).json({
        success: true,
        message: "Logged out successfully"
    })
}

export default { registerUser, loginUser, logoutUser}