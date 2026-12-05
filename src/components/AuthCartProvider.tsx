"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { UserRole, VendorStatus } from "@prisma/client";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  vendor: {
    id: string;
    storeName: string;
    storeNameEn?: string | null;
    slug: string;
    status: VendorStatus;
    isVerified: boolean;
    commissionRate: number;
    freeShippingThreshold: number | null;
  } | null;
}

export interface CartStorageItem {
  variantId: string;
  quantity: number;
}

interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface AuthCartContextValue {
  user: ClientUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  switchDemoRole: (
    role: "CUSTOMER" | "VENDOR" | "ADMIN",
    vendorSlug?: string
  ) => Promise<ClientUser | null>;
  logout: () => Promise<void>;
  cart: CartStorageItem[];
  cartCount: number;
  addToCart: (variantId: string, quantity?: number) => void;
  updateCartQuantity: (variantId: string, quantity: number) => void;
  removeFromCart: (variantId: string) => void;
  removeVariantsFromCart: (variantIds: string[]) => void;
  clearCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  showToast: (message: string, tone?: "success" | "error" | "info") => void;
}

const AuthCartContext = createContext<AuthCartContextValue | null>(null);

const CART_KEY = "khama_cart_v1";
const LOGOUT_FLAG_KEY = "khama_manual_logout";

export function AuthCartProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cart, setCart] = useState<CartStorageItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" | "info" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const loadWishlist = useCallback(async () => {
    try {
      const res = await fetch("/api/wishlist", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds(Array.isArray(data.productIds) ? data.productIds : []);
      }
    } catch {
      // ignore
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
          await loadWishlist();
          return;
        }
      }
      // First-visit zero-friction demo session if user hasn't manually logged out
      if (
        typeof window !== "undefined" &&
        localStorage.getItem(LOGOUT_FLAG_KEY) !== "1"
      ) {
        const demoRes = await fetch("/api/auth/demo-switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "CUSTOMER" }),
        });
        if (demoRes.ok) {
          const demoData = await demoRes.json();
          setUser(demoData.user ?? null);
          await loadWishlist();
          return;
        }
      }
      setUser(null);
      setWishlistIds([]);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [loadWishlist]);

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const raw = localStorage.getItem(CART_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setCart(
              parsed.filter(
                (item) =>
                  item &&
                  typeof item.variantId === "string" &&
                  typeof item.quantity === "number" &&
                  item.quantity > 0
              )
            );
          }
        }
      } catch {
        // ignore malformed storage
      } finally {
        setCartHydrated(true);
      }
    });
    const t = setTimeout(() => {
      void refreshUser();
    }, 0);
    return () => clearTimeout(t);
  }, [refreshUser]);

  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota error
    }
  }, [cart, cartHydrated]);

  const switchDemoRole = useCallback(
    async (role: "CUSTOMER" | "VENDOR" | "ADMIN", vendorSlug?: string) => {
      try {
        if (typeof window !== "undefined") {
          localStorage.removeItem(LOGOUT_FLAG_KEY);
        }
        const res = await fetch("/api/auth/demo-switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role, vendorSlug }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "تعذر تبديل الدور", "error");
          return null;
        }
        setUser(data.user);
        await loadWishlist();
        const label =
          role === "ADMIN"
            ? "الإدارة العليا"
            : role === "VENDOR"
            ? `متجر ${data.user?.vendor?.storeName ?? ""}`
            : `المشتري (${data.user?.name ?? ""})`;
        showToast(`تم التبديل إلى حساب: ${label}`, "info");
        return data.user as ClientUser;
      } catch {
        showToast("حدث خطأ أثناء تبديل الدور", "error");
        return null;
      }
    },
    [loadWishlist, showToast]
  );

  const logout = useCallback(async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(LOGOUT_FLAG_KEY, "1");
    }
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWishlistIds([]);
    showToast("تم تسجيل الخروج بنجاح", "info");
  }, [showToast]);

  const addToCart = useCallback(
    (variantId: string, quantity = 1) => {
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.variantId === variantId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx]!,
            quantity: next[idx]!.quantity + quantity,
          };
          return next;
        }
        return [...prev, { variantId, quantity }];
      });
      showToast("تمت إضافة القطعة إلى حقيبة التسوق");
    },
    [showToast]
  );

  const updateCartQuantity = useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.variantId === variantId ? { ...i, quantity } : i))
    );
  }, []);

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const removeVariantsFromCart = useCallback((variantIds: string[]) => {
    if (variantIds.length === 0) return;
    const toRemove = new Set(variantIds);
    setCart((prev) => prev.filter((i) => !toRemove.has(i.variantId)));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast("يرجى تسجيل الدخول لإضافة المنتجات إلى المفضلة", "error");
        return;
      }
      const already = wishlistIds.includes(productId);
      setWishlistIds((prev) =>
        already ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
      try {
        const res = await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId }),
        });
        const data = await res.json();
        if (!res.ok) {
          setWishlistIds((prev) =>
            already ? [...prev, productId] : prev.filter((id) => id !== productId)
          );
          showToast(data.error || "تعذر تحديث المفضلة", "error");
        } else {
          showToast(
            data.wishlisted
              ? "تمت إضافة المنتج إلى المفضلة"
              : "تمت إزالة المنتج من المفضلة",
            "info"
          );
        }
      } catch {
        setWishlistIds((prev) =>
          already ? [...prev, productId] : prev.filter((id) => id !== productId)
        );
      }
    },
    [showToast, user, wishlistIds]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  return (
    <AuthCartContext.Provider
      value={{
        user,
        authLoading,
        refreshUser,
        switchDemoRole,
        logout,
        cart,
        cartCount,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        removeVariantsFromCart,
        clearCart,
        wishlistIds,
        toggleWishlist,
        showToast,
      }}
    >
      {children}

      {/* Floating Toast Notifications */}
      <div className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-lg border backdrop-blur transition-all ${
              t.tone === "error"
                ? "bg-red-950/95 text-red-50 border-red-800"
                : t.tone === "info"
                ? "bg-[#141414]/95 text-[#FAF8F5] border-stone-700"
                : "bg-[#1F3A2B]/95 text-emerald-50 border-emerald-800"
            }`}
          >
            <div className="flex items-center gap-2">
              {t.tone === "error" ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-300" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-300" />
              )}
              <span>{t.message}</span>
            </div>
            <button suppressHydrationWarning
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              className="opacity-70 hover:opacity-100"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </AuthCartContext.Provider>
  );
}

export function useAuthCart() {
  const ctx = useContext(AuthCartContext);
  if (!ctx) {
    throw new Error("useAuthCart must be used within AuthCartProvider");
  }
  return ctx;
}
