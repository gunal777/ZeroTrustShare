const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const User = require("../model/User");
const PendingSignup = require("../model/PendingSignup");
const { SESSION_SECONDS } = require("../config/session");
const { sendVerificationOtpEmail } = require("./email.service");

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const PENDING_TTL_MS = 15 * 60 * 1000; // 15 minutes before MongoDB auto-deletes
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

function validateEmail(email) {
  if (
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.length > 254
  ) {
    throw fail("Enter a valid email address.");
  }
  return email.trim().toLowerCase();
}

function validate(email, password, signup) {
  const normalizedEmail = validateEmail(email);

  if (
    typeof password !== "string" ||
    password.length < (signup ? 8 : 1) ||
    Buffer.byteLength(password) > 72
  ) {
    throw fail("Use a password of at least 8 characters and at most 72 bytes.");
  }

  return normalizedEmail;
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
  const normalizedEmail = validate(email, password, true);

  if (typeof name !== "string" || name.trim().length > 80) {
    throw fail("Name must be 80 characters or fewer.");
  }

  if (await User.exists({ email: normalizedEmail })) {
    throw fail("An account with this email already exists.", 409);
  }

  const now = new Date();
  const otp = generateOtp();

  // Upsert pending signup so retrying signup replaces the old unverified attempt
  const existing = await PendingSignup.findOne({ email: normalizedEmail });
  if (existing) {
    existing.name = name.trim();
    existing.password = password;
    existing.otpHash = hashOtp(otp);
    existing.otpExpiresAt = new Date(now.getTime() + OTP_TTL_MS);
    existing.otpAttempts = 0;
    existing.otpLastSentAt = now;
    existing.expiresAt = new Date(now.getTime() + PENDING_TTL_MS);
    await existing.save();
  } else {
    await PendingSignup.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      otpHash: hashOtp(otp),
      otpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
      otpAttempts: 0,
      otpLastSentAt: now,
      expiresAt: new Date(now.getTime() + PENDING_TTL_MS),
    });
  }

  await sendVerificationOtpEmail({
    to: normalizedEmail,
    name: name.trim(),
    otp,
  });

  return {
    pending: true,
    email: normalizedEmail,
    message: "Verification code sent. Please check your email.",
  };
};

exports.loginUser = async ({ email, password }) => {
  const normalizedEmail = validate(email, password, false);

  const user = await User.findOne({ email: normalizedEmail }).select(
    "+password +tokenVersion"
  );

  if (!user || !(await user.comparePassword(password))) {
    throw fail("Invalid email or password.", 401);
  }

  return result(user);
};

exports.verifyEmailOtp = async ({ email, otp }) => {
  const normalizedEmail = validateEmail(email);

  if (typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
    throw fail("Enter the 6-digit verification code.");
  }

  const pending = await PendingSignup.findOne({
    email: normalizedEmail,
  }).select("+password +otpHash");

  if (!pending) {
    throw fail("Signup session expired or not found. Please sign up again.", 400);
  }

  if (pending.otpAttempts >= OTP_MAX_ATTEMPTS) {
    throw fail("Too many failed attempts. Please request a new code.", 429);
  }

  if (pending.otpExpiresAt.getTime() < Date.now()) {
    throw fail("Verification code has expired. Please request a new one.", 400);
  }

  if (!safeHashMatch(pending.otpHash, otp.trim())) {
    pending.otpAttempts += 1;
    await pending.save();
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - pending.otpAttempts);
    throw fail(
      remaining > 0
        ? `Incorrect verification code. ${remaining} attempt(s) left.`
        : "Too many failed attempts. Please request a new code.",
      remaining > 0 ? 400 : 429
    );
  }

  if (await User.exists({ email: normalizedEmail })) {
    await PendingSignup.deleteOne({ _id: pending._id });
    throw fail("An account with this email already exists.", 409);
  }

  const user = await User.create({
    name: pending.name,
    email: pending.email,
    password: pending.password, // Already bcrypt-hashed
    isEmailVerified: true,
  });

  await PendingSignup.deleteOne({ _id: pending._id });

  return result(user);
};

exports.resendVerificationOtp = async ({ email }) => {
  const normalizedEmail = validateEmail(email);

  const pending = await PendingSignup.findOne({ email: normalizedEmail });

  if (!pending) {
    throw fail("No pending signup found for this email. Please sign up again.", 404);
  }

  const now = Date.now();
  if (now - pending.otpLastSentAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    const waitSeconds = Math.ceil(
      (OTP_RESEND_COOLDOWN_MS - (now - pending.otpLastSentAt.getTime())) / 1000
    );
    throw fail(`Please wait ${waitSeconds}s before requesting a new code.`, 429);
  }

  const otp = generateOtp();
  pending.otpHash = hashOtp(otp);
  pending.otpExpiresAt = new Date(now + OTP_TTL_MS);
  pending.otpAttempts = 0;
  pending.otpLastSentAt = new Date(now);
  pending.expiresAt = new Date(now + PENDING_TTL_MS);
  await pending.save();

  await sendVerificationOtpEmail({
    to: pending.email,
    name: pending.name,
    otp,
  });

  return { message: "A new verification code has been sent to your email." };
};

exports.publicUser = publicUser;