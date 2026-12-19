const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const User = require("../model/User");
const { SESSION_SECONDS } = require("../config/session");
const { sendVerificationOtpEmail } = require("./email.service");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;

const fail = (message, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  isEmailVerified: Boolean(user.isEmailVerified),
  createdAt: user.createdAt,
});

function generateOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(otp) {
  return crypto.createHash("sha256").update(String(otp)).digest("hex");
}

function safeHashMatch(storedHash, incomingOtp) {
  if (!storedHash || typeof incomingOtp !== "string") return false;
  const incomingHash = hashOtp(incomingOtp);
  const a = Buffer.from(storedHash, "hex");
  const b = Buffer.from(incomingHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function validate(email, password, signup) {
  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.length > 254
  ) {
    throw fail("Enter a valid email address.");
  }

  if (
    typeof password !== "string" ||
    password.length < (signup ? 8 : 1) ||
    Buffer.byteLength(password) > 72
  ) {
    throw fail("Use a password of at least 8 characters and at most 72 bytes.");
  }
}

function result(user) {
  return {
    user: publicUser(user),
    token: jwt.sign(
      {
        id: user._id.toString(),
        version: user.tokenVersion || 0,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: SESSION_SECONDS,
        issuer: "zerotrust-vault",
        audience: "zerotrust-app",
        algorithm: "HS256",
      }
    ),
  };
}

exports.registerUser = async ({ email, password, name = "" }) => {
  validate(email, password, true);

  if (typeof name !== "string" || name.trim().length > 80) {
    throw fail("Name must be 80 characters or fewer.");
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (await User.exists({ email: normalizedEmail })) {
    throw fail("An account with this email already exists.", 409);
  }

  const otp = generateOtp();
  const now = new Date();

  const user = await User.create({
    email: normalizedEmail,
    password,
    name: name.trim(),
    isEmailVerified: false,
    emailOtpHash: hashOtp(otp),
    emailOtpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
    emailOtpAttempts: 0,
    emailOtpLastSentAt: now,
  });

  await sendVerificationOtpEmail({
    to: user.email,
    name: user.name,
    otp,
  });

  return result(user);
};

exports.loginUser = async ({ email, password }) => {
  validate(email, password, false);

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+password +tokenVersion");

  if (!user || !(await user.comparePassword(password))) {
    throw fail("Invalid email or password.", 401);
  }

  return result(user);
};

exports.verifyEmailOtp = async ({ email, otp }) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw fail("Enter a valid email address.");
  }
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
    throw fail("Enter the 6-digit verification code.");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+tokenVersion +emailOtpHash +emailOtpExpiresAt +emailOtpAttempts");

  if (!user) {
    throw fail("Invalid email or verification code.", 400);
  }

  if (user.isEmailVerified) {
    return result(user);
  }

  if (!user.emailOtpHash || !user.emailOtpExpiresAt) {
    throw fail("No active verification code. Please request a new one.", 400);
  }

  if (user.emailOtpAttempts >= OTP_MAX_ATTEMPTS) {
    throw fail("Too many failed attempts. Please request a new code.", 429);
  }

  if (user.emailOtpExpiresAt.getTime() < Date.now()) {
    throw fail("Verification code has expired. Please request a new one.", 400);
  }

  if (!safeHashMatch(user.emailOtpHash, otp.trim())) {
    user.emailOtpAttempts += 1;
    await user.save();
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - user.emailOtpAttempts);
    throw fail(
      remaining > 0
        ? `Incorrect verification code. ${remaining} attempt(s) left.`
        : "Too many failed attempts. Please request a new code.",
      remaining > 0 ? 400 : 429
    );
  }

  user.isEmailVerified = true;
  user.emailOtpHash = null;
  user.emailOtpExpiresAt = null;
  user.emailOtpAttempts = 0;
  await user.save();

  return result(user);
};

exports.resendVerificationOtp = async ({ email }) => {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw fail("Enter a valid email address.");
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select("+emailOtpLastSentAt");

  if (!user) {
    // Avoid revealing whether an email exists
    return { message: "If the account exists, a verification code has been sent." };
  }

  if (user.isEmailVerified) {
    throw fail("This email is already verified.", 400);
  }

  const now = Date.now();
  if (
    user.emailOtpLastSentAt &&
    now - user.emailOtpLastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    const waitSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (now - user.emailOtpLastSentAt.getTime())) / 1000
    );
    throw fail(`Please wait ${waitSeconds}s before requesting a new code.`, 429);
  }

  const otp = generateOtp();
  user.emailOtpHash = hashOtp(otp);
  user.emailOtpExpiresAt = new Date(now + OTP_TTL_MS);
  user.emailOtpAttempts = 0;
  user.emailOtpLastSentAt = new Date(now);
  await user.save();

  await sendVerificationOtpEmail({
    to: user.email,
    name: user.name,
    otp,
  });

  return { message: "A new verification code has been sent to your email." };
};

exports.publicUser = publicUser;