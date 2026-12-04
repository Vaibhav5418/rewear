import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { evaluatePassword } from "../utils/password";

function ForgotPassword() {
  const navigate = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const { checks, isStrong } = evaluatePassword(newPassword);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password/send-otp", { email });
      toast.success(
        res.data?.message || "If an account exists, a reset code has been sent."
      );
      setCooldown(60);
      setStep(2);
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to send verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password/verify-otp", {
        email,
        otp: otp.trim(),
      });
      setResetToken(res.data.resetToken);
      toast.success("Code verified. Choose a strong new password.");
      setStep(3);
    } catch (err) {
      toast.error(getErrorMessage(err, "Invalid or expired verification code."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!isStrong) {
      toast.error("Please meet all password strength requirements.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password/reset", {
        resetToken,
        newPassword,
      });
      toast.success(res.data?.message || "Password reset successfully!");
      navigate("/login", { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to reset password."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-14 sm:px-6 lg:px-10">
      <div className="w-full max-w-md border border-line bg-white p-8 sm:p-11">
        <div className="border-b border-line pb-6">
          <p className="eyebrow-editorial">Step {step} of 3 · Account Recovery</p>
          <h1 className="mt-3 font-serif text-4xl font-normal text-charcoal">
            Reset Password
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            {step === 1
              ? "Enter your registered email to receive a 6-digit verification code."
              : step === 2
              ? "Enter the 6-digit OTP sent to your email address."
              : "Set a strong new password. All older sessions will be signed out."}
          </p>
        </div>

        {/* Step 1 */}
        {step === 1 && (
          <form onSubmit={handleRequestOtp} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="fp-email"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
              >
                Email Address
              </label>
              <input
                id="fp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="input-editorial"
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-4">
              {submitting ? "Sending Code..." : "Send Verification OTP"}
            </button>
          </form>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="mt-8 space-y-5">
            <div className="border border-line bg-canvas-subtle p-4 text-xs text-charcoal-soft">
              Code requested for <strong className="text-charcoal">{email}</strong>. Expires in 10 minutes.
            </div>

            <div>
              <label
                htmlFor="fp-otp"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
              >
                6-Digit Verification Code
              </label>
              <input
                id="fp-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                required
                className="input-editorial text-center text-lg font-medium tracking-[0.35em]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || otp.length < 6}
              className="btn-primary w-full py-4"
            >
              {submitting ? "Verifying..." : "Verify Code"}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-charcoal-muted hover:text-charcoal"
              >
                ← Change email
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => handleRequestOtp()}
                className="font-medium uppercase tracking-[0.12em] text-forest disabled:text-charcoal-muted"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        {/* Step 3 */}
        {step === 3 && (
          <form onSubmit={handleResetPassword} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="fp-new-pwd"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="fp-new-pwd"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Create a strong password"
                  required
                  className="input-editorial pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium uppercase tracking-[0.14em] text-charcoal-muted hover:text-charcoal"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="fp-confirm-pwd"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
              >
                Confirm New Password
              </label>
              <input
                id="fp-confirm-pwd"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                required
                className="input-editorial"
              />
            </div>

            <ul className="space-y-1.5 border border-line bg-canvas-subtle p-4 text-xs">
              {checks.map((check) => (
                <li
                  key={check.id}
                  className={`flex items-center gap-2 ${
                    check.pass ? "font-medium text-forest" : "text-charcoal-muted"
                  }`}
                >
                  <span>{check.pass ? "✓" : "·"}</span>
                  <span>{check.label}</span>
                </li>
              ))}
            </ul>

            <button
              type="submit"
              disabled={submitting || !isStrong}
              className="btn-primary w-full py-4"
            >
              {submitting ? "Updating Password..." : "Reset Password"}
            </button>
          </form>
        )}

        <p className="mt-7 border-t border-line pt-5 text-center text-xs text-charcoal-muted">
          Remembered your password?{" "}
          <Link to="/login" className="font-medium uppercase tracking-[0.12em] text-forest underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default ForgotPassword;
