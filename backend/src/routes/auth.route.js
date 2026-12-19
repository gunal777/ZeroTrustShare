const express = require("express");
const authController = require("../controllers/auth.controller");
const authMiddleware = require("../middleware/auth.middleware");

const router = express.Router();

router.post("/login", authController.login);

router.post("/signup", authController.register);
router.post("/register", authController.register);

router.post("/verify-email", authController.verifyEmail);
router.post("/resend-otp", authController.resendOtp);

router.get("/profile", authMiddleware, authController.getProfile);
router.post("/logout", authMiddleware, authController.logout);

module.exports = router;