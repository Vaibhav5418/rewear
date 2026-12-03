import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useToast } from "../context/ToastContext";
import { evaluatePassword } from "../utils/password";

function Register() {
  const [step, setStep] = useState(1);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "user",
  });
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const { checks, isStrong } = evaluatePassword(formData.password);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    if (!isStrong) {
      toast.error("Please meet all password strength requirements.");
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/send-otp", { email: formData.email });
      toast.success("Verification OTP sent to your email");
      setCooldown(60);
      setStep(2);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to send OTP"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/auth/register", { ...formData, otp: otp.trim() });
      toast.success("Account created! Please sign in.");
      navigate("/login");
    } catch (err) {
      toast.error(getErrorMessage(err, "Registration failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md rounded-3xl border border-stone-border bg-white p-8 shadow-editorial sm:p-10">
        <div className="text-center">
          <span className="inline-flex rounded-full bg-forest-tint px-3 py-1 text-xs font-semibold uppercase tracking-wider text-forest">
            Step {step} of 2
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold text-charcoal">
            Join ReWear
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Start with Rs. 500 circular wallet credit to discover curated pre-loved fashion.
          </p>
        </div>

        {step === 1 ? (
          <form onSubmit={handleSendOtp} className="mt-8 space-y-4">
            <div>
              <label
                htmlFor="reg-name"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Full Name
              </label>
              <input
                id="reg-name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Aarav Mehta"
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Email Address
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="you@example.com"
                required
                className="input-editorial"
              />
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Create a strong password"
                  required
                  className="input-editorial pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-charcoal-muted hover:text-charcoal"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <ul className="space-y-1 rounded-2xl border border-stone-border bg-canvas-subtle p-3.5 text-xs">
              {checks.map((check) => (
                <li
                  key={check.id}
                  className={`flex items-center gap-2 ${
                    check.pass ? "font-semibold text-forest" : "text-charcoal-muted"
                  }`}
                >
                  <span>{check.pass ? "✓" : "•"}</span>
                  <span>{check.label}</span>
                </li>
              ))}
            </ul>

            <button
              type="submit"
              disabled={submitting || !isStrong}
              className="btn-primary mt-2 w-full py-3.5"
            >
              {submitting ? "Sending verification code..." : "Continue with Email OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyAndRegister} className="mt-8 space-y-4">
            <div className="rounded-2xl border border-stone-border bg-canvas-subtle p-4 text-xs text-charcoal-soft">
              We sent a 6-digit verification code to{" "}
              <span className="font-semibold text-charcoal">{formData.email}</span>.
            </div>

            <div>
              <label
                htmlFor="reg-otp"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-charcoal-soft"
              >
                6-Digit OTP
              </label>
              <input
                id="reg-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                required
                className="input-editorial text-center text-lg font-bold tracking-[0.35em]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || otp.length < 6}
              className="btn-primary w-full py-3.5"
            >
              {submitting ? "Verifying..." : "Verify & Create Account"}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="font-medium text-charcoal-muted hover:text-charcoal"
              >
                ← Change email address
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => handleSendOtp()}
                className="font-semibold text-forest disabled:text-charcoal-muted"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-charcoal-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-forest hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
