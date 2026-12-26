import { Resend } from "resend";

const PLATFORM_NAME = "Coaching Management System";

export class EmailDeliveryError extends Error {
    constructor(message, statusCode = 502) {
        super(message);
        this.name = "EmailDeliveryError";
        this.statusCode = statusCode;
    }
}

let cachedClient = null;
let cachedApiKey = null;

const getResendClient = () => {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
        throw new EmailDeliveryError(
            "Email service is not configured. Missing RESEND_API_KEY.",
            500
        );
    }
    if (!cachedClient || cachedApiKey !== apiKey) {
        cachedClient = new Resend(apiKey);
        cachedApiKey = apiKey;
    }
    return cachedClient;
};

const getFromEmail = () => {
    const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
    if (!fromEmail) {
        throw new EmailDeliveryError(
            "Email service is not configured. Missing RESEND_FROM_EMAIL.",
            500
        );
    }
    return fromEmail;
};

const escapeHtml = (value = "") =>
    String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const buildOtpEmailTemplate = ({
    heading,
    intro,
    otp,
    recipientName,
    expiresInMinutes = 5,
    securityNote
}) => {
    const safeName = recipientName ? escapeHtml(recipientName.trim()) : "there";
    const safeHeading = escapeHtml(heading);
    const safeIntro = escapeHtml(intro);
    const safeOtp = escapeHtml(otp);
    const safeSecurityNote = escapeHtml(
        securityNote ||
            "If you did not request this verification code, please ignore this email. Never share this code with anyone — our team will never ask for your OTP."
    );
    const year = new Date().getFullYear();

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#fcfbfa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fcfbfa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:20px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <tr>
            <td style="background-color:#171717;padding:24px 32px;">
              <p style="margin:0;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#ffdb5c;font-weight:700;">${escapeHtml(PLATFORM_NAME)}</p>
              <h1 style="margin:8px 0 0 0;font-size:22px;font-weight:600;color:#ffffff;line-height:1.3;">${safeHeading}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">Hello ${safeName},</p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#374151;">${safeIntro}</p>

              <div style="background-color:#faf8f2;border:1px dashed #d4c48a;border-radius:14px;padding:24px;text-align:center;margin:0 0 24px 0;">
                <p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#6b7280;">Your Verification Code</p>
                <p style="margin:0;font-size:34px;font-weight:700;letter-spacing:0.28em;color:#111827;font-family:'Courier New',Courier,monospace;">${safeOtp}</p>
              </div>

              <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px 16px;margin:0 0 20px 0;">
                <p style="margin:0;font-size:13px;line-height:1.5;color:#92400e;">
                  <strong>Expires in ${Number(expiresInMinutes)} minutes.</strong> This code can only be used once.
                </p>
              </div>

              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                <strong style="color:#374151;">Security notice:</strong> ${safeSecurityNote}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f9fafb;border-top:1px solid #f3f4f6;padding:18px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">&copy; ${year} ${escapeHtml(PLATFORM_NAME)}. This is an automated message; please do not reply.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = [
        `${PLATFORM_NAME} — ${heading}`,
        "",
        `Hello ${recipientName ? recipientName.trim() : "there"},`,
        "",
        intro,
        "",
        `Verification Code: ${otp}`,
        `This code expires in ${expiresInMinutes} minutes and can only be used once.`,
        "",
        `Security notice: ${
            securityNote ||
            "If you did not request this verification code, please ignore this email. Never share this code with anyone."
        }`
    ].join("\n");

    return { html, text };
};

const PURPOSE_COPY = {
    STUDENT_REGISTRATION: {
        subject: "Verify your email — Student Registration",
        heading: "Verify Your Student Application",
        intro: "Thank you for starting your student registration. Enter the 6-digit verification code below to confirm your email address and submit your application for admin review."
    },
    INSTRUCTOR_REGISTRATION: {
        subject: "Verify your email — Instructor Application",
        heading: "Verify Your Instructor Application",
        intro: "Thank you for applying as an instructor. Enter the 6-digit verification code below to confirm your email address and forward your application to our administration team for review."
    },
    STUDENT_ACTIVATION: {
        subject: "Verify your email — Account Activation",
        heading: "Activate Your Student Account",
        intro: "Use the 6-digit verification code below to verify your email address and activate your student account."
    },
    PASSWORD_RESET: {
        subject: "Password Reset Verification Code",
        heading: "Reset Your Password",
        intro: "We received a request to reset your password. Enter the 6-digit verification code below to continue."
    }
};

/**
 * Send a transactional email via Resend. Never logs OTP contents or secrets.
 */
export const sendOTPEmail = async ({
    to,
    otp,
    purpose,
    recipientName,
    expiresInMinutes = 5,
    subjectOverride,
    headingOverride,
    introOverride
}) => {
    if (!to || !otp) {
        throw new EmailDeliveryError("Recipient email and OTP are required.", 400);
    }

    const client = getResendClient();
    const from = getFromEmail();

    const copy = PURPOSE_COPY[purpose] || {
        subject: `Verification Code — ${PLATFORM_NAME}`,
        heading: "Verify Your Email Address",
        intro: "Enter the 6-digit verification code below to verify your email address."
    };

    const subject = subjectOverride || copy.subject;
    const { html, text } = buildOtpEmailTemplate({
        heading: headingOverride || copy.heading,
        intro: introOverride || copy.intro,
        otp,
        recipientName,
        expiresInMinutes
    });

    let response;
    try {
        response = await client.emails.send({
            from,
            to,
            subject,
            html,
            text
        });
    } catch (err) {
        console.error("Resend SDK request failed:", {
            purpose,
            message: err?.message || "Unknown email provider error"
        });
        throw new EmailDeliveryError(
            "Unable to deliver verification email at this time. Please try again shortly.",
            502
        );
    }

    if (response?.error) {
        console.error("Resend API returned an error:", {
            purpose,
            name: response.error.name,
            message: response.error.message
        });
        throw new EmailDeliveryError(
            "Unable to deliver verification email at this time. Please try again shortly.",
            502
        );
    }

    return {
        messageId: response?.data?.id || null
    };
};

export const sendStudentRegistrationEmail = async ({
    to,
    otp,
    name,
    expiresInMinutes = 5
}) =>
    sendOTPEmail({
        to,
        otp,
        purpose: "STUDENT_REGISTRATION",
        recipientName: name,
        expiresInMinutes
    });

export const sendInstructorRegistrationEmail = async ({
    to,
    otp,
    name,
    expiresInMinutes = 5
}) =>
    sendOTPEmail({
        to,
        otp,
        purpose: "INSTRUCTOR_REGISTRATION",
        recipientName: name,
        expiresInMinutes
    });

/**
 * Send a student account activation email containing a secure one-time link.
 * Never logs the activation URL or raw token.
 */
export const sendStudentActivationEmail = async ({
    to,
    name,
    programName,
    activationUrl,
    expiresInMinutes = 30
}) => {
    if (!to || !activationUrl) {
        throw new EmailDeliveryError("Recipient email and activation URL are required.", 400);
    }

    const client = getResendClient();
    const from = getFromEmail();

    const safeName = name ? escapeHtml(name.trim()) : "Student";
    const safeProgram = programName ? escapeHtml(programName.trim()) : "your selected program";
    const safeUrl = escapeHtml(activationUrl);
    const year = new Date().getFullYear();

    const subject = "Your Admission is Approved — Activate Your Student Account";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Activate Your Student Account</title>
</head>
<body style="margin:0;padding:0;background-color:#fcfbfa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#fcfbfa;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:20px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.04);">
          <tr>
            <td style="background-color:#171717;padding:24px 32px;">
              <p style="margin:0;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#ffdb5c;font-weight:700;">${escapeHtml(PLATFORM_NAME)}</p>
              <h1 style="margin:8px 0 0 0;font-size:22px;font-weight:600;color:#ffffff;line-height:1.3;">Welcome! Activate Your Account</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">Hello ${safeName},</p>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">
                Congratulations! Your admission application for <strong>${safeProgram}</strong> has been approved by our administration team.
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#374151;">
                Click the button below to set your password and activate your student account:
              </p>

              <div style="text-align:center;margin:0 0 24px 0;">
                <a href="${safeUrl}" style="display:inline-block;background-color:#ffdb5c;color:#171717;text-decoration:none;font-weight:600;font-size:15px;padding:14px 30px;border-radius:999px;">
                  Set Password &amp; Activate Account
                </a>
              </div>

              <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px 16px;margin:0 0 20px 0;">
                <p style="margin:0;font-size:13px;line-height:1.5;color:#92400e;">
                  <strong>This link expires in ${Number(expiresInMinutes)} minutes</strong> and can only be used once. If it expires, please contact the administration team to resend a new activation link.
                </p>
              </div>

              <p style="margin:0 0 10px 0;font-size:12px;line-height:1.5;color:#6b7280;">
                If the button doesn&apos;t work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 20px 0;font-size:12px;line-height:1.5;color:#374151;word-break:break-all;">
                ${safeUrl}
              </p>

              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">
                <strong style="color:#374151;">Security notice:</strong> Never share this activation link with anyone. If you did not apply for admission, please ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f9fafb;border-top:1px solid #f3f4f6;padding:18px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">&copy; ${year} ${escapeHtml(PLATFORM_NAME)}. This is an automated message; please do not reply.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = [
        `${PLATFORM_NAME} — Activate Your Student Account`,
        "",
        `Hello ${name ? name.trim() : "Student"},`,
        "",
        `Congratulations! Your admission application for ${programName || "your selected program"} has been approved.`,
        "",
        "Use the link below to set your password and activate your student account:",
        activationUrl,
        "",
        `This link expires in ${expiresInMinutes} minutes and can only be used once.`,
        "",
        "Security notice: Never share this activation link with anyone."
    ].join("\n");

    let response;
    try {
        response = await client.emails.send({
            from,
            to,
            subject,
            html,
            text
        });
    } catch (err) {
        console.error("Resend activation email request failed:", {
            message: err?.message || "Unknown email provider error"
        });
        throw new EmailDeliveryError(
            "Unable to deliver activation email at this time. Please retry sending the activation link.",
            502
        );
    }

    if (response?.error) {
        console.error("Resend API returned an error for activation email:", {
            name: response.error.name,
            message: response.error.message
        });
        throw new EmailDeliveryError(
            "Unable to deliver activation email at this time. Please retry sending the activation link.",
            502
        );
    }

    return {
        messageId: response?.data?.id || null
    };
};

export default {
    sendOTPEmail,
    sendStudentRegistrationEmail,
    sendInstructorRegistrationEmail,
    sendStudentActivationEmail,
    EmailDeliveryError
};
