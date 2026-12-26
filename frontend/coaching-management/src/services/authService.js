import api from "./api";

export const authService = {
    register: (data) => api.post('/auth/register', data),
    sendInstructorOtp: (data) => api.post('/auth/instructor/send-otp', data),
    verifyInstructorOtp: (data) => api.post('/auth/instructor/verify-otp', data),
    resendInstructorOtp: (data) => api.post('/auth/instructor/resend-otp', data),
    login: (data) => api.post('/auth/login', data),
    logout: () => api.post('/auth/logout')
}


