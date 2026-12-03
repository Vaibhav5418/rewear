const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getPublicProfile, updateMyProfile } = require("../controllers/userController");

const router = express.Router();

router.get("/profile/:id", getPublicProfile);
router.patch("/profile", authMiddleware, updateMyProfile);

module.exports = router;
