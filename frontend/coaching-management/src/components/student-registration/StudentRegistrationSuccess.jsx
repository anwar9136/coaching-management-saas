import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, MailCheck } from 'lucide-react';
import { Button } from '../ui/Button';

const StudentRegistrationSuccess = ({ email, programName }) => {
    return (
        <div className="py-6 max-w-lg mx-auto text-center space-y-6">
            <div className="mx-auto h-16 w-16 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
            </div>

            <div className="space-y-2">
                <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
                    Application Submitted!
                </h2>
                <p className="text-sm text-neutral-600 leading-relaxed">
                    Your email has been successfully verified and your application has been
                    submitted. Your admission is currently pending admin approval. You will receive
                    further communication once your application is reviewed.
                </p>
            </div>

            <div className="rounded-2xl bg-neutral-50 border border-neutral-200/80 p-5 text-left space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-neutral-500">Email Status</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full text-xs">
                        <MailCheck className="h-3.5 w-3.5" />
                        Verified
                    </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                    <span className="text-neutral-500">Application Status</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full text-xs">
                        <Clock className="h-3.5 w-3.5" />
                        Pending Admin Approval
                    </span>
                </div>

                {email && (
                    <div className="flex items-center justify-between gap-4 border-t border-neutral-200/70 pt-3">
                        <span className="text-neutral-500 shrink-0">Registered Email</span>
                        <span className="font-medium text-neutral-900 truncate">{email}</span>
                    </div>
                )}

                {programName && (
                    <div className="flex items-center justify-between gap-4">
                        <span className="text-neutral-500 shrink-0">Program</span>
                        <span className="font-medium text-neutral-900 text-right">{programName}</span>
                    </div>
                )}
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-200/60 p-3.5 text-xs text-amber-900 leading-relaxed">
                Email verification confirms your contact address only — it does not create a
                student login or confirm admission. Please wait for our administration team to
                review your application.
            </div>

            <div className="pt-2">
                <Link to="/login" className="inline-block w-full sm:w-auto">
                    <Button className="w-full sm:w-56 h-11 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-sm font-medium shadow-sm transition-all">
                        Back to Sign In
                    </Button>
                </Link>
            </div>
        </div>
    );
};

export default StudentRegistrationSuccess;
