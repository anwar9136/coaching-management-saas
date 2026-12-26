import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, GraduationCap } from 'lucide-react';
import { Card, CardContent } from '../components/ui/Card';
import { studentAuthService } from '../services/studentAuthService';
import StudentRegistrationForm from '../components/student-registration/StudentRegistrationForm';
import StudentOtpVerification from '../components/student-registration/StudentOtpVerification';
import StudentRegistrationSuccess from '../components/student-registration/StudentRegistrationSuccess';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s-]{10,15}$/;
const PINCODE_REGEX = /^\d{6}$/;

const INITIAL_FORM_DATA = {
    fullName: '',
    email: '',
    mobileNumber: '',
    dateOfBirth: '',
    gender: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    guardianName: '',
    guardianRelationship: '',
    fatherName: '',
    fatherMobile: '',
    motherName: '',
    motherMobile: '',
    previousQualification: '',
    schoolOrCollege: '',
    currentClass: '',
    programId: ''
};

const STEPS = [
    { key: 'form', label: 'Application Details' },
    { key: 'otp', label: 'Email Verification' },
    { key: 'success', label: 'Submitted' }
];

const validateRegistrationForm = (formData) => {
    const errors = {};

    const fullName = formData.fullName.trim();
    if (!fullName) {
        errors.fullName = 'Full name is required.';
    } else if (fullName.length < 2) {
        errors.fullName = 'Full name must be at least 2 characters.';
    } else if (fullName.length > 100) {
        errors.fullName = 'Full name cannot exceed 100 characters.';
    }

    const email = formData.email.trim();
    if (!email) {
        errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email)) {
        errors.email = 'Please enter a valid email address.';
    }

    const mobile = formData.mobileNumber.trim();
    if (!mobile) {
        errors.mobileNumber = 'Mobile number is required.';
    } else if (!PHONE_REGEX.test(mobile)) {
        errors.mobileNumber = 'Please enter a valid mobile number (10–15 digits).';
    }

    if (!formData.dateOfBirth) {
        errors.dateOfBirth = 'Date of birth is required.';
    } else {
        const dob = new Date(formData.dateOfBirth);
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (Number.isNaN(dob.getTime())) {
            errors.dateOfBirth = 'Please enter a valid date of birth.';
        } else if (dob > today) {
            errors.dateOfBirth = 'Date of birth cannot be in the future.';
        }
    }

    if (!formData.address.trim()) {
        errors.address = 'Address is required.';
    }
    if (!formData.city.trim()) {
        errors.city = 'City is required.';
    }
    if (!formData.state.trim()) {
        errors.state = 'State is required.';
    }

    const pincode = formData.pincode.trim();
    if (!pincode) {
        errors.pincode = 'Pincode is required.';
    } else if (!PINCODE_REGEX.test(pincode)) {
        errors.pincode = 'Please enter a valid 6-digit pincode.';
    }

    if (!formData.guardianName.trim()) {
        errors.guardianName = 'Guardian name is required.';
    }
    if (!formData.guardianRelationship.trim()) {
        errors.guardianRelationship = 'Relationship with student is required.';
    }

    const fatherMobile = formData.fatherMobile.trim();
    if (fatherMobile && !PHONE_REGEX.test(fatherMobile)) {
        errors.fatherMobile = 'Please enter a valid mobile number.';
    }

    const motherMobile = formData.motherMobile.trim();
    if (motherMobile && !PHONE_REGEX.test(motherMobile)) {
        errors.motherMobile = 'Please enter a valid mobile number.';
    }

    if (!formData.programId) {
        errors.programId = 'Please select a program.';
    }

    return errors;
};

const extractApiError = (err, fallbackMessage) => {
    if (!err?.response) {
        return 'Unable to reach the server. Please check your internet connection and try again.';
    }
    const resData = err.response.data;
    if (resData?.message) {
        return resData.message;
    }
    return fallbackMessage;
};

const StudentRegister = () => {
    const [step, setStep] = useState('form'); // 'form' | 'otp' | 'success'
    const [formData, setFormData] = useState(INITIAL_FORM_DATA);
    const [fieldErrors, setFieldErrors] = useState({});

    const [programs, setPrograms] = useState([]);
    const [catalogLoading, setCatalogLoading] = useState(true);
    const [catalogError, setCatalogError] = useState('');

    const [verifiedEmail, setVerifiedEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [expirySeconds, setExpirySeconds] = useState(0);
    const [resendCooldown, setResendCooldown] = useState(0);

    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');

    // Synchronous ref lock prevents accidental double-submissions before React re-renders
    const inFlightRef = useRef(false);

    const loadPrograms = useCallback(async () => {
        setCatalogLoading(true);
        setCatalogError('');
        try {
            const programsRes = await studentAuthService.getPrograms();
            setPrograms(programsRes.data?.data || []);
        } catch (err) {
            setCatalogError(
                extractApiError(err, 'Failed to load programs. Please try again.')
            );
        } finally {
            setCatalogLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        const fetchInitialPrograms = async () => {
            try {
                const programsRes = await studentAuthService.getPrograms();
                if (!active) return;
                setPrograms(programsRes.data?.data || []);
            } catch (err) {
                if (!active) return;
                setCatalogError(
                    extractApiError(err, 'Failed to load programs. Please try again.')
                );
            } finally {
                if (active) setCatalogLoading(false);
            }
        };
        fetchInitialPrograms();
        return () => {
            active = false;
        };
    }, []);

    // Countdown timers driven by backend expiresInSeconds / cooldownSeconds
    useEffect(() => {
        if (step !== 'otp') return;
        const timer = setInterval(() => {
            setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [step]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        const nextValue = name === 'pincode' ? value.replace(/\D/g, '').slice(0, 6) : value;

        setFormData((prev) => ({ ...prev, [name]: nextValue }));

        setFieldErrors((prev) => {
            if (!prev[name]) return prev;
            const copy = { ...prev };
            delete copy[name];
            return copy;
        });

        if (error) setError('');
    };

    const handleOtpChange = (e) => {
        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
        setOtp(digitsOnly);
        if (error) setError('');
    };

    const applyOtpTimers = (data) => {
        const expSecs = Number(data?.expiresInSeconds);
        const coolSecs = Number(data?.cooldownSeconds);
        setExpirySeconds(Number.isFinite(expSecs) && expSecs > 0 ? expSecs : 300);
        setResendCooldown(Number.isFinite(coolSecs) && coolSecs >= 0 ? coolSecs : 60);
    };

    const buildPayload = () => {
        const payload = {
            fullName: formData.fullName.trim(),
            email: formData.email.trim().toLowerCase(),
            mobileNumber: formData.mobileNumber.trim(),
            dateOfBirth: formData.dateOfBirth,
            address: formData.address.trim(),
            city: formData.city.trim(),
            state: formData.state.trim(),
            pincode: formData.pincode.trim(),
            guardianName: formData.guardianName.trim(),
            guardianRelationship: formData.guardianRelationship.trim(),
            programId: formData.programId
        };

        const optionalKeys = [
            'gender',
            'fatherName',
            'fatherMobile',
            'motherName',
            'motherMobile',
            'previousQualification',
            'schoolOrCollege',
            'currentClass'
        ];
        for (const key of optionalKeys) {
            const trimmed = String(formData[key] || '').trim();
            if (trimmed) payload[key] = trimmed;
        }

        return payload;
    };

    const handleSendOtp = async (e) => {
        e.preventDefault();
        if (inFlightRef.current) return;

        const validationErrors = validateRegistrationForm(formData);
        if (Object.keys(validationErrors).length > 0) {
            setFieldErrors(validationErrors);
            setError('Please fix the highlighted fields before continuing.');
            return;
        }

        inFlightRef.current = true;
        setLoading(true);
        setError('');
        setInfo('');
        setFieldErrors({});

        try {
            const response = await studentAuthService.sendOtp(buildPayload());
            if (response.data?.success) {
                const returnedEmail =
                    response.data.data?.email || formData.email.trim().toLowerCase();
                setVerifiedEmail(returnedEmail);
                setOtp('');
                applyOtpTimers(response.data.data);
                setInfo(
                    response.data.message ||
                        `A 6-digit verification code has been sent to ${returnedEmail}.`
                );
                setStep('otp');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } catch (err) {
            const resData = err.response?.data;
            if (Array.isArray(resData?.errors)) {
                const mapped = {};
                for (const item of resData.errors) {
                    if (item.field) mapped[item.field] = item.message;
                }
                setFieldErrors(mapped);
            }
            if (resData?.code === 'RESEND_COOLDOWN' && resData?.retryAfterSeconds) {
                setResendCooldown(Number(resData.retryAfterSeconds));
            }
            setError(
                extractApiError(err, 'Could not send verification code. Please try again.')
            );
        } finally {
            setLoading(false);
            inFlightRef.current = false;
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        if (inFlightRef.current) return;

        if (!verifiedEmail) {
            setError('Your verification session is missing. Please submit the registration form again.');
            setStep('form');
            return;
        }

        if (otp.length !== 6) {
            setError('Please enter the complete 6-digit verification code.');
            return;
        }

        if (expirySeconds <= 0) {
            setError('This verification code has expired. Please request a new code.');
            return;
        }

        inFlightRef.current = true;
        setLoading(true);
        setError('');
        setInfo('');

        try {
            const response = await studentAuthService.verifyOtp({
                email: verifiedEmail,
                otp
            });
            if (response.data?.success) {
                setOtp('');
                setStep('success');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
        } catch (err) {
            const resData = err.response?.data;
            if (resData?.code === 'OTP_EXPIRED') {
                setExpirySeconds(0);
            }
            if (resData?.code === 'APPLICATION_NOT_FOUND') {
                setInfo('');
            }
            setError(
                extractApiError(err, 'Verification failed. Please check the code and try again.')
            );
        } finally {
            setLoading(false);
            inFlightRef.current = false;
        }
    };

    const handleResendOtp = async () => {
        if (inFlightRef.current || resendCooldown > 0 || resending) return;

        if (!verifiedEmail) {
            setError('Your verification session is missing. Please submit the registration form again.');
            setStep('form');
            return;
        }

        inFlightRef.current = true;
        setResending(true);
        setError('');
        setInfo('');

        try {
            const response = await studentAuthService.resendOtp({
                email: verifiedEmail
            });
            if (response.data?.success) {
                setOtp('');
                applyOtpTimers(response.data.data);
                setInfo(
                    response.data.message ||
                        `A new verification code has been sent to ${verifiedEmail}.`
                );
            }
        } catch (err) {
            const resData = err.response?.data;
            if (resData?.code === 'RESEND_COOLDOWN' && resData?.retryAfterSeconds) {
                setResendCooldown(Number(resData.retryAfterSeconds));
            }
            setError(
                extractApiError(err, 'Could not resend verification code. Please try again.')
            );
        } finally {
            setResending(false);
            inFlightRef.current = false;
        }
    };

    const handleBackToForm = () => {
        if (loading || resending) return;
        setStep('form');
        setOtp('');
        setError('');
        setInfo('');
    };

    const selectedProgramName =
        programs.find((p) => String(p._id) === String(formData.programId))?.name || '';

    const activeStepIndex = STEPS.findIndex((s) => s.key === step);

    return (
        <div className="min-h-screen w-full bg-gradient-to-br from-[#fcfbfa] via-[#faf7ee] to-[#f5eed4]/45 font-sans antialiased text-neutral-800 py-8 px-4 sm:px-6 lg:py-12">
            <div className="max-w-3xl mx-auto space-y-6">
                {/* Brand / Page Header */}
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-2 rounded-full bg-white border border-neutral-200/80 px-3.5 py-1.5 shadow-sm text-xs font-medium text-neutral-700">
                        <GraduationCap className="h-4 w-4 text-neutral-900" />
                        <span>Student Admissions</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-normal tracking-tight text-neutral-900">
                        Student Registration
                    </h1>
                    <p className="text-sm sm:text-base text-neutral-500 max-w-xl mx-auto">
                        Complete your application and verify your email address to submit it for
                        administration review.
                    </p>
                </div>

                {/* Progress Stepper */}
                <nav aria-label="Registration progress" className="max-w-xl mx-auto">
                    <ol className="flex items-center justify-between gap-2">
                        {STEPS.map((item, idx) => {
                            const isCompleted = idx < activeStepIndex;
                            const isCurrent = idx === activeStepIndex;
                            return (
                                <li
                                    key={item.key}
                                    className="flex-1 flex flex-col items-center gap-1.5 text-center"
                                >
                                    <div className="flex items-center w-full">
                                        <div
                                            className={`h-0.5 flex-1 ${
                                                idx === 0
                                                    ? 'bg-transparent'
                                                    : idx <= activeStepIndex
                                                        ? 'bg-neutral-900'
                                                        : 'bg-neutral-200'
                                            }`}
                                        />
                                        <div
                                            className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors ${
                                                isCompleted
                                                    ? 'bg-emerald-500 text-white'
                                                    : isCurrent
                                                        ? 'bg-[#ffdb5c] text-neutral-900 ring-4 ring-[#ffdb5c]/30'
                                                        : 'bg-white border border-neutral-300 text-neutral-400'
                                            }`}
                                        >
                                            {isCompleted ? (
                                                <CheckCircle2 className="h-4 w-4" />
                                            ) : (
                                                idx + 1
                                            )}
                                        </div>
                                        <div
                                            className={`h-0.5 flex-1 ${
                                                idx === STEPS.length - 1
                                                    ? 'bg-transparent'
                                                    : idx < activeStepIndex
                                                        ? 'bg-neutral-900'
                                                        : 'bg-neutral-200'
                                            }`}
                                        />
                                    </div>
                                    <span
                                        className={`text-[11px] sm:text-xs font-medium ${
                                            isCurrent ? 'text-neutral-900' : 'text-neutral-400'
                                        }`}
                                    >
                                        {item.label}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                </nav>

                {/* Main Card */}
                <Card className="bg-white rounded-[2rem] border border-neutral-200/70 shadow-[0_20px_50px_rgba(0,0,0,0.04)] overflow-hidden">
                    <CardContent className="p-6 sm:p-10">
                        {error && (
                            <div
                                role="alert"
                                className="mb-6 flex gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-red-600 text-sm"
                            >
                                <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {step === 'form' && (
                            <StudentRegistrationForm
                                formData={formData}
                                fieldErrors={fieldErrors}
                                programs={programs}
                                catalogLoading={catalogLoading}
                                catalogError={catalogError}
                                onRetryCatalog={loadPrograms}
                                onChange={handleChange}
                                onSubmit={handleSendOtp}
                                loading={loading}
                            />
                        )}

                        {step === 'otp' && (
                            <StudentOtpVerification
                                email={verifiedEmail}
                                otp={otp}
                                onOtpChange={handleOtpChange}
                                expirySeconds={expirySeconds}
                                resendCooldown={resendCooldown}
                                loading={loading}
                                resending={resending}
                                info={info}
                                onVerify={handleVerifyOtp}
                                onResend={handleResendOtp}
                                onBack={handleBackToForm}
                            />
                        )}

                        {step === 'success' && (
                            <StudentRegistrationSuccess
                                email={verifiedEmail}
                                programName={selectedProgramName}
                            />
                        )}
                    </CardContent>
                </Card>

                {/* Footer Links */}
                {step !== 'success' && (
                    <div className="text-center text-sm text-neutral-500 space-y-1">
                        <p>
                            Already have an account?{' '}
                            <Link
                                to="/login"
                                className="font-medium text-neutral-900 hover:underline underline-offset-4"
                            >
                                Sign in
                            </Link>
                        </p>
                        <p className="text-xs">
                            Looking to teach?{' '}
                            <Link
                                to="/register"
                                className="font-medium text-neutral-700 hover:text-neutral-900 hover:underline underline-offset-4"
                            >
                                Apply as Instructor
                            </Link>
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default StudentRegister;
