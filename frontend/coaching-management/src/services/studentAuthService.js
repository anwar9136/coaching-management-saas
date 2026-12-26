import api from "./api";

export const studentAuthService = {
    getPrograms: () => api.get("/student-auth/programs"),
    sendOtp: (data) => api.post("/student-auth/send-otp", data),
    verifyOtp: (data) => api.post("/student-auth/verify-otp", data),
    resendOtp: (data) => api.post("/student-auth/resend-otp", data),
    activateAccount: (data) => api.post("/student-auth/activate-account", data)
};

export default studentAuthService;
