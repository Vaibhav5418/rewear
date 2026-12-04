# ReWear — Quiet-Luxury Sustainable Fashion Marketplace

ReWear is a full-stack circular fashion marketplace built with **React 19**, **Tailwind CSS**, **GSAP**, **React Three Fiber / Three.js**, **Express 5**, **MongoDB/Mongoose**, **Cloudinary**, **Nodemailer**, and **Razorpay**.

---

## Visual Identity & Storefront Highlights

- **Quiet-Luxury Editorial System:** `Cormorant Garamond` serif display headings paired with `Inter` sans-serif UI typography, warm ivory (`#FAF8F4`) & linen (`#F2EDE4`) surfaces, deep forest (`#1B3B2E`), muted olive (`#6B705C`), charcoal ink (`#191917`), hairline borders, and rectilinear controls across all **17 routes**.
- **Interactive Hero Lookbook (`Hero3DStage`):** Features Women's & Men's lookbook tabs with GSAP transitions and curated local studio portraits (`Rewear-frontend/public/images/`). Supports optional custom 3D `.glb` runway models at `Rewear-frontend/public/models/women-look.glb` and `men-look.glb` (rendered via lazy-loaded `HeroStudioCanvas` with `Lightformer` studio lighting, WebGL error boundary, and reduced-motion fallbacks).
- **Category-Matched Media Fallbacks (`src/utils/image.js`):** Listings with missing or broken images automatically render a category-matched editorial photograph (`Outerwear`, `Accessories/Footwear`, `Women`, `Men`, `Apparel`).

---

## Architecture Overview

- **`Rewear-frontend/`**:
  - React 19 + Tailwind CSS SPA with route-level code splitting (`App.js`).
  - **Storefront & Catalog:** Editorial homepage (`Home.js`), filterable & paginated catalog (`/shop`), gallery detail & swap proposals (`/item/:id`), wishlist (`/wishlist`), bag & hybrid checkout (`/cart`, `/checkout`), and seller closet pages (`/seller/:id`).
  - **Member Studio & Exchanges:** Dashboard (`/dashboard`) with fine-line atelier icons, listing studio (`/add-item`, `/edit-item/:id`), orders & sales tracking (`/orders`), 1-to-1 garment swaps (`/exchanges`), direct messaging (`/messages`), and real-time SSE notifications (`NotificationContext`).
  - **Authentication & Recovery:** Login (`/login`), OTP registration (`/register`), and 3-step OTP password recovery (`/forgot-password`) with session-scoped reset tokens.
  - **Admin Moderation:** `/admin` console for item moderation, user suspension management, and order oversight/refunds.
- **`Rewear-backend/`**:
  - Express 5 REST + SSE API exported for both standard Node hosting (`npm start`) and **Vercel Serverless Functions** (with cached MongoDB connection pooling via `connectDB()` in `index.js`).
  - JWT auth with `passwordChangedAt` invalidation, brute-force login/OTP lockouts, account suspension enforcement, Cloudinary stream uploads, atomic item reservation locks, Razorpay signature + raw-body HMAC webhook verification, optional Redis caching with in-memory fallback, and Swagger/OpenAPI docs.

---

## Quick Start

### 1. Backend Setup
```bash
cd Rewear-backend
npm install
cp .env.example .env   # Configure MONGO_URI, JWT_SECRET, CLOUDINARY_*, EMAIL_*, and optional RAZORPAY_* / REDIS_URL
npm run seed:all       # Optional: seed all collections (Items, Orders, Swaps, Messages, Notifications, Reviews, Carts, Wishlists) using existing DB users
# OR: npm run seed     # Seed curated catalog items only
npm start              # Runs locally on http://localhost:5000
```

Interactive API documentation & health check:
- Health & DB state: `GET http://localhost:5000/api/health`
- Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI JSON: `http://localhost:5000/api/docs.json`

### 2. Frontend Setup
```bash
cd Rewear-frontend
npm install
cp .env.example .env   # Set REACT_APP_BASE_URL=http://localhost:5000/api
npm start              # Runs locally on http://localhost:3000
```

---

## Testing & Verification

```bash
# Backend unit & integration tests (Node built-in test runner)
cd Rewear-backend
npm test

# Frontend Jest component & accessibility tests + production build
cd ../Rewear-frontend
npm test -- --watchAll=false
npm run build
```

---

## Deployment Checklist

### 1. Backend (Vercel Serverless / Render / Railway)
- Set all environment variables from `Rewear-backend/.env.example`:
  - `MONGO_URI`, `JWT_SECRET`
  - `FRONTEND_URL` and/or comma-separated `FRONTEND_URLS` (including wildcards like `https://*.vercel.app` if needed)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `EMAIL_USER`, `EMAIL_PASS`
  - Optional: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `REDIS_URL`
- In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can reach your cluster.
- Verify deployment health at `https://<your-backend-domain>/api/health` (`"dbState": 1` confirms MongoDB is connected).
- Point Razorpay webhook to `https://<your-backend-domain>/api/orders/webhook`.

### 2. Frontend (Vercel / Netlify)
- Build command: `npm run build`, output directory: `build`.
- Set `REACT_APP_BASE_URL=https://<your-backend-domain>/api`.
- SPA routing rewrites are preconfigured via [Rewear-frontend/vercel.json](file:///c:/Users/vaibhav.s/Downloads/Rewear/Rewear-frontend/vercel.json) and `Rewear-frontend/public/_redirects`.
