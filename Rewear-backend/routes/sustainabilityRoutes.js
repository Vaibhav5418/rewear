const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { getMySustainabilityImpact } = require("../controllers/sustainabilityController");

const router = express.Router();

router.get("/me", authMiddleware, getMySustainabilityImpact);

module.exports = router;
