import api from "./api";

export const studentApplicationService = {
    getAll: ({ status = "PENDING_APPROVAL", search = "" } = {}) => {
        const params = { status };
        if (search.trim()) params.search = search.trim();
        return api.get("/student-applications", { params });
    },
    getById: (id) => api.get(`/student-applications/${id}`),
    approve: (id) => api.patch(`/student-applications/${id}/approve`),
    reject: (id, rejectionReason) =>
        api.patch(`/student-applications/${id}/reject`, { rejectionReason }),
    resendActivation: (id) => api.post(`/student-applications/${id}/resend-activation`),
    retryAccountSetup: (id) => api.post(`/student-applications/${id}/retry-account-setup`)
};

export default studentApplicationService;
