const service = require("../services/auth.service");
const User = require("../model/User");
const {
  COOKIE_NAME,
  SESSION_SECONDS,
  cookieOptions,
} = require("../config/session");

const authenticate = (method, status) => async (req, res) => {
  const { user, token } = await service[method](req.body || {});

  res.cookie(COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: SESSION_SECONDS * 1000,
  });

  res.status(status).json({ success: true, user });
};

const login = authenticate("loginUser", 200);

const register = async (req, res) => {
  const data = await service.registerUser(req.body || {});
  res.status(202).json({ success: true, ...data });
};

const verifyEmail = authenticate("verifyEmailOtp", 200);

const resendOtp = async (req, res) => {
  const result = await service.resendVerificationOtp(req.body || {});
  res.status(200).json({ success: true, ...result });
};

const getProfile = (req, res) => {
  res.json({ success: true, user: service.publicUser(req.user) });
};

const logout = async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });

  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ success: true });
};

module.exports = {
  login,
  register,
  verifyEmail,
  resendOtp,
  getProfile,
  logout,
};