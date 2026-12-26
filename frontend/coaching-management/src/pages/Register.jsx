import { useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { Link } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
    User,
    Mail,
    Lock,
    AlertCircle,
    CheckCircle2,
    ShieldCheck,
    Clock,
    RotateCcw,
    ArrowLeft
} from 'lucide-react';

const formatCountdown = (seconds) => {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const Register = () => {
    const [step, setStep] = useState('form'); // 'form' | 'otp' | 'success'
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        role: 'instructor',
    });
    const [verifiedEmail, setVerifiedEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [expirySeconds, setExpirySeconds] = useState(0);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState('');

    // Tick down OTP expiration and resend cooldown every second while on the OTP step
    useEffect(() => {
        if (step !== 'otp') return;
        const timer = setInterval(() => {
            setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [step]);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleOtpChange = (e) => {
        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
        setOtp(digitsOnly);
    };

    const startOtpTimers = (data) => {
        const expSecs = Number(data?.expiresInSeconds) || 300;
        const coolSecs = Number(data?.cooldownSeconds) || 60;
        setExpirySeconds(expSecs);
        setResendCooldown(coolSecs);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setInfo('');
        try {
            const response = await authService.sendInstructorOtp({
                name: formData.name,
                email: formData.email,
                password: formData.password,
            });
            if (response.data?.success) {
                const returnedEmail = response.data.data?.email || formData.email.trim().toLowerCase();
                setVerifiedEmail(returnedEmail);
                setOtp('');
                startOtpTimers(response.data.data);
                setInfo(`A 6-digit verification code has been sent to ${returnedEmail}.`);
                setStep('otp');
            }
        } catch (err) {
            const resData = err.response?.data;
            if (resData?.code === 'RESEND_COOLDOWN' && resData?.retryAfterSeconds) {
                setResendCooldown(Number(resData.retryAfterSeconds));
            }
            setError(resData?.message || 'Registration failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        if (otp.length !== 6) {
            setError('Please enter the 6-digit verification code sent to your email.');
            return;
        }
        if (expirySeconds <= 0) {
            setError('Verification code has expired. Please request a new code.');
            return;
        }

        setLoading(true);
        setError('');
        setInfo('');
        try {
            const response = await authService.verifyInstructorOtp({
                email: verifiedEmail,
                otp,
            });
            if (response.data?.success) {
                setStep('success');
            }
        } catch (err) {
            const resData = err.response?.data;
            setError(resData?.message || 'Failed to verify code. Please try again.');
            if (resData?.code === 'OTP_EXPIRED') {
                setExpirySeconds(0);
            }
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending) return;

        setResending(true);
        setError('');
        setInfo('');
        try {
            const response = await authService.resendInstructorOtp({
                email: verifiedEmail,
            });
            if (response.data?.success) {
                setOtp('');
                startOtpTimers(response.data.data);
                setInfo(`A new verification code has been sent to ${verifiedEmail}.`);
            }
        } catch (err) {
            const resData = err.response?.data;
            if (resData?.code === 'RESEND_COOLDOWN' && resData?.retryAfterSeconds) {
                setResendCooldown(Number(resData.retryAfterSeconds));
            }
            setError(resData?.message || 'Could not resend verification code. Please try again.');
        } finally {
            setResending(false);
        }
    };

    const handleBackToForm = () => {
        setStep('form');
        setOtp('');
        setError('');
        setInfo('');
    };

    return (
        <div className="min-h-screen w-full flex bg-[#fcfbfa] font-sans antialiased text-neutral-800 p-3 lg:p-4 gap-4">

            {/* Left Section: Clean Warm Premium Form Panel */}
            <div className="w-full lg:w-[45%] flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 xl:px-20 bg-gradient-to-br from-neutral-50 via-neutral-50/80 to-[#f6f2e2]/40 rounded-[2.5rem]">
                <Card className="w-full max-w-md mx-auto border-0 shadow-none bg-transparent">
                    <CardHeader className="text-left px-0 pt-0 pb-8">
                        <CardTitle className="text-3xl font-normal tracking-tight text-neutral-900 sm:text-4xl">
                            {step === 'otp' ? 'Verify Your Email' : 'Apply as Instructor'}
                        </CardTitle>
                        <CardDescription className="text-neutral-500 text-base mt-2">
                            {step === 'otp'
                                ? 'Enter the 6-digit code we sent to confirm your email address'
                                : step === 'success'
                                    ? 'Your email verification is complete'
                                    : 'Join our platform to manage and deliver your lectures'}
                        </CardDescription>
                    </CardHeader>

                    <CardContent className="px-0 pb-0">
                        {error && (
                            <div className="mb-6 flex gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-red-600 text-sm">
                                <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                                <span>{error}</span>
                            </div>
                        )}

                        {info && step === 'otp' && !error && (
                            <div className="mb-6 flex gap-3 rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-emerald-700 text-sm">
                                <ShieldCheck className="h-5 w-5 mt-0.5 flex-shrink-0" />
                                <span>{info}</span>
                            </div>
                        )}

                        {step === 'success' ? (
                            <div className="py-6 flex flex-col items-center text-center">
                                <div className="h-16 w-16 rounded-full bg-green-50 flex items-center justify-center mb-5">
                                    <CheckCircle2 className="h-10 w-10 text-green-500" />
                                </div>
                                <h4 className="text-xl font-semibold text-neutral-900">Application Submitted!</h4>
                                <p className="text-neutral-600 mt-3 text-sm leading-relaxed">
                                    Your email has been verified and your instructor application has been submitted successfully. Our administration team will review your application.
                                </p>
                                <div className="mt-8 w-full">
                                    <Link to="/login" className="block w-full">
                                        <Button className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm transition-all duration-200">
                                            Go to Sign In
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        ) : step === 'otp' ? (
                            <form onSubmit={handleVerifyOtp} className="space-y-5">
                                <div className="space-y-2">
                                    <label className="text-xs font-medium text-neutral-400 block ml-1">
                                        6-Digit Verification Code
                                    </label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="one-time-code"
                                        name="otp"
                                        value={otp}
                                        onChange={handleOtpChange}
                                        required
                                        maxLength={6}
                                        placeholder="000000"
                                        className="w-full h-14 bg-white/90 border border-neutral-200/80 rounded-2xl px-4 text-center font-mono text-2xl font-semibold tracking-[0.45em] text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.04] focus:border-neutral-400 transition-all shadow-[0_2px_6px_rgba(0,0,0,0.02)]"
                                    />
                                </div>

                                <div className="flex items-center justify-between text-xs px-1">
                                    <div className={`flex items-center gap-1.5 font-medium ${expirySeconds > 0 ? 'text-neutral-600' : 'text-red-500'}`}>
                                        <Clock className="h-4 w-4" />
                                        <span>
                                            {expirySeconds > 0
                                                ? `Code expires in ${formatCountdown(expirySeconds)}`
                                                : 'Code expired'}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleResendOtp}
                                        disabled={resendCooldown > 0 || resending}
                                        className="inline-flex items-center gap-1 font-medium text-neutral-900 hover:underline underline-offset-4 disabled:text-neutral-400 disabled:no-underline disabled:cursor-not-allowed transition-colors"
                                    >
                                        <RotateCcw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                                        {resending
                                            ? 'Sending...'
                                            : resendCooldown > 0
                                                ? `Resend in ${resendCooldown}s`
                                                : 'Resend OTP'}
                                    </button>
                                </div>

                                <div className="pt-2 space-y-3">
                                    <Button
                                        type="submit"
                                        disabled={loading || otp.length !== 6 || expirySeconds <= 0}
                                        className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-60 disabled:scale-100"
                                    >
                                        {loading ? 'Verifying...' : 'Verify OTP'}
                                    </Button>

                                    <button
                                        type="button"
                                        onClick={handleBackToForm}
                                        className="w-full inline-flex items-center justify-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900 py-2 transition-colors"
                                    >
                                        <ArrowLeft className="h-4 w-4" />
                                        Edit application details
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-neutral-400 block ml-1">Full Name</label>
                                    <div className="relative">
                                        <User className="absolute left-4 top-3.5 h-5 w-5 text-neutral-400" />
                                        <input
                                            type="text"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleChange}
                                            required
                                            className="w-full h-12 bg-white/90 border border-neutral-200/60 rounded-full pl-11 pr-4 text-neutral-900 text-[15px] placeholder:text-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.03] focus:border-neutral-400 transition-all shadow-[0_2px_6px_rgba(0,0,0,0.01)]"
                                            placeholder="John Doe"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-neutral-400 block ml-1">Email Address</label>
                                    <div className="relative">
                                        <Mail className="absolute left-4 top-3.5 h-5 w-5 text-neutral-400" />
                                        <input
                                            type="email"
                                            name="email"
                                            value={formData.email}
                                            onChange={handleChange}
                                            required
                                            className="w-full h-12 bg-white/90 border border-neutral-200/60 rounded-full pl-11 pr-4 text-neutral-900 text-[15px] placeholder:text-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.03] focus:border-neutral-400 transition-all shadow-[0_2px_6px_rgba(0,0,0,0.01)]"
                                            placeholder="name@example.com"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-neutral-400 block ml-1">Password</label>
                                    <div className="relative">
                                        <Lock className="absolute left-4 top-3.5 h-5 w-5 text-neutral-400" />
                                        <input
                                            type="password"
                                            name="password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            required
                                            minLength={6}
                                            className="w-full h-12 bg-white/90 border border-neutral-200/60 rounded-full pl-11 pr-4 text-neutral-900 text-[15px] placeholder:text-neutral-400 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.03] focus:border-neutral-400 transition-all shadow-[0_2px_6px_rgba(0,0,0,0.01)]"
                                            placeholder="Min. 6 characters"
                                        />
                                    </div>
                                </div>

                                <div className="pt-2">
                                    <Button
                                        type="submit"
                                        disabled={loading}
                                        className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-70 disabled:scale-100"
                                    >
                                        {loading ? 'Sending Verification Code...' : 'Submit Application'}
                                    </Button>
                                </div>
                            </form>
                        )}
                    </CardContent>

                    {step !== 'success' && (
                        <CardFooter className="px-0 pt-8 pb-0 border-0">
                            <p className="text-sm text-neutral-500 text-center lg:text-left w-full">
                                Already have an account?{' '}
                                <Link to="/login" className="font-medium text-neutral-900 hover:underline underline-offset-4 transition-all">
                                    Sign in
                                </Link>
                            </p>
                        </CardFooter>
                    )}
                </Card>
            </div>

            {/* Right Section */}
            <div className="hidden lg:flex w-[55%] bg-neutral-900 relative items-center justify-center overflow-hidden rounded-[2.5rem]">
                <img
                    src="/register-bg.jpg"
                    alt="Workspace Analytics Platform"
                    className="w-full h-full object-cover"
                />
            </div>

        </div>
    );
};

export default Register;
