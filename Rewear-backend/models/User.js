const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, unique: true, required: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    points: { type: Number, default: 500, min: 0 },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    bio: { type: String, trim: true, maxlength: 400, default: "" },
    location: { type: String, trim: true, maxlength: 100, default: "" },
    avatar: { type: String, trim: true, default: "" },
    ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    isSuspended: { type: Boolean, default: false },
    suspendedReason: { type: String, trim: true, default: "" },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockUntil: { type: Date },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
