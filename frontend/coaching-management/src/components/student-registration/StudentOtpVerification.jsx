import {
    ShieldCheck,
    Clock,
    RotateCcw,
    ArrowLeft,
    Loader2,
    Info
} from 'lucide-react';
import { Button } from '../ui/Button';

const formatCountdown = (seconds) => {
    const safe = Math.max(0, seconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const StudentOtpVerification = ({
    email,
    otp,
    onOtpChange,
    expirySeconds,
    resendCooldown,
    loading,
    resending,
    info,
    onVerify,
    onResend,
    onBack
}) => {
    const canResend = resendCooldown <= 0 && !resending && !loading;

    return (
        <form onSubmit={onVerify} noValidate className="space-y-6 max-w-md mx-auto">
            <div className="text-center space-y-2">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-[#faf6e6] border border-[#f0e5bc] flex items-center justify-center">
                    <ShieldCheck className="h-7 w-7 text-neutral-900" />
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
                    Verify Your Email
                </h2>
                <p className="text-sm text-neutral-500">
                    Enter the 6-digit verification code sent to{' '}
                    <span className="font-medium text-neutral-800 break-all">{email}</span>
                </p>
            </div>

            {info && (
                <div className="flex gap-2.5 rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-emerald-700 text-sm">
                    <ShieldCheck className="h-5 w-5 mt-0.5 shrink-0" />
                    <span>{info}</span>
                </div>
            )}

            <div className="space-y-2">
                <label
                    htmlFor="student-otp-input"
                    className="block text-xs font-medium text-neutral-500 text-center"
                >
                    6-Digit Verification Code
                </label>
                <input
                    id="student-otp-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    name="otp"
                    value={otp}
                    onChange={onOtpChange}
                    maxLength={6}
                    disabled={loading}
                    placeholder="000000"
                    className="w-full h-14 bg-white border border-neutral-200 rounded-2xl px-4 text-center font-mono text-2xl font-semibold tracking-[0.45em] text-neutral-900 placeholder:text-neutral-300 focus:outline-none focus:ring-4 focus:ring-neutral-900/[0.04] focus:border-neutral-400 transition-all disabled:opacity-60"
                />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <div
                    className={`flex items-center gap-1.5 font-medium ${
                        expirySeconds > 0 ? 'text-neutral-600' : 'text-red-600'
                    }`}
                >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>
                        {expirySeconds > 0
                            ? `Code expires in ${formatCountdown(expirySeconds)}`
                            : 'Code expired — please request a new one'}
                    </span>
                </div>

                {resendCooldown > 0 ? (
                    <span className="text-neutral-400 font-medium">
                        Resend available in {resendCooldown}s
                    </span>
                ) : (
                    <button
                        type="button"
                        onClick={onResend}
                        disabled={!canResend}
                        className="inline-flex items-center gap-1 font-medium text-neutral-900 hover:underline underline-offset-4 disabled:text-neutral-400 disabled:no-underline disabled:cursor-not-allowed transition-colors"
                    >
                        <RotateCcw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                        {resending ? 'Sending...' : 'Resend OTP'}
                    </button>
                )}
            </div>

            <div className="rounded-xl bg-amber-50/80 border border-amber-200/70 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed">
                <Info className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <p>
                    Verifying your email only confirms your contact address. Your admission will
                    remain <strong>pending admin approval</strong> until reviewed.
                </p>
            </div>

            <div className="space-y-3 pt-1">
                <Button
                    type="submit"
                    disabled={loading || resending || otp.length !== 6 || expirySeconds <= 0}
                    className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-60"
                >
                    {loading ? (
                        <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Verifying OTP...
                        </>
                    ) : (
                        'Verify Email & Submit Application'
                    )}
                </Button>

                <button
                    type="button"
                    onClick={onBack}
                    disabled={loading || resending}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900 py-2 disabled:opacity-50 transition-colors"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to registration form
                </button>
            </div>
        </form>
    );
};

export default StudentOtpVerification;
