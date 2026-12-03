import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ProductCard from "../ProductCard";

const mockToggleWishlist = jest.fn();

jest.mock("../../context/WishlistContext", () => ({
  useWishlist: () => ({
    isWishlisted: () => false,
    toggleWishlist: mockToggleWishlist,
  }),
}));

test("ProductCard displays title, Rs. price, condition, size, and triggers wishlist toggle", () => {
  const item = {
    _id: "item_1",
    title: "Oversized Camel Wool Trench Coat",
    category: "Outerwear",
    condition: "Like New",
    size: "M",
    points: 2499,
    imageUrl: "https://example.com/coat.jpg",
    uploader: { name: "Bittu" },
  };

  render(
    <MemoryRouter>
      <ProductCard item={item} />
    </MemoryRouter>
  );

  expect(screen.getByText("Oversized Camel Wool Trench Coat")).toBeInTheDocument();
  expect(screen.getByText("Rs. 2,499")).toBeInTheDocument();
  expect(screen.getByText("Like New")).toBeInTheDocument();
  expect(screen.getByText("Size M")).toBeInTheDocument();

  const heartBtn = screen.getByRole("button", { name: /save to wishlist/i });
  fireEvent.click(heartBtn);
  expect(mockToggleWishlist).toHaveBeenCalledWith("item_1");
});
