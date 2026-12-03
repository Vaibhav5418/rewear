import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ForgotPassword from "../ForgotPassword";
import { ToastProvider } from "../../context/ToastContext";

jest.mock("../../api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  API_ORIGIN: "http://localhost:5000",
  getErrorMessage: (err, fallback) => fallback,
  default: {
    post: jest.fn(() => Promise.resolve({ data: { message: "Sent" } })),
  },
}));

test("ForgotPassword renders email recovery step", () => {
  render(
    <ToastProvider>
      <MemoryRouter>
        <ForgotPassword />
      </MemoryRouter>
    </ToastProvider>
  );

  expect(screen.getByText(/Reset Password/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /Send Verification OTP/i })
  ).toBeInTheDocument();
});
