const REQUIRED_IN_PROD = ["MONGO_URI", "JWT_SECRET"];

const RECOMMENDED_SERVICE_VARS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "EMAIL_USER",
  "EMAIL_PASS",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
];

exports.validateEnv = (env = process.env) => {
  const isProd = env.NODE_ENV === "production";
  const missingRequired = REQUIRED_IN_PROD.filter(
    (key) => !env[key] || !String(env[key]).trim()
  );

  if (missingRequired.length > 0 && isProd) {
    throw new Error(
      `Missing required production environment variables: ${missingRequired.join(", ")}`
    );
  }

  if (isProd && !env.FRONTEND_URLS && !env.FRONTEND_URL) {
    throw new Error(
      "Missing FRONTEND_URL or FRONTEND_URLS in production CORS configuration"
    );
  }

  const missingRecommended = RECOMMENDED_SERVICE_VARS.filter(
    (key) => !env[key] || !String(env[key]).trim()
  );

  if (missingRecommended.length > 0 && env.NODE_ENV !== "test") {
    console.warn(
      `[env] Optional service variables not configured: ${missingRecommended.join(", ")}`
    );
  }

  return {
    ok: missingRequired.length === 0,
    missingRequired,
    missingRecommended,
  };
};

