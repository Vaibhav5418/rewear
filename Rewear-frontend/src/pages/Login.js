import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

function Login() {
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const toast = useToast();

  const from = location.state?.from?.pathname;

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post("/auth/login", formData);
      const { token, user } = res.data;
      login(token, user);
      toast.success(`Welcome back, ${user.name}`);

      if (from) {
        navigate(from, { replace: true });
      } else if (user.role === "admin") {
        navigate("/admin", { replace: true });
      } else {
        navigate("/", { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Login failed. Please check your credentials."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-7xl items-center justify-center px-4 py-14 sm:px-6 lg:px-10">
      <div className="w-full max-w-md border border-line bg-white p-8 sm:p-11">
        <div className="border-b border-line pb-6">
          <p className="eyebrow-editorial">Member Access</p>
          <h1 className="mt-3 font-serif text-4xl font-normal text-charcoal">
            Sign in to REWEAR
          </h1>
          <p className="mt-2 text-sm text-charcoal-muted">
            Access your wardrobe, saved pieces, wallet balance, and order archive.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1.5 block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
            >
              Email Address
            </label>
            <input
              id="login-email"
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
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-[10px] font-medium uppercase tracking-[0.18em] text-olive"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-[11px] font-medium uppercase tracking-[0.12em] text-forest hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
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

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-3 w-full py-4"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-7 border-t border-line pt-5 text-center text-xs text-charcoal-muted">
          New to REWEAR?{" "}
          <Link to="/register" className="font-medium uppercase tracking-[0.12em] text-forest underline underline-offset-4">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
