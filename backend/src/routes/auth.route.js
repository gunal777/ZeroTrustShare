const express = require("express");
const controller = require("../controllers/auth.controller");
const { requireAuth } = require("../middleware/auth.middleware");
const { authLimiter } = require("../middleware/rateLimit.middleware");
const { getTestOtp } = require("../services/email.service");

const router = express.Router();

router.post("/login", authController.login);

router.post("/signup", authController.register);
router.post("/register", authController.register);

router.post("/verify-email", authController.verifyEmail);
router.post("/resend-otp", authController.resendOtp);

router.get("/profile", authMiddleware, authController.getProfile);
router.post("/logout", authMiddleware, authController.logout);

if (process.env.NODE_ENV === "test" && process.env.E2E_TEST_HOOK_SECRET) {
  router.get("/__test__/pending-otp", (req, res) => {
    const secret = req.get("x-test-hook-secret");
    if (secret !== process.env.E2E_TEST_HOOK_SECRET) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    const email = String(req.query.email || "").trim().toLowerCase();
    if (!email.endsWith("@example.test")) {
      return res
        .status(400)
        .json({ success: false, message: "Test emails only" });
    }

    const otp = getTestOtp(email);
    if (!otp) {
      return res
        .status(404)
        .json({ success: false, message: "Pending OTP not found" });
    }

    return res.json({ success: true, email, otp });
  });
}

module.exports = router;