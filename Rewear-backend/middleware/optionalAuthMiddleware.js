const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ") || !process.env.JWT_SECRET) {
      return next();
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (
      user &&
      !user.isSuspended &&
      !(
        user.passwordChangedAt &&
        decoded.iat &&
        decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000
      )
    ) {
      req.user = user;
    }
  } catch {
    // Public route: ignore invalid/expired tokens and continue as guest
  }
  next();
};
