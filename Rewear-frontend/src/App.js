import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Link, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { NotificationProvider } from "./context/NotificationContext";
import { ToastProvider } from "./context/ToastContext";
import { WishlistProvider } from "./context/WishlistContext";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ItemDetail from "./pages/ItemDetail";

const Shop = lazy(() => import("./pages/Shop"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Orders = lazy(() => import("./pages/Orders"));
const Messages = lazy(() => import("./pages/Messages"));
const Exchanges = lazy(() => import("./pages/Exchanges"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const AddItem = lazy(() => import("./pages/AddItem"));
const EditItem = lazy(() => import("./pages/EditItem"));
const SellerProfile = lazy(() => import("./pages/SellerProfile"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));

function PageFallback() {
  return (
    <div className="flex min-h-[55vh] items-center justify-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-stone-border border-t-forest" />
    </div>
  );
}

function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-forest">404</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold text-charcoal">
        This piece isn&apos;t in our closet
      </h1>
      <p className="mt-2 text-sm text-charcoal-muted">
        The page you requested could not be found. Explore our curated storefront instead.
      </p>
      <Link to="/" className="btn-primary mt-6">
        Back to Storefront
      </Link>
    </div>
  );
}

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <NotificationProvider>
          <WishlistProvider>
            <CartProvider>
              <Router>
                <Layout>
                  <Suspense fallback={<PageFallback />}>
                    <Routes>
                      <Route path="/" element={<Home />} />
                      <Route path="/home" element={<Home />} />
                      <Route path="/shop" element={<Shop />} />
                      <Route path="/login" element={<Login />} />
                      <Route path="/register" element={<Register />} />
                      <Route path="/forgot-password" element={<ForgotPassword />} />
                      <Route path="/item/:id" element={<ItemDetail />} />
                      <Route path="/seller/:id" element={<SellerProfile />} />
                      <Route
                        path="/wishlist"
                        element={
                          <ProtectedRoute>
                            <Wishlist />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/cart"
                        element={
                          <ProtectedRoute>
                            <Cart />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/checkout"
                        element={
                          <ProtectedRoute>
                            <Checkout />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/orders"
                        element={
                          <ProtectedRoute>
                            <Orders />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/messages"
                        element={
                          <ProtectedRoute>
                            <Messages />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/exchanges"
                        element={
                          <ProtectedRoute>
                            <Exchanges />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/dashboard"
                        element={
                          <ProtectedRoute>
                            <Dashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/add-item"
                        element={
                          <ProtectedRoute>
                            <AddItem />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/edit-item/:id"
                        element={
                          <ProtectedRoute>
                            <EditItem />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/admin"
                        element={
                          <ProtectedRoute requireAdmin>
                            <AdminPanel />
                          </ProtectedRoute>
                        }
                      />
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </Layout>
              </Router>
            </CartProvider>
          </WishlistProvider>
        </NotificationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
