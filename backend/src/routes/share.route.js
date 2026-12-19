const express = require("express");
const controller = require("../controllers/share.controller");
const auth = require("../middleware/auth.middleware");
const { requireVerifiedEmail } = auth;

const router = express.Router();

router.get("/", auth, requireVerifiedEmail, controller.listShareLinks);
router.post("/", auth, requireVerifiedEmail, controller.createShareLink);
router.delete("/:token", auth, requireVerifiedEmail, controller.revokeShareLink);
router.post("/:token/revoke", auth, requireVerifiedEmail, controller.revokeShareLink);

router.get("/:token", controller.accessSharedFile);
router.post("/:token/preview", controller.streamPreview);
router.post("/:token/download", controller.downloadSharedFile);
router.post("/:token/access", controller.downloadSharedFile);

module.exports = router;