import { useEffect } from "react";
import { act, render, waitFor } from "@testing-library/react";
import api from "../../api/client";
import { CartProvider, useCart } from "../CartContext";
import { ToastProvider } from "../ToastContext";

jest.mock("../AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("../../api/client", () => ({
  __esModule: true,
  getErrorMessage: (_err, fallback) => fallback,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));

function CartProbe({ onReady }) {
  const cart = useCart();
  useEffect(() => {
    onReady(cart);
  }, [cart, onReady]);
  return null;
}

test("CartProvider blocks traversal and forged itemId values while allowing valid IDs", async () => {
  api.get.mockResolvedValue({ data: { items: [], itemIds: [], availableCount: 0, subtotal: 0 } });
  api.post.mockResolvedValue({
    data: { items: [{ _id: "item-42" }], itemIds: ["item-42"], availableCount: 1, subtotal: 500 },
  });
  api.delete.mockResolvedValue({
    data: { items: [], itemIds: [], availableCount: 0, subtotal: 0 },
  });

  let latestCart = null;
  render(
    <ToastProvider>
      <CartProvider>
        <CartProbe onReady={(c) => { latestCart = c; }} />
      </CartProvider>
    </ToastProvider>
  );

  await waitFor(() => expect(latestCart).not.toBeNull());

  let traversalRes;
  let forgedQueryRes;
  await act(async () => {
    traversalRes = await latestCart.addToCart("../admin/users");
    forgedQueryRes = await latestCart.addToCart("item1?admin=true");
    await latestCart.removeFromCart("../../users");
  });

  expect(traversalRes).toBe(false);
  expect(forgedQueryRes).toBe(false);
  expect(api.post).not.toHaveBeenCalled();
  expect(api.delete).not.toHaveBeenCalled();

  let validRes;
  await act(async () => {
    validRes = await latestCart.addToCart("item-42");
  });
  expect(validRes).toBe(true);
  expect(api.post).toHaveBeenCalledWith("/cart/item-42");

  await act(async () => {
    await latestCart.removeFromCart("item-42");
  });
  expect(api.delete).toHaveBeenCalledWith("/cart/item-42");
});
