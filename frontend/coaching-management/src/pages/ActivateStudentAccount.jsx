import { useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    Lock,
    Eye,
    EyeOff,
    CheckCircle2,
    AlertCircle,
    Loader2,
    ShieldCheck,
    GraduationCap
} from "lucide-react";
import { Card, CardContent } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { studentAuthService } from "../services/studentAuthService";

const ActivateStudentAccount = () => {
    const [searchParams] = useSearchParams();
    // Read activation token strictly from URL memory — never store in localStorage/sessionStorage
    const token = (searchParams.get("token") || "").trim();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    const inFlightRef = useRef(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (inFlightRef.current) return;

        const nextErrors = {};
        if (!password) {
            nextErrors.password = "Please enter a new password.";
        } else if (password.length < 6) {
            nextErrors.password = "Password must be at least 6 characters long.";
        }

        if (!confirmPassword) {
            nextErrors.confirmPassword = "Please confirm your password.";
        } else if (password !== confirmPassword) {
            nextErrors.confirmPassword = "Passwords do not match.";
        }

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            setError("Please fix the highlighted fields below.");
            return;
        }

        inFlightRef.current = true;
        setLoading(true);
        setError("");
        setFieldErrors({});

        try {
            const response = await studentAuthService.activateAccount({
                token,
                password,
                confirmPassword
            });
            if (response.data?.success) {
                setPassword("");
                setConfirmPassword("");
                setSuccess(true);
            }
        } catch (err) {
            if (!err?.response) {
                setError(
                    "Unable to reach the server. Please check your internet connection and try again."
                );
            } else {
                setError(
                    err.response.data?.message ||
                        "Could not activate your account. The link may be invalid or expired."
                );
            }
        } finally {
            setLoading(false);
            inFlightRef.current = false;
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-[#fcfbfa] via-[#faf7ee] to-[#f5eed4]/50 font-sans antialiased text-neutral-800 p-4">
            <Card className="w-full max-w-md bg-white rounded-[2rem] border border-neutral-200/70 shadow-[0_20px_50px_rgba(0,0,0,0.04)] overflow-hidden">
                <CardContent className="p-6 sm:p-10 space-y-6">
                    <div className="text-center space-y-2">
                        <div className="inline-flex items-center gap-2 rounded-full bg-neutral-50 border border-neutral-200/80 px-3 py-1 text-xs font-medium text-neutral-700">
                            <GraduationCap className="h-4 w-4 text-neutral-900" />
                            <span>Student Account Setup</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-normal tracking-tight text-neutral-900">
                            {success ? "Account Activated!" : "Activate Your Account"}
                        </h1>
                        {!success && (
                            <p className="text-sm text-neutral-500">
                                Create a secure password to activate your student account.
                            </p>
                        )}
                    </div>

                    {success ? (
                        <div className="text-center space-y-5 py-2">
                            <div className="mx-auto h-16 w-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
                            </div>
                            <p className="text-sm text-neutral-600 leading-relaxed">
                                Your student account has been activated successfully. You can now
                                sign in using your registered email and new password.
                            </p>
                            <Link to="/login" className="block w-full pt-2">
                                <Button className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm">
                                    Go to Sign In
                                </Button>
                            </Link>
                        </div>
                    ) : !token ? (
                        <div className="space-y-5">
                            <div
                                role="alert"
                                className="flex gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-sm text-red-600"
                            >
                                <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                                <span>
                                    No activation token was found in this link. Please open the
                                    complete link from your approval email or contact the
                                    administration team for a new link.
                                </span>
                            </div>
                            <Link to="/login" className="block w-full">
                                <Button variant="secondary" className="w-full h-11 rounded-full">
                                    Back to Sign In
                                </Button>
                            </Link>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                            {error && (
                                <div
                                    role="alert"
                                    className="flex gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-sm text-red-600"
                                >
                                    <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <div>
                                <label
                                    htmlFor="new-password"
                                    className="block text-xs font-medium text-neutral-600 mb-1.5"
                                >
                                    New Password
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-neutral-400 pointer-events-none" />
                                    <input
                                        id="new-password"
                                        type={showPassword ? "text" : "password"}
                                        value={password}
                                        onChange={(e) => {
                                            setPassword(e.target.value);
                                            if (fieldErrors.password) {
                                                setFieldErrors((prev) => ({
                                                    ...prev,
                                                    password: undefined
                                                }));
                                            }
                                            if (error) setError("");
                                        }}
                                        placeholder="Minimum 6 characters"
                                        autoComplete="new-password"
                                        disabled={loading}
                                        className={`w-full h-11 bg-white border rounded-xl pl-10 pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 transition-all ${
                                            fieldErrors.password
                                                ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                                                : "border-neutral-200 focus:border-neutral-400 focus:ring-neutral-900/[0.04]"
                                        }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword((prev) => !prev)}
                                        aria-label={showPassword ? "Hide password" : "Show password"}
                                        className="absolute right-3 top-3 text-neutral-400 hover:text-neutral-700"
                                    >
                                        {showPassword ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                                {fieldErrors.password && (
                                    <p className="mt-1 text-xs text-red-600">
                                        {fieldErrors.password}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label
                                    htmlFor="confirm-password"
                                    className="block text-xs font-medium text-neutral-600 mb-1.5"
                                >
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-neutral-400 pointer-events-none" />
                                    <input
                                        id="confirm-password"
                                        type={showConfirmPassword ? "text" : "password"}
                                        value={confirmPassword}
                                        onChange={(e) => {
                                            setConfirmPassword(e.target.value);
                                            if (fieldErrors.confirmPassword) {
                                                setFieldErrors((prev) => ({
                                                    ...prev,
                                                    confirmPassword: undefined
                                                }));
                                            }
                                            if (error) setError("");
                                        }}
                                        placeholder="Re-enter your password"
                                        autoComplete="new-password"
                                        disabled={loading}
                                        className={`w-full h-11 bg-white border rounded-xl pl-10 pr-10 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 transition-all ${
                                            fieldErrors.confirmPassword
                                                ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                                                : "border-neutral-200 focus:border-neutral-400 focus:ring-neutral-900/[0.04]"
                                        }`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                                        aria-label={
                                            showConfirmPassword ? "Hide password" : "Show password"
                                        }
                                        className="absolute right-3 top-3 text-neutral-400 hover:text-neutral-700"
                                    >
                                        {showConfirmPassword ? (
                                            <EyeOff className="h-4 w-4" />
                                        ) : (
                                            <Eye className="h-4 w-4" />
                                        )}
                                    </button>
                                </div>
                                {fieldErrors.confirmPassword && (
                                    <p className="mt-1 text-xs text-red-600">
                                        {fieldErrors.confirmPassword}
                                    </p>
                                )}
                            </div>

                            <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3 flex items-start gap-2 text-xs text-neutral-600">
                                <ShieldCheck className="h-4 w-4 text-neutral-500 mt-0.5 shrink-0" />
                                <span>
                                    This activation link is single-use and expires 30 minutes after
                                    it was sent.
                                </span>
                            </div>

                            <Button
                                type="submit"
                                disabled={loading}
                                className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm disabled:opacity-60"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Activating Account...
                                    </>
                                ) : (
                                    "Activate Account"
                                )}
                            </Button>

                            <p className="text-center text-xs text-neutral-500">
                                Already activated?{" "}
                                <Link
                                    to="/login"
                                    className="font-medium text-neutral-900 hover:underline underline-offset-4"
                                >
                                    Sign in
                                </Link>
                            </p>
                        </form>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default ActivateStudentAccount;
