export function evaluatePassword(password = "") {
  const pwd = String(password);
  const checks = [
    { id: "length", label: "At least 8 characters", pass: pwd.length >= 8 },
    { id: "upper", label: "One uppercase letter", pass: /[A-Z]/.test(pwd) },
    { id: "lower", label: "One lowercase letter", pass: /[a-z]/.test(pwd) },
    { id: "digit", label: "One number", pass: /\d/.test(pwd) },
    { id: "special", label: "One special character", pass: /[^A-Za-z0-9]/.test(pwd) },
  ];

  const isStrong = checks.every((c) => c.pass);
  return { checks, isStrong };
}
