import { render, screen } from "@testing-library/react";

jest.mock("./api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  API_ORIGIN: "http://localhost:5000",
  getErrorMessage: (err, fallback) => fallback,
  default: {
    get: jest.fn(() => Promise.resolve({ data: { items: [], pagination: { total: 0 } } })),
    post: jest.fn(() => Promise.resolve({ data: {} })),
    patch: jest.fn(() => Promise.resolve({ data: {} })),
    delete: jest.fn(() => Promise.resolve({ data: {} })),
  },
}));

import App from "./App";

test("renders ReWear editorial storefront hero", async () => {
  render(<App />);
  const headline = await screen.findByText(/Second-hand style/i);
  expect(headline).toBeInTheDocument();
});
