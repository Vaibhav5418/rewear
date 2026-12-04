import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import api from "../../api/client";
import ProtectedRoute from "../../components/ProtectedRoute";
import AdminPanel from "../AdminPanel";
import Cart from "../Cart";
import ForgotPassword from "../ForgotPassword";
import Shop from "../Shop";
import { ToastProvider } from "../../context/ToastContext";

let mockAuthState = {
  user: { _id: "u1", name: "User One", role: "user", points: 1000 },
  isAuthenticated: true,
  isAdmin: false,
  loading: false,
};

let mockCartState = {
  cartItems: [
    {
      _id: "item1",
      title: "Cashmere Cardigan",
      points: 1499,
      size: "S",
      category: "Outerwear",
      condition: "Like New",
      isApproved: true,
      status: "available",
    },
  ],
  availableCount: 1,
  subtotal: 1499,
  loading: false,
  removeFromCart: jest.fn(),
};

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

jest.mock("../../context/WishlistContext", () => ({
  useWishlist: () => ({
    isWishlisted: () => false,
    toggleWishlist: jest.fn(),
    wishlistCount: 0,
  }),
}));

jest.mock("../../context/CartContext", () => ({
  useCart: () => mockCartState,
}));

jest.mock("../../api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  API_ORIGIN: "http://localhost:5000",
  getErrorMessage: (err, fallback) => fallback,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

beforeEach(() => {
  mockAuthState = {
    user: { _id: "u1", name: "User One", role: "user", points: 1000 },
    isAuthenticated: true,
    isAdmin: false,
    loading: false,
  };
  api.get.mockResolvedValue({ data: {} });
  api.post.mockResolvedValue({ data: {} });
  api.put.mockResolvedValue({ data: {} });
  api.patch.mockResolvedValue({ data: {} });
});

test("ForgotPassword completes 3-step OTP recovery flow and redirects to login", async () => {
  api.post.mockImplementation((url) => {
    if (url === "/auth/forgot-password/send-otp") {
      return Promise.resolve({ data: { message: "OTP sent" } });
    }
    if (url === "/auth/forgot-password/verify-otp") {
      return Promise.resolve({ data: { resetToken: "scoped-reset-jwt" } });
    }
    return Promise.resolve({ data: { message: "Password reset successfully" } });
  });

  render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/forgot-password"]}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );

  fireEvent.change(screen.getByLabelText(/Email Address/i), {
    target: { value: "member@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Send Verification OTP/i }));

  await waitFor(() =>
    expect(screen.getByLabelText(/6-Digit Verification Code/i)).toBeInTheDocument()
  );
  fireEvent.change(screen.getByLabelText(/6-Digit Verification Code/i), {
    target: { value: "123456" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Verify Code/i }));

  await waitFor(() =>
    expect(screen.getByLabelText(/^New Password$/i)).toBeInTheDocument()
  );
  fireEvent.change(screen.getByLabelText(/^New Password$/i), {
    target: { value: "Strong#Pass2026" },
  });
  fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
    target: { value: "Strong#Pass2026" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Reset Password/i }));

  await waitFor(() => expect(screen.getByText("Login Screen")).toBeInTheDocument());
});

test("ProtectedRoute enforces authentication and admin role checks", () => {
  mockAuthState = {
    user: null,
    isAuthenticated: false,
    isAdmin: false,
    loading: false,
  };

  const { unmount } = render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route path="/login" element={<div>Redirected Login</div>} />
        <Route path="/" element={<div>Public Home</div>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute requireAdmin>
              <div>Admin Secret</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );

  expect(screen.getByText("Redirected Login")).toBeInTheDocument();
  unmount();

  mockAuthState = {
    user: { _id: "u1", role: "user" },
    isAuthenticated: true,
    isAdmin: false,
    loading: false,
  };

  render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route path="/login" element={<div>Redirected Login</div>} />
        <Route path="/" element={<div>Public Home</div>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute requireAdmin>
              <div>Admin Secret</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
  expect(screen.getByText("Public Home")).toBeInTheDocument();
});

test("Shop fetches catalog, filters by category click, and renders item cards", async () => {
  api.get.mockImplementation((url) => {
    if (url === "/items/filters") {
      return Promise.resolve({
        data: { categories: ["Outerwear", "Tops"], sizes: ["M"], conditions: ["Like New"] },
      });
    }
    return Promise.resolve({
      data: {
        items: [
          {
            _id: "coat1",
            title: "Filtered Trench Coat",
            points: 1800,
            category: "Outerwear",
            isApproved: true,
            status: "available",
          },
        ],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      },
    });
  });

  render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/shop"]}>
        <Shop />
      </MemoryRouter>
    </ToastProvider>
  );

  await waitFor(() =>
    expect(screen.getByText("Filtered Trench Coat")).toBeInTheDocument()
  );

  fireEvent.click(screen.getAllByRole("button", { name: "Outerwear" })[0]);
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      "/items",
      expect.objectContaining({
        params: expect.objectContaining({ category: "Outerwear" }),
      })
    )
  );
});

test("Cart renders subtotal and navigates to checkout flow", () => {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={["/cart"]}>
        <Routes>
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<div>Checkout Screen</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );

  expect(screen.getByText("Cashmere Cardigan")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Proceed to Checkout/i }));
  expect(screen.getByText("Checkout Screen")).toBeInTheDocument();
});

test("AdminPanel loads pending items and triggers approval API call", async () => {
  api.get.mockImplementation((url) => {
    if (url === "/admin/overview") {
      return Promise.resolve({
        data: {
          metrics: {
            pendingItems: 1,
            approvedItems: 5,
            rejectedItems: 0,
            totalUsers: 10,
            suspendedUsers: 0,
            totalOrders: 4,
            totalRevenue: 4500,
            soldItems: 4,
          },
        },
      });
    }
    if (url === "/admin/items") {
      return Promise.resolve({
        data: {
          items: [
            {
              _id: "pending1",
              title: "Pending Silk Scarf",
              points: 650,
              category: "Accessories",
              isApproved: false,
              moderationStatus: "pending",
              status: "available",
              uploader: { name: "Maya", email: "maya@example.com" },
            },
          ],
        },
      });
    }
    return Promise.resolve({ data: {} });
  });

  render(
    <ToastProvider>
      <MemoryRouter>
        <AdminPanel />
      </MemoryRouter>
    </ToastProvider>
  );

  await waitFor(() =>
    expect(screen.getByText("Pending Silk Scarf")).toBeInTheDocument()
  );

  fireEvent.click(screen.getByRole("button", { name: /^Approve$/i }));
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith("/items/approve/pending1", {
      approve: true,
      reason: "",
    })
  );
});
