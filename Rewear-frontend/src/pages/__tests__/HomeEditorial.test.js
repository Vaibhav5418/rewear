import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import api from "../../api/client";
import Home from "../Home";

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    loading: false,
  }),
}));

jest.mock("../../context/WishlistContext", () => ({
  useWishlist: () => ({
    isWishlisted: () => false,
    toggleWishlist: jest.fn(),
    wishlistCount: 0,
  }),
}));

jest.mock("../../api/client", () => ({
  __esModule: true,
  API_BASE_URL: "http://localhost:5000/api",
  API_ORIGIN: "http://localhost:5000",
  getErrorMessage: (_err, fallback) => fallback,
  default: {
    get: jest.fn(),
  },
}));

test("Home editorial layout renders campaign headline, switches silhouettes, and loads API pieces", async () => {
  api.get.mockImplementation((url) => {
    if (url === "/items") {
      return Promise.resolve({
        data: {
          items: [
            {
              _id: "item-1",
              title: "Camel Double-Faced Trench",
              points: 4200,
              size: "M",
              category: "Outerwear",
              condition: "Like New",
              uploader: { _id: "s1", name: "Meera Kapoor" },
            },
          ],
          pagination: { total: 1 },
        },
      });
    }
    if (url === "/items/trending") {
      return Promise.resolve({
        data: [
          {
            _id: "item-2",
            title: "Charcoal Wool Tailored Blazer",
            points: 3500,
            size: "L",
            category: "Outerwear",
            condition: "Good",
            uploader: { _id: "s2", name: "Arjun Mehta" },
          },
        ],
      });
    }
    return Promise.resolve({ data: { items: [] } });
  });

  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );

  expect(screen.getByText(/Wear it again\./i)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Discover the Collection" })).toHaveAttribute(
    "href",
    "/shop"
  );
  expect(screen.getByRole("link", { name: "Sell Your Style" })).toHaveAttribute(
    "href",
    "/add-item"
  );

  // Default Women silhouette renders static editorial fallback in jsdom (no WebGL)
  expect(
    screen.getByAltText("Ivory wool trench coat archival look")
  ).toBeInTheDocument();

  // Switch to Men look tab
  const menTab = screen.getByRole("tab", { name: "Men" });
  fireEvent.click(menTab);

  expect(menTab).toHaveAttribute("aria-selected", "true");
  expect(
    screen.getByAltText("Tailored men's overcoat archival look")
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Forest Wool Overcoat & Tailored Trouser/i)
  ).toBeInTheDocument();

  // Live API items render in New Arrivals & Featured sections
  await waitFor(() => {
    expect(screen.getAllByText("Camel Double-Faced Trench").length).toBeGreaterThan(0);
  });
  expect(screen.getByText("Charcoal Wool Tailored Blazer")).toBeInTheDocument();
});
