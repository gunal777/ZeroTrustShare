const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

// Only populated during test runs when E2E_TEST_HOOK_SECRET is explicitly enabled.
const testOtpByEmail = new Map();

const isTestHookEnabled = () =>
  process.env.NODE_ENV === "test" && Boolean(process.env.E2E_TEST_HOOK_SECRET);

const getSender = () => ({
  name: process.env.BREVO_SENDER_NAME || "ZeroTrustShare",
  email: process.env.BREVO_SENDER_EMAIL,
});

async function sendEmail({
  to,
  toName,
  subject,
  textContent,
  htmlContent,
  devLog,
}) {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = getSender();

  if (!apiKey || !sender.email) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV EMAIL] ${devLog || subject} -> ${to}`);
      return { sent: true, devMode: true };
    }
    throw Object.assign(new Error("Email service is not configured."), {
      statusCode: 500,
      code: "EMAIL_CONFIG_MISSING",
    });
  }

  let response;
  try {
    response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to, ...(toName ? { name: toName } : {}) }],
        subject,
        textContent,
        htmlContent,
      }),
    });
  } catch (err) {
    console.error("Brevo network error:", err);
    throw Object.assign(new Error("Failed to send email."), {
      statusCode: 502,
      code: "EMAIL_SEND_FAILED",
      cause: err,
    });
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Brevo API error:", JSON.stringify(data, null, 2));
    throw Object.assign(new Error(data.message || "Failed to send email."), {
      statusCode: 502,
      code: data.code || "BREVO_ERROR",
      cause: data,
    });
  }

  console.log(`[BREVO] Email queued for ${to}, messageId: ${data.messageId}`);
  return { sent: true, id: data.messageId };
}

exports.sendVerificationOtpEmail = async ({ to, name, otp }) => {
  if (isTestHookEnabled() && typeof to === "string") {
    testOtpByEmail.set(to.trim().toLowerCase(), String(otp));
  }

  const greeting = name ? `Hi ${name},` : "Hi,";

  return sendEmail({
    to,
    toName: name,
    subject: "Verify your ZeroTrustShare email",
    devLog: `OTP: ${otp}`,
    textContent: `${greeting}\n\nYour ZeroTrustShare verification code is: ${otp}\n\nThis code expires in 5 minutes. If you did not create an account, you can ignore this email.`,
    htmlContent: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin-bottom: 12px;">Verify your email</h2>
        <p>${greeting}</p>
        <p>Use the verification code below to confirm your ZeroTrustShare account:</p>
        <div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 14px 20px; background: #f1f5f9; border-radius: 8px; text-align: center; margin: 20px 0;">
          ${otp}
        </div>
        <p style="font-size: 13px; color: #475569;">This code expires in <strong>5 minutes</strong>. If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
};

exports.getTestOtp = (email) => {
  if (!isTestHookEnabled() || typeof email !== "string") return null;
  return testOtpByEmail.get(email.trim().toLowerCase()) || null;
};

exports.sendShareNotificationEmail = async ({
  to,
  senderName,
  fileName,
  shareUrl,
  allowDownload,
  expiresAt,
  isPasswordProtected,
}) => {
  const who = senderName ? senderName : "Someone";
  const accessLabel = allowDownload ? "Preview & Download" : "Preview only";
  const expiryText = new Date(expiresAt).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const passwordNoteText = isPasswordProtected
    ? "\nPassword required: Ask the sender for the password separately."
    : "";
  const passwordNoteHtml = isPasswordProtected
    ? `<p style="margin: 8px 0 0; font-size: 13px; color: #b45309;"><strong>Password protected:</strong> Ask the sender for the password through a separate channel.</p>`
    : "";

  return sendEmail({
    to,
    subject: `${who} shared a file with you on ZeroTrustShare`,
    devLog: `Share link for "${fileName}": ${shareUrl}`,
    textContent: `Hi,\n\n${who} shared a file with you via ZeroTrustShare:\n\nFile: ${fileName}\nAccess: ${accessLabel}\nExpires: ${expiryText}${passwordNoteText}\n\nOpen file: ${shareUrl}\n\nIf you weren't expecting this file, you can ignore this email.`,
    htmlContent: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin-bottom: 12px;">A file was shared with you</h2>
        <p><strong>${who}</strong> shared a secure file with you via ZeroTrustShare.</p>
        <div style="background: #f1f5f9; border-radius: 8px; padding: 14px 16px; margin: 18px 0; font-size: 14px;">
          <p style="margin: 0 0 6px;"><strong>File:</strong> ${fileName}</p>
          <p style="margin: 0 0 6px;"><strong>Access:</strong> ${accessLabel}</p>
          <p style="margin: 0;"><strong>Expires:</strong> ${expiryText}</p>
          ${passwordNoteHtml}
        </div>
        <a href="${shareUrl}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; margin-top: 6px;">
          Open shared file
        </a>
        <p style="font-size: 12px; color: #64748b; margin-top: 20px;">If the button doesn't work, copy and paste this link:<br/>${shareUrl}</p>
      </div>
    `,
  });
};