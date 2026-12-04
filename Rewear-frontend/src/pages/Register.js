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
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-14 sm:px-6 lg:px-10">
      <div className="w-full max-w-md border border-line bg-white p-8 sm:p-11">
        <div className="border-b border-line pb-6">
          <p className="eyebrow-editorial">Step 0{step} / 02 · Membership</p>
          <h1 className="mt-3 font-serif text-4xl font-normal text-charcoal">
            Join REWEAR
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Begin with Rs. 500 welcome credit toward archival and pre-loved pieces.
          </p>
        </div>

        {step === 1 ? (
          <form onSubmit={handleSendOtp} className="mt-8 space-y-5">
            <div>
              <label
                htmlFor="reg-name"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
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
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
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
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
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
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-medium uppercase tracking-[0.14em] text-charcoal-muted hover:text-charcoal"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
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
              className="btn-primary mt-2 w-full py-4"
            >
              {submitting ? "Sending verification code..." : "Continue with Email OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyAndRegister} className="mt-8 space-y-5">
            <div className="border border-line bg-canvas-subtle p-4 text-xs text-charcoal-soft">
              A 6-digit verification code was sent to{" "}
              <span className="font-medium text-charcoal">{formData.email}</span>.
            </div>

            <div>
              <label
                htmlFor="reg-otp"
                className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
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
                className="input-editorial text-center text-lg font-medium tracking-[0.35em]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || otp.length < 6}
              className="btn-primary w-full py-4"
            >
              {submitting ? "Verifying..." : "Verify & Create Account"}
            </button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-charcoal-muted hover:text-charcoal"
              >
                ← Change email address
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => handleSendOtp()}
                className="font-medium uppercase tracking-[0.12em] text-forest disabled:text-charcoal-muted"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        <p className="mt-7 border-t border-line pt-5 text-center text-xs text-charcoal-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-medium uppercase tracking-[0.12em] text-forest underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
