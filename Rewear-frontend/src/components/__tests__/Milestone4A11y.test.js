import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import api from "../../api/client";
import Navbar from "../Navbar";
import Checkout from "../../pages/Checkout";
import Dashboard from "../../pages/Dashboard";
import { ToastProvider } from "../../context/ToastContext";

const mockLogout = jest.fn();
const mockRefreshUser = jest.fn();

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: {
      _id: "user1",
      name: "Ananya",
      email: "ananya@example.com",
      role: "user",
      points: 1200,
    },
    isAuthenticated: true,
    isAdmin: false,
    logout: mockLogout,
    refreshUser: mockRefreshUser,
  }),
}));

jest.mock("../../context/WishlistContext", () => ({
  useWishlist: () => ({ wishlistCount: 2 }),
}));

jest.mock("../../context/CartContext", () => ({
  useCart: () => ({
    cartCount: 1,
    cartItems: [
      {
        _id: "item1",
        title: "Organic Linen Shirt",
        points: 899,
        size: "M",
        isApproved: true,
        status: "available",
      },
    ],
    availableCount: 1,
    subtotal: 899,
    refreshCart: jest.fn(),
  }),
}));

jest.mock("../../context/NotificationContext", () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 0,
    markAllRead: jest.fn(),
  }),
}));

jest.mock("../../api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  getErrorMessage: (err, fallback) => fallback,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

test("Navbar supports Escape dismissal and shows account links in mobile drawer", () => {
  render(
    <ToastProvider>
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    </ToastProvider>
  );

  const profileBtn = screen.getByRole("button", { name: /Ananya/i });
  fireEvent.click(profileBtn);
  expect(profileBtn).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("menu", { name: /Account menu/i })).toBeInTheDocument();

  fireEvent.keyDown(document, { key: "Escape" });
  expect(profileBtn).toHaveAttribute("aria-expanded", "false");

  const mobileToggle = screen.getByRole("button", { name: /Toggle navigation menu/i });
  fireEvent.click(mobileToggle);
  expect(screen.getByRole("link", { name: "Dashboard" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Orders" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Messages" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Exchanges" })).toBeInTheDocument();
});

test("Checkout delivery address fields are programmatically labeled with htmlFor/id", () => {
  render(
    <ToastProvider>
      <MemoryRouter>
        <Checkout />
      </MemoryRouter>
    </ToastProvider>
  );

  expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Phone Number/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Address Line 1/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Address Line 2/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/City/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/State/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/PIN Code/i)).toBeInTheDocument();
});

test("Dashboard prompts confirmation before deleting a listing and toggles Change Password form", async () => {
  mockRefreshUser.mockResolvedValue({
    _id: "user1",
    name: "Ananya",
    bio: "",
    location: "",
  });
  api.get.mockImplementation((url) => {
    if (url === "/items/user") {
      return Promise.resolve({
        data: [
          {
            _id: "item99",
            title: "Denim Jacket",
            points: 1299,
            category: "Outerwear",
            isApproved: true,
            status: "available",
          },
        ],
      });
    }
    return Promise.resolve({ data: {} });
  });
  api.delete.mockResolvedValue({ data: {} });

  render(
    <ToastProvider>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </ToastProvider>
  );

  await waitFor(() => expect(screen.getByText("Denim Jacket")).toBeInTheDocument());

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(api.delete).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Confirm Delete" }));
  await waitFor(() => expect(api.delete).toHaveBeenCalledWith("/items/item99"));

  fireEvent.click(screen.getByRole("button", { name: /Change Password/i }));
  expect(screen.getByLabelText(/Current Password/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/^New Password$/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Confirm New Password/i)).toBeInTheDocument();
});
