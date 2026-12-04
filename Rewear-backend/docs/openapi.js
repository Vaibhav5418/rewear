const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "ReWear Marketplace API",
    version: "2.0.0",
    description:
      "Full-stack sustainable second-hand fashion marketplace API supporting curated catalog discovery, cart & atomic checkout, Razorpay payments & webhooks, seller storefronts & reviews, clothing exchanges, buyer-seller messaging, real-time notifications, sustainability impact tracking, and admin moderation.",
  },
  servers: [
    {
      url: process.env.BASE_URL || "http://localhost:5000",
      description: "Active API server",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      Item: {
        type: "object",
        properties: {
          _id: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          category: { type: "string" },
          type: { type: "string" },
          brand: { type: "string" },
          size: { type: "string" },
          condition: { type: "string" },
          color: { type: "string" },
          material: { type: "string" },
          measurements: { type: "string" },
          points: { type: "number", description: "Price in Rs. (INR)" },
          imageUrl: { type: "string" },
          images: { type: "array", items: { type: "string" } },
          status: {
            type: "string",
            enum: ["available", "reserved", "swapped", "pending", "redeemed", "sold"],
          },
          isApproved: { type: "boolean" },
          moderationStatus: {
            type: "string",
            enum: ["pending", "approved", "rejected"],
          },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          message: { type: "string" },
        },
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Service and MongoDB connection health check",
        responses: { 200: { description: "Healthy response" } },
      },
    },
    "/api/auth/send-otp": {
      post: {
        tags: ["Auth"],
        summary: "Send 6-digit registration OTP to email",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email"],
                properties: { email: { type: "string", format: "email" } },
              },
            },
          },
        },
        responses: { 200: { description: "OTP sent" }, 400: { description: "Validation error" } },
      },
    },
    "/api/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Verify OTP and register new member account",
        responses: { 201: { description: "User registered" }, 400: { description: "Invalid OTP" } },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Authenticate and receive JWT token (includes brute-force lockout)",
        responses: { 200: { description: "JWT and user payload" }, 403: { description: "Account suspended" }, 429: { description: "Account locked" } },
      },
    },
    "/api/auth/forgot-password/send-otp": {
      post: {
        tags: ["Auth"],
        summary: "Request 6-digit OTP for password reset (anti-enumeration)",
        responses: { 200: { description: "Generic confirmation message" }, 429: { description: "Cooldown active" } },
      },
    },
    "/api/auth/forgot-password/verify-otp": {
      post: {
        tags: ["Auth"],
        summary: "Verify password reset OTP (max 5 attempts) and receive scoped resetToken",
        responses: { 200: { description: "Reset token issued" }, 400: { description: "Invalid OTP" }, 429: { description: "Max attempts exceeded" } },
      },
    },
    "/api/auth/forgot-password/reset": {
      post: {
        tags: ["Auth"],
        summary: "Reset password with verified resetToken and invalidate older JWT sessions",
        responses: { 200: { description: "Password reset" }, 400: { description: "Weak password or expired token" } },
      },
    },
    "/api/auth/change-password": {
      post: {
        tags: ["Auth"],
        summary: "Change password for authenticated user",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Password updated" }, 400: { description: "Incorrect current or weak password" } },
      },
    },
    "/api/auth/user": {
      get: {
        tags: ["Auth"],
        summary: "Get currently authenticated user profile",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "User object" }, 401: { description: "Unauthorized" } },
      },
    },
    "/api/items": {
      get: {
        tags: ["Catalog"],
        summary: "Browse approved available items with search, filters, sorting, and pagination",
        parameters: [
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "category", in: "query", schema: { type: "string" } },
          { name: "size", in: "query", schema: { type: "string" } },
          { name: "condition", in: "query", schema: { type: "string" } },
          { name: "minPrice", in: "query", schema: { type: "number" } },
          { name: "maxPrice", in: "query", schema: { type: "number" } },
          { name: "sort", in: "query", schema: { type: "string", enum: ["newest", "popular", "price_asc", "price_desc"] } },
          { name: "paginated", in: "query", schema: { type: "string" } },
          { name: "page", in: "query", schema: { type: "integer" } },
          { name: "limit", in: "query", schema: { type: "integer" } },
        ],
        responses: { 200: { description: "Catalog items or paginated envelope" } },
      },
      post: {
        tags: ["Catalog"],
        summary: "Submit a new garment listing with up to 5 images",
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Listing queued for moderation" } },
      },
    },
    "/api/items/trending": {
      get: {
        tags: ["Catalog"],
        summary: "Get trending items",
        responses: { 200: { description: "Trending items list" } },
      },
    },
    "/api/items/recommendations": {
      get: {
        tags: ["Catalog"],
        summary: "Get personalized recommendations",
        responses: { 200: { description: "Recommended items list" } },
      },
    },
    "/api/items/filters": {
      get: {
        tags: ["Catalog"],
        summary: "Get distinct filter categories, sizes, conditions, and price bounds",
        responses: { 200: { description: "Filter metadata" } },
      },
    },
    "/api/items/user": {
      get: {
        tags: ["Seller"],
        summary: "Get logged-in seller's listings",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "User listings" } },
      },
    },
    "/api/items/{id}": {
      get: {
        tags: ["Catalog"],
        summary: "Get single item detail and increment view counter",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Item detail" }, 404: { description: "Not found" } },
      },
      put: {
        tags: ["Seller"],
        summary: "Update listing details, availability, or images (owner/admin)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Listing updated" }, 403: { description: "Forbidden" } },
      },
      delete: {
        tags: ["Seller"],
        summary: "Delete unsold listing (owner/admin)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Listing deleted" } },
      },
    },
    "/api/items/{id}/related": {
      get: {
        tags: ["Catalog"],
        summary: "Get similar items by category or garment type",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Related items" } },
      },
    },
    "/api/wishlist": {
      get: {
        tags: ["Wishlist"],
        summary: "Get authenticated user's wishlist",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Wishlist items" } },
      },
    },
    "/api/wishlist/{itemId}": {
      post: {
        tags: ["Wishlist"],
        summary: "Toggle item in wishlist",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Updated wishlist IDs" } },
      },
      delete: {
        tags: ["Wishlist"],
        summary: "Remove item from wishlist",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Updated wishlist IDs" } },
      },
    },
    "/api/cart": {
      get: {
        tags: ["Cart"],
        summary: "Get shopping bag",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Cart contents and subtotal" } },
      },
      delete: {
        tags: ["Cart"],
        summary: "Clear shopping bag",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Cleared cart" } },
      },
    },
    "/api/cart/{itemId}": {
      post: {
        tags: ["Cart"],
        summary: "Add unique piece to shopping bag",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 201: { description: "Added to bag" } },
      },
      delete: {
        tags: ["Cart"],
        summary: "Remove piece from shopping bag",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "itemId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Removed from bag" } },
      },
    },
    "/api/orders/checkout": {
      post: {
        tags: ["Orders & Payments"],
        summary: "Atomically reserve items and create wallet or Razorpay checkout order",
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Order created" }, 409: { description: "Item conflict" } },
      },
    },
    "/api/orders/verify-payment": {
      post: {
        tags: ["Orders & Payments"],
        summary: "Verify Razorpay payment signature and confirm order",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Payment verified" } },
      },
    },
    "/api/orders/webhook": {
      post: {
        tags: ["Orders & Payments"],
        summary: "Idempotent Razorpay webhook endpoint (HMAC-SHA256 verified)",
        responses: { 200: { description: "Webhook acknowledged" } },
      },
    },
    "/api/orders/my": {
      get: {
        tags: ["Orders & Payments"],
        summary: "List buyer's orders",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Buyer orders" } },
      },
    },
    "/api/orders/sales": {
      get: {
        tags: ["Orders & Payments"],
        summary: "List seller's paid sales",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Seller sales" } },
      },
    },
    "/api/orders/{id}/status": {
      patch: {
        tags: ["Orders & Payments"],
        summary: "Update per-seller line item fulfillment status (confirmed -> shipped -> delivered)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Status updated" }, 400: { description: "Invalid transition" }, 403: { description: "Forbidden" } },
      },
    },
    "/api/orders/{id}/refund": {
      post: {
        tags: ["Orders & Payments"],
        summary: "Admin-initiated refund for a paid order (Razorpay + wallet + restock)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Order refunded" }, 400: { description: "Order not paid" }, 403: { description: "Admin required" } },
      },
    },
    "/api/users/profile/{id}": {
      get: {
        tags: ["Seller"],
        summary: "Get public seller storefront profile and active listings",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Public seller profile" } },
      },
    },
    "/api/users/profile": {
      patch: {
        tags: ["Seller"],
        summary: "Update authenticated user profile",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Updated user" } },
      },
    },
    "/api/reviews/seller/{sellerId}": {
      get: {
        tags: ["Reviews"],
        summary: "Get seller reviews",
        parameters: [{ name: "sellerId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Reviews list" } },
      },
      post: {
        tags: ["Reviews"],
        summary: "Publish or update seller rating and review",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "sellerId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 201: { description: "Review saved" } },
      },
    },
    "/api/swaps": {
      post: {
        tags: ["Exchanges"],
        summary: "Propose a clothing exchange",
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Proposal sent" } },
      },
    },
    "/api/swaps/my": {
      get: {
        tags: ["Exchanges"],
        summary: "Get incoming and outgoing exchange proposals",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Swap proposals" } },
      },
    },
    "/api/swaps/{id}": {
      patch: {
        tags: ["Exchanges"],
        summary: "Accept, decline, or cancel an exchange proposal",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Exchange updated" }, 409: { description: "Conflict" } },
      },
    },
    "/api/messages/threads": {
      get: {
        tags: ["Messaging"],
        summary: "List inbox threads",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Message threads" } },
      },
    },
    "/api/messages": {
      post: {
        tags: ["Messaging"],
        summary: "Send direct message to another member",
        security: [{ bearerAuth: [] }],
        responses: { 201: { description: "Message sent" } },
      },
    },
    "/api/notifications": {
      get: {
        tags: ["Notifications"],
        summary: "Get recent notifications",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Notifications list" } },
      },
    },
    "/api/notifications/stream-ticket": {
      post: {
        tags: ["Notifications"],
        summary: "Issue short-lived single-use SSE stream ticket",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Single-use stream ticket" } },
      },
    },
    "/api/notifications/stream": {
      get: {
        tags: ["Notifications"],
        summary: "Subscribe to live Server-Sent Events notification stream via stream ticket or Bearer header",
        parameters: [{ name: "ticket", in: "query", schema: { type: "string" } }],
        responses: { 200: { description: "SSE event stream" }, 401: { description: "Invalid or expired ticket/token" } },
      },
    },
    "/api/sustainability/me": {
      get: {
        tags: ["Sustainability"],
        summary: "Get user's CO2e and water savings metrics",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Sustainability impact metrics" } },
      },
    },
    "/api/admin/overview": {
      get: {
        tags: ["Admin"],
        summary: "Get marketplace moderation, user, and GMV metrics",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Admin overview metrics" } },
      },
    },
    "/api/admin/items": {
      get: {
        tags: ["Admin"],
        summary: "List items filtered by moderation status",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Moderation items" } },
      },
    },
    "/api/admin/users": {
      get: {
        tags: ["Admin"],
        summary: "List all marketplace users",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Users list" } },
      },
    },
    "/api/admin/users/{id}/status": {
      patch: {
        tags: ["Admin"],
        summary: "Suspend or restore a member account",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Account status updated" } },
      },
    },
    "/api/admin/orders": {
      get: {
        tags: ["Admin"],
        summary: "List all marketplace orders",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: "Orders list" } },
      },
    },
  },
};

module.exports = openApiSpec;
