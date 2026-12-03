const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "No token provided" });
    }

    const token = authHeader.split(" ")[1];
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ message: "Server configuration error" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }
    if (user.isSuspended) {
      return res.status(403).json({
        message: user.suspendedReason
          ? `Account suspended: ${user.suspendedReason}`
          : "Your account has been suspended by an administrator.",
      });
    }
    if (
      user.passwordChangedAt &&
      decoded.iat &&
      decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000
    ) {
      return res.status(401).json({
        message: "Session expired after password change. Please sign in again.",
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Token is invalid" });
  }
};
