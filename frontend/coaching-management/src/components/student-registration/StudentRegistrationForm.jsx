import {
    User,
    Mail,
    Phone,
    Calendar,
    MapPin,
    Users,
    BookOpen,
    GraduationCap,
    Info,
    AlertCircle,
    Loader2,
    RefreshCw
} from 'lucide-react';
import { Button } from '../ui/Button';

const GENDER_OPTIONS = [
    { value: '', label: 'Select gender (optional)' },
    { value: 'MALE', label: 'Male' },
    { value: 'FEMALE', label: 'Female' },
    { value: 'OTHER', label: 'Other' },
    { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' }
];

const inputClass = (hasError) =>
    `w-full h-11 bg-white border rounded-xl px-3.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-4 transition-all ${
        hasError
            ? 'border-red-300 focus:border-red-400 focus:ring-red-100'
            : 'border-neutral-200 focus:border-neutral-400 focus:ring-neutral-900/[0.04]'
    }`;

const labelClass = 'block text-xs font-medium text-neutral-600 mb-1.5';

const FieldError = ({ message }) =>
    message ? (
        <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{message}</span>
        </p>
    ) : null;

const SectionHeader = ({ icon: Icon, title, subtitle }) => (
    <div className="flex items-start gap-3 pb-3 border-b border-neutral-100">
        <div className="h-9 w-9 rounded-xl bg-[#faf6e6] border border-[#f0e5bc] flex items-center justify-center shrink-0">
            <Icon className="h-4.5 w-4.5 text-neutral-800" />
        </div>
        <div>
            <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
            <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>
        </div>
    </div>
);

const StudentRegistrationForm = ({
    formData,
    fieldErrors,
    programs,
    catalogLoading,
    catalogError,
    onRetryCatalog,
    onChange,
    onSubmit,
    loading
}) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const selectedProgram = programs.find(
        (program) => String(program._id) === String(formData.programId)
    );

    return (
        <form onSubmit={onSubmit} noValidate className="space-y-8">
            {/* Catalog loading / error banner */}
            {catalogError && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl bg-red-50 border border-red-100 p-4 text-sm text-red-600">
                    <div className="flex items-start gap-2.5">
                        <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
                        <span>{catalogError}</span>
                    </div>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={onRetryCatalog}
                        disabled={catalogLoading}
                        className="shrink-0"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${catalogLoading ? 'animate-spin' : ''}`} />
                        Retry
                    </Button>
                </div>
            )}

            {/* 1. Student Details */}
            <section className="space-y-4">
                <SectionHeader
                    icon={User}
                    title="Student Details"
                    subtitle="Enter your personal and contact information"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="fullName" className={labelClass}>
                            Full Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="fullName"
                            name="fullName"
                            type="text"
                            value={formData.fullName}
                            onChange={onChange}
                            placeholder="Enter your full name"
                            autoComplete="name"
                            className={inputClass(fieldErrors.fullName)}
                        />
                        <FieldError message={fieldErrors.fullName} />
                    </div>

                    <div>
                        <label htmlFor="email" className={labelClass}>
                            Email Address <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <Mail className="absolute left-3.5 top-3 h-4 w-4 text-neutral-400 pointer-events-none" />
                            <input
                                id="email"
                                name="email"
                                type="email"
                                value={formData.email}
                                onChange={onChange}
                                placeholder="student@example.com"
                                autoComplete="email"
                                className={`${inputClass(fieldErrors.email)} pl-10`}
                            />
                        </div>
                        <FieldError message={fieldErrors.email} />
                    </div>

                    <div>
                        <label htmlFor="mobileNumber" className={labelClass}>
                            Mobile Number <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <Phone className="absolute left-3.5 top-3 h-4 w-4 text-neutral-400 pointer-events-none" />
                            <input
                                id="mobileNumber"
                                name="mobileNumber"
                                type="tel"
                                value={formData.mobileNumber}
                                onChange={onChange}
                                placeholder="+91 9876543210"
                                autoComplete="tel"
                                className={`${inputClass(fieldErrors.mobileNumber)} pl-10`}
                            />
                        </div>
                        <FieldError message={fieldErrors.mobileNumber} />
                    </div>

                    <div>
                        <label htmlFor="dateOfBirth" className={labelClass}>
                            Date of Birth <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <Calendar className="absolute left-3.5 top-3 h-4 w-4 text-neutral-400 pointer-events-none" />
                            <input
                                id="dateOfBirth"
                                name="dateOfBirth"
                                type="date"
                                max={todayStr}
                                value={formData.dateOfBirth}
                                onChange={onChange}
                                className={`${inputClass(fieldErrors.dateOfBirth)} pl-10`}
                            />
                        </div>
                        <FieldError message={fieldErrors.dateOfBirth} />
                    </div>

                    <div>
                        <label htmlFor="gender" className={labelClass}>
                            Gender
                        </label>
                        <select
                            id="gender"
                            name="gender"
                            value={formData.gender}
                            onChange={onChange}
                            className={inputClass(fieldErrors.gender)}
                        >
                            {GENDER_OPTIONS.map((option) => (
                                <option key={option.value || 'empty'} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                        <FieldError message={fieldErrors.gender} />
                    </div>

                    <div className="sm:col-span-2">
                        <label htmlFor="address" className={labelClass}>
                            Address <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                            <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-neutral-400 pointer-events-none" />
                            <input
                                id="address"
                                name="address"
                                type="text"
                                value={formData.address}
                                onChange={onChange}
                                placeholder="House/Flat No., Street, Area"
                                autoComplete="street-address"
                                className={`${inputClass(fieldErrors.address)} pl-10`}
                            />
                        </div>
                        <FieldError message={fieldErrors.address} />
                    </div>

                    <div>
                        <label htmlFor="city" className={labelClass}>
                            City <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="city"
                            name="city"
                            type="text"
                            value={formData.city}
                            onChange={onChange}
                            placeholder="City"
                            autoComplete="address-level2"
                            className={inputClass(fieldErrors.city)}
                        />
                        <FieldError message={fieldErrors.city} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="state" className={labelClass}>
                                State <span className="text-red-500">*</span>
                            </label>
                            <input
                                id="state"
                                name="state"
                                type="text"
                                value={formData.state}
                                onChange={onChange}
                                placeholder="State"
                                autoComplete="address-level1"
                                className={inputClass(fieldErrors.state)}
                            />
                            <FieldError message={fieldErrors.state} />
                        </div>

                        <div>
                            <label htmlFor="pincode" className={labelClass}>
                                Pincode <span className="text-red-500">*</span>
                            </label>
                            <input
                                id="pincode"
                                name="pincode"
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                value={formData.pincode}
                                onChange={onChange}
                                placeholder="560001"
                                autoComplete="postal-code"
                                className={inputClass(fieldErrors.pincode)}
                            />
                            <FieldError message={fieldErrors.pincode} />
                        </div>
                    </div>
                </div>
            </section>

            {/* 2. Guardian Details */}
            <section className="space-y-4">
                <SectionHeader
                    icon={Users}
                    title="Guardian Details"
                    subtitle="Primary guardian contact information (parent fields optional)"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label htmlFor="guardianName" className={labelClass}>
                            Guardian Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="guardianName"
                            name="guardianName"
                            type="text"
                            value={formData.guardianName}
                            onChange={onChange}
                            placeholder="Guardian full name"
                            className={inputClass(fieldErrors.guardianName)}
                        />
                        <FieldError message={fieldErrors.guardianName} />
                    </div>

                    <div>
                        <label htmlFor="guardianRelationship" className={labelClass}>
                            Relationship with Student <span className="text-red-500">*</span>
                        </label>
                        <input
                            id="guardianRelationship"
                            name="guardianRelationship"
                            type="text"
                            value={formData.guardianRelationship}
                            onChange={onChange}
                            placeholder="e.g., Father, Mother, Uncle"
                            className={inputClass(fieldErrors.guardianRelationship)}
                        />
                        <FieldError message={fieldErrors.guardianRelationship} />
                    </div>

                    <div>
                        <label htmlFor="fatherName" className={labelClass}>
                            Father&apos;s Name
                        </label>
                        <input
                            id="fatherName"
                            name="fatherName"
                            type="text"
                            value={formData.fatherName}
                            onChange={onChange}
                            placeholder="Optional"
                            className={inputClass(fieldErrors.fatherName)}
                        />
                    </div>

                    <div>
                        <label htmlFor="fatherMobile" className={labelClass}>
                            Father&apos;s Mobile
                        </label>
                        <input
                            id="fatherMobile"
                            name="fatherMobile"
                            type="tel"
                            value={formData.fatherMobile}
                            onChange={onChange}
                            placeholder="Optional"
                            className={inputClass(fieldErrors.fatherMobile)}
                        />
                        <FieldError message={fieldErrors.fatherMobile} />
                    </div>

                    <div>
                        <label htmlFor="motherName" className={labelClass}>
                            Mother&apos;s Name
                        </label>
                        <input
                            id="motherName"
                            name="motherName"
                            type="text"
                            value={formData.motherName}
                            onChange={onChange}
                            placeholder="Optional"
                            className={inputClass(fieldErrors.motherName)}
                        />
                    </div>

                    <div>
                        <label htmlFor="motherMobile" className={labelClass}>
                            Mother&apos;s Mobile
                        </label>
                        <input
                            id="motherMobile"
                            name="motherMobile"
                            type="tel"
                            value={formData.motherMobile}
                            onChange={onChange}
                            placeholder="Optional"
                            className={inputClass(fieldErrors.motherMobile)}
                        />
                        <FieldError message={fieldErrors.motherMobile} />
                    </div>
                </div>
            </section>

            {/* 3. Academic Details */}
            <section className="space-y-4">
                <SectionHeader
                    icon={GraduationCap}
                    title="Academic Details"
                    subtitle="Select the program you are applying to — includes all subjects and lectures in that program"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                        <label htmlFor="programId" className={labelClass}>
                            Program <span className="text-red-500">*</span>
                        </label>
                        <select
                            id="programId"
                            name="programId"
                            value={formData.programId}
                            onChange={onChange}
                            disabled={catalogLoading || programs.length === 0}
                            className={inputClass(fieldErrors.programId)}
                        >
                            <option value="">
                                {catalogLoading
                                    ? 'Loading programs...'
                                    : programs.length === 0
                                        ? 'No programs available'
                                        : 'Select a program'}
                            </option>
                            {programs.map((program) => (
                                <option key={program._id} value={program._id}>
                                    {program.name}
                                </option>
                            ))}
                        </select>
                        <FieldError message={fieldErrors.programId} />
                    </div>

                    {selectedProgram && (
                        <div className="sm:col-span-2 rounded-xl bg-neutral-50 border border-neutral-200/80 p-3.5 text-xs text-neutral-600 flex items-start gap-2.5">
                            <BookOpen className="h-4 w-4 text-neutral-500 mt-0.5 shrink-0" />
                            <div>
                                <p className="font-medium text-neutral-800">{selectedProgram.name}</p>
                                <p className="mt-0.5 leading-relaxed">
                                    {selectedProgram.description ||
                                        'Enrolling in this program grants access to all subjects (courses) and lectures under it once approved.'}
                                </p>
                            </div>
                        </div>
                    )}

                    <div>
                        <label htmlFor="previousQualification" className={labelClass}>
                            Previous Qualification
                        </label>
                        <input
                            id="previousQualification"
                            name="previousQualification"
                            type="text"
                            value={formData.previousQualification}
                            onChange={onChange}
                            placeholder="e.g., 10th Pass, 12th Science (optional)"
                            className={inputClass(fieldErrors.previousQualification)}
                        />
                    </div>

                    <div>
                        <label htmlFor="schoolOrCollege" className={labelClass}>
                            School / College
                        </label>
                        <input
                            id="schoolOrCollege"
                            name="schoolOrCollege"
                            type="text"
                            value={formData.schoolOrCollege}
                            onChange={onChange}
                            placeholder="Current or last institution (optional)"
                            className={inputClass(fieldErrors.schoolOrCollege)}
                        />
                    </div>

                    <div>
                        <label htmlFor="currentClass" className={labelClass}>
                            Current Class / Year
                        </label>
                        <input
                            id="currentClass"
                            name="currentClass"
                            type="text"
                            value={formData.currentClass}
                            onChange={onChange}
                            placeholder="e.g., Class 11, B.Sc 1st Year (optional)"
                            className={inputClass(fieldErrors.currentClass)}
                        />
                    </div>
                </div>
            </section>

            {/* Important notice about email verification vs admission approval */}
            <div className="rounded-2xl bg-amber-50/80 border border-amber-200/70 p-4 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
                <Info className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                <p>
                    <strong>Please note:</strong> Verifying your email with the OTP submits your
                    application for review — it does <strong>not</strong> mean your admission is
                    approved. Our administration team will review your application and contact you
                    with the next steps.
                </p>
            </div>

            <div className="pt-1">
                <Button
                    type="submit"
                    disabled={loading || catalogLoading || programs.length === 0}
                    className="w-full h-12 bg-[#ffdb5c] hover:bg-[#ffd338] text-neutral-900 border-0 rounded-full text-[15px] font-medium shadow-sm transition-all duration-200 active:scale-[0.99] disabled:opacity-60"
                >
                    {loading ? (
                        <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Sending OTP...
                        </>
                    ) : (
                        'Send OTP'
                    )}
                </Button>
            </div>
        </form>
    );
};

export default StudentRegistrationForm;
