# ReWear — Sustainable Circular Fashion Marketplace

ReWear is a full-stack second-hand fashion marketplace built with **React**, **Tailwind CSS**, **Express 5**, **MongoDB/Mongoose**, **Cloudinary**, **Nodemailer**, and **Razorpay**.

---

## Architecture Overview

- **`Rewear-frontend`**: React 19 SPA with route-level code splitting, warm editorial design system (`Manrope` + `Inter`, warm off-white, charcoal, forest green), Auth/Wishlist/Cart/Notification contexts, `/shop` filtered catalog with server-side pagination, `/item/:id` gallery & swap proposals, `/cart` & `/checkout` (Razorpay + Wallet), `/orders`, `/seller/:id`, `/messages`, `/exchanges`, `/dashboard`, and `/admin`.
- **`Rewear-backend`**: Express 5 REST + SSE API with JWT auth & account suspension enforcement, Cloudinary stream uploads, atomic reservation locking for unique 1-of-1 garments, Razorpay signature + raw-body webhook verification, direct messaging, real-time SSE notifications, sustainability metrics, optional Redis caching with in-memory fallback, and Swagger/OpenAPI docs.

---

## Quick Start

### 1. Backend Setup
```bash
cd Rewear-backend
npm install
cp .env.example .env   # Fill in MONGO_URI, JWT_SECRET, CLOUDINARY_*, EMAIL_*, and optional RAZORPAY_* / REDIS_URL
npm run seed           # Optional: seed 12 curated items across existing non-admin users
npm start              # Runs on http://localhost:5000
```

Interactive API documentation is available at:
- Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI JSON: `http://localhost:5000/api/docs.json`

### 2. Frontend Setup
```bash
cd Rewear-frontend
npm install
cp .env.example .env   # Set REACT_APP_BASE_URL=http://localhost:5000/api
npm start              # Runs on http://localhost:3000
```

---

## Testing & Verification

```bash
# Backend unit & integration tests (Node built-in test runner)
cd Rewear-backend
npm test

# Frontend component tests & production bundle
cd ../Rewear-frontend
npm test -- --watchAll=false
npm run build
```

---

## Deployment Checklist

1. **Backend (Render / Railway / Fly.io)**:
   - Start command: `npm start`
   - Configure all variables from `Rewear-backend/.env.example`, setting `FRONTEND_URLS` to your deployed frontend origin(s).
   - Point Razorpay webhook to `https://<your-backend-domain>/api/orders/webhook`.
2. **Frontend (Vercel / Netlify)**:
   - Build command: `npm run build`, output directory: `build`.
   - Set `REACT_APP_BASE_URL=https://<your-backend-domain>/api`.
   - SPA routing rewrites are preconfigured via `Rewear-frontend/vercel.json` and `Rewear-frontend/public/_redirects`.
