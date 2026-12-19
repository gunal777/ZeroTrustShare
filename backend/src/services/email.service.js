const { Resend } = require("resend");

const getClient = () => {
  if (!process.env.RESEND_API_KEY) {
    return null;
  }
  return new Resend(process.env.RESEND_API_KEY);
};

const getFromAddress = () =>
  process.env.RESEND_FROM_EMAIL || "ZeroTrustShare <onboarding@resend.dev>";

exports.sendVerificationOtpEmail = async ({ to, name, otp }) => {
  const client = getClient();
  const greeting = name ? `Hi ${name},` : "Hi,";

  if (!client) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV EMAIL] OTP for ${to}: ${otp}`);
      return { sent: true, devMode: true };
    }
    throw Object.assign(new Error("Email service is not configured."), {
      statusCode: 500,
    });
  }

  const { error } = await client.emails.send({
    from: getFromAddress(),
    to,
    subject: "Verify your ZeroTrustShare email",
    text: `${greeting}\n\nYour ZeroTrustShare verification code is: ${otp}\n\nThis code expires in 5 minutes. If you did not create an account, you can ignore this email.`,
    html: `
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

  if (error) {
    throw Object.assign(new Error("Failed to send verification email."), {
      statusCode: 502,
      cause: error,
    });
  }

  return { sent: true };
};