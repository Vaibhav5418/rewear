import { render, waitFor } from "@testing-library/react";
import api from "../../api/client";
import { NotificationProvider } from "../NotificationContext";
import { ToastProvider } from "../ToastContext";

jest.mock("../AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("../../api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

test("NotificationProvider requests stream ticket and opens EventSource without ?token=", async () => {
  api.get.mockResolvedValue({ data: { notifications: [], unreadCount: 0 } });
  api.post.mockResolvedValue({ data: { ticket: "single-use-ticket-123" } });
  api.patch.mockResolvedValue({ data: {} });

  const createdUrls = [];
  const originalEventSource = global.EventSource;
  const originalGetItem = Storage.prototype.getItem;

  Storage.prototype.getItem = () => "secret-raw-jwt";
  global.EventSource = function MockEventSource(url) {
    createdUrls.push(url);
    return {
      addEventListener: jest.fn(),
      close: jest.fn(),
    };
  };

  try {
    render(
      <ToastProvider>
        <NotificationProvider>
          <div>Notifications Ready</div>
        </NotificationProvider>
      </ToastProvider>
    );

    await waitFor(() => expect(createdUrls.length).toBe(1));
    expect(api.post).toHaveBeenCalledWith("/notifications/stream-ticket");
    expect(createdUrls[0]).toBe(
      "http://localhost:5000/api/notifications/stream?ticket=single-use-ticket-123"
    );
    expect(createdUrls[0]).not.toContain("secret-raw-jwt");
    expect(createdUrls[0]).not.toContain("token=");
  } finally {
    global.EventSource = originalEventSource;
    Storage.prototype.getItem = originalGetItem;
  }
});

test("NotificationProvider blocks malformed tickets from opening EventSource", async () => {
  api.get.mockResolvedValue({ data: { notifications: [], unreadCount: 0 } });
  api.post.mockResolvedValue({ data: { ticket: "bad/ticket?next=https://evil.com" } });

  const createdUrls = [];
  const originalEventSource = global.EventSource;
  global.EventSource = function MockEventSource(url) {
    createdUrls.push(url);
    return {
      addEventListener: jest.fn(),
      close: jest.fn(),
    };
  };

  try {
    render(
      <ToastProvider>
        <NotificationProvider>
          <div>Notifications Safe</div>
        </NotificationProvider>
      </ToastProvider>
    );

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/notifications/stream-ticket"));
    expect(createdUrls.length).toBe(0);
  } finally {
    global.EventSource = originalEventSource;
  }
});
