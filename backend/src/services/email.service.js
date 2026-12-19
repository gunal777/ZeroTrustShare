const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

const getSender = () => ({
  name: process.env.BREVO_SENDER_NAME || "ZeroTrustShare",
  email: process.env.BREVO_SENDER_EMAIL,
});

exports.sendVerificationOtpEmail = async ({ to, name, otp }) => {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = getSender();
  const greeting = name ? `Hi ${name},` : "Hi,";

  if (!apiKey || !sender.email) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV EMAIL] OTP for ${to}: ${otp}`);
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
        to: [{ email: to, ...(name ? { name } : {}) }],
        subject: "Verify your ZeroTrustShare email",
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
      }),
    });
  } catch (err) {
    console.error("Brevo network error:", err);
    throw Object.assign(new Error("Failed to send verification email."), {
      statusCode: 502,
      code: "EMAIL_SEND_FAILED",
      cause: err,
    });
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("Brevo API error:", JSON.stringify(data, null, 2));
    throw Object.assign(
      new Error(data.message || "Failed to send verification email."),
      {
        statusCode: 502,
        code: data.code || "BREVO_ERROR",
        cause: data,
      }
    );
  }

  console.log(`[BREVO] Email queued for ${to}, messageId: ${data.messageId}`);
  return { sent: true, id: data.messageId };
};