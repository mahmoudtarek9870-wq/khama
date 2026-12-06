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
import {
  GENDER_PREF_COOKIE_NAME,
  GENDER_PREF_MAX_AGE_SECONDS,
  GENDER_PREF_STORAGE_KEY,
  normalizeGenderPreference,
  type GenderPreference,
} from "@/lib/gender";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  hasVendorAccess?: boolean;
  shoppingPreference?: GenderPreference;
  mustSetPassword?: boolean;
  twoFactorEnabled?: boolean;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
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
  outfitId?: string;
  bundleGroupKey?: string;
}

interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface AuthCartContextValue {
  user: ClientUser | null;
  authLoading: boolean;
  demoSwitchEnabled: boolean;
  googleOAuthEnabled: boolean;
  requireAdmin2fa: boolean;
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
  addOutfitBundleToCart: (outfitId: string, variantIds: string[]) => string;
  updateOutfitBundleQuantity: (bundleGroupKey: string, quantity: number) => void;
  removeOutfitBundle: (bundleGroupKey: string) => void;
  breakOutfitBundlePiece: (
    bundleGroupKey: string,
    removeVariantId: string
  ) => void;
  clearCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  genderPreference: GenderPreference;
  setGenderPreference: (pref: GenderPreference) => Promise<void>;
  showToast: (message: string, tone?: "success" | "error" | "info") => void;
}

const AuthCartContext = createContext<AuthCartContextValue | null>(null);

const CART_KEY = "khama_cart_v1";
const LOGOUT_FLAG_KEY = "khama_manual_logout";

function readGuestGenderPref(): GenderPreference {
  if (typeof window === "undefined") return "ALL";
  try {
    const fromStorage = localStorage.getItem(GENDER_PREF_STORAGE_KEY);
    if (fromStorage) return normalizeGenderPreference(fromStorage);
    const match = document.cookie.match(
      /(?:^|;\s*)mersal_gender_pref=(ALL|MEN|WOMEN)(?:;|$)/i
    );
    if (match?.[1]) return normalizeGenderPreference(match[1]);
  } catch {
    // ignore storage errors
  }
  return "ALL";
}

function writeGuestGenderPref(pref: GenderPreference): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(GENDER_PREF_STORAGE_KEY, pref);
  } catch {
    // ignore storage errors
  }
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${GENDER_PREF_COOKIE_NAME}=${pref}; path=/; max-age=${GENDER_PREF_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors
  }
}

function isEnLocaleActive(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.lang.toLowerCase().startsWith("en")
  );
}

function mergeStandaloneCartEntries(items: CartStorageItem[]): CartStorageItem[] {
  const result: CartStorageItem[] = [];
  const standaloneIdxByVariant = new Map<string, number>();

  for (const item of items) {
    if (item.bundleGroupKey) {
      result.push(item);
      continue;
    }
    const existingIdx = standaloneIdxByVariant.get(item.variantId);
    if (existingIdx !== undefined) {
      result[existingIdx] = {
        variantId: item.variantId,
        quantity: result[existingIdx]!.quantity + item.quantity,
      };
    } else {
      standaloneIdxByVariant.set(item.variantId, result.length);
      result.push({ variantId: item.variantId, quantity: item.quantity });
    }
  }
  return result;
}

export function AuthCartProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [demoSwitchEnabled, setDemoSwitchEnabled] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [requireAdmin2fa, setRequireAdmin2fa] = useState(false);
  const [cart, setCart] = useState<CartStorageItem[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [genderPreference, setGenderPreferenceState] =
    useState<GenderPreference>("ALL");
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
      let allowDemo = false;
      if (res.ok) {
        const data = await res.json();
        allowDemo = Boolean(data.demoSwitchEnabled);
        setDemoSwitchEnabled(allowDemo);
        setGoogleOAuthEnabled(Boolean(data.googleOAuthEnabled));
        setRequireAdmin2fa(Boolean(data.requireAdmin2fa));
        if (data.user) {
          setUser(data.user);
          const accountPref = normalizeGenderPreference(
            data.user.shoppingPreference
          );
          if (accountPref !== "ALL") {
            setGenderPreferenceState(accountPref);
            writeGuestGenderPref(accountPref);
          }
          await loadWishlist();
          return;
        }
      }
      // First-visit zero-friction demo session ONLY when explicitly enabled in non-production
      if (
        allowDemo &&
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
          const demoPref = normalizeGenderPreference(
            demoData.user?.shoppingPreference
          );
          if (demoPref !== "ALL") {
            setGenderPreferenceState(demoPref);
            writeGuestGenderPref(demoPref);
          }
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
      const initialPref = readGuestGenderPref();
      setGenderPreferenceState(initialPref);
      try {
        const raw = localStorage.getItem(CART_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const sanitized: CartStorageItem[] = [];
            for (const rawItem of parsed) {
              if (
                rawItem &&
                typeof rawItem.variantId === "string" &&
                typeof rawItem.quantity === "number" &&
                rawItem.quantity > 0
              ) {
                const entry: CartStorageItem = {
                  variantId: rawItem.variantId,
                  quantity: rawItem.quantity,
                };
                if (
                  typeof rawItem.outfitId === "string" &&
                  rawItem.outfitId.trim()
                ) {
                  entry.outfitId = rawItem.outfitId.trim();
                }
                if (
                  typeof rawItem.bundleGroupKey === "string" &&
                  rawItem.bundleGroupKey.trim()
                ) {
                  entry.bundleGroupKey = rawItem.bundleGroupKey.trim();
                }
                sanitized.push(entry);
              }
            }
            setCart(mergeStandaloneCartEntries(sanitized));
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
      if (!demoSwitchEnabled) {
        return null;
      }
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
    [demoSwitchEnabled, loadWishlist, showToast]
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
        const idx = prev.findIndex(
          (i) => i.variantId === variantId && !i.bundleGroupKey
        );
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
      showToast(
        isEnLocaleActive()
          ? "Item added to shopping bag"
          : "تمت إضافة القطعة إلى حقيبة التسوق"
      );
    },
    [showToast]
  );

  const updateCartQuantity = useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) =>
        prev.filter((i) => !(i.variantId === variantId && !i.bundleGroupKey))
      );
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.variantId === variantId && !i.bundleGroupKey
          ? { ...i, quantity }
          : i
      )
    );
  }, []);

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.variantId === variantId && !i.bundleGroupKey))
    );
  }, []);

  const removeVariantsFromCart = useCallback((variantIds: string[]) => {
    if (variantIds.length === 0) return;
    const toRemove = new Set(variantIds);
    setCart((prev) => {
      const brokenGroupKeys = new Set<string>();
      for (const item of prev) {
        if (item.bundleGroupKey && toRemove.has(item.variantId)) {
          brokenGroupKeys.add(item.bundleGroupKey);
        }
      }
      const next = prev
        .filter((i) => !toRemove.has(i.variantId))
        .map((i) =>
          i.bundleGroupKey && brokenGroupKeys.has(i.bundleGroupKey)
            ? { variantId: i.variantId, quantity: i.quantity }
            : i
        );
      return mergeStandaloneCartEntries(next);
    });
  }, []);

  const addOutfitBundleToCart = useCallback(
    (outfitId: string, variantIds: string[]) => {
      const generatedKey =
        typeof crypto !== "undefined" &&
        typeof crypto.randomUUID === "function"
          ? `outfit-${crypto.randomUUID()}`
          : `outfit-${outfitId}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 8)}`;

      setCart((prev) => [
        ...prev,
        ...variantIds.map((variantId) => ({
          variantId,
          quantity: 1,
          outfitId,
          bundleGroupKey: generatedKey,
        })),
      ]);

      showToast(
        isEnLocaleActive()
          ? "Complete outfit added to shopping bag with bundle discount"
          : "تمت إضافة الطقم الكامل إلى حقيبة التسوق بخصم الباقة"
      );
      return generatedKey;
    },
    [showToast]
  );

  const updateOutfitBundleQuantity = useCallback(
    (bundleGroupKey: string, quantity: number) => {
      if (quantity <= 0) {
        setCart((prev) =>
          prev.filter((i) => i.bundleGroupKey !== bundleGroupKey)
        );
        return;
      }
      setCart((prev) =>
        prev.map((i) =>
          i.bundleGroupKey === bundleGroupKey ? { ...i, quantity } : i
        )
      );
    },
    []
  );

  const removeOutfitBundle = useCallback(
    (bundleGroupKey: string) => {
      setCart((prev) =>
        prev.filter((i) => i.bundleGroupKey !== bundleGroupKey)
      );
      showToast(
        isEnLocaleActive()
          ? "Outfit removed from shopping bag"
          : "تم حذف الطقم من حقيبة التسوق",
        "info"
      );
    },
    [showToast]
  );

  const breakOutfitBundlePiece = useCallback(
    (bundleGroupKey: string, removeVariantId: string) => {
      setCart((prev) => {
        const stripped: CartStorageItem[] = [];
        let removedOne = false;
        for (const item of prev) {
          if (item.bundleGroupKey === bundleGroupKey) {
            if (!removedOne && item.variantId === removeVariantId) {
              removedOne = true;
              continue;
            }
            // Dissolve remaining bundle pieces into plain standalone cart items
            // so POST /api/checkout (strict: true) accepts them as individual items.
            stripped.push({
              variantId: item.variantId,
              quantity: item.quantity,
            });
          } else {
            stripped.push(item);
          }
        }
        return mergeStandaloneCartEntries(stripped);
      });

      showToast(
        isEnLocaleActive()
          ? "Piece removed; remaining items switched to individual pricing"
          : "تم حذف القطعة وتحويل باقي القطع إلى بنود فردية",
        "info"
      );
    },
    [showToast]
  );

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

  const setGenderPreference = useCallback(
    async (pref: GenderPreference) => {
      const clean = normalizeGenderPreference(pref);
      setGenderPreferenceState(clean);
      writeGuestGenderPref(clean);
      if (!user) return;
      try {
        const res = await fetch("/api/auth/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shoppingPreference: clean }),
        });
        if (res.ok) {
          setUser((prev) =>
            prev ? { ...prev, shoppingPreference: clean } : prev
          );
        }
      } catch {
        // ignore transient network errors; local preference remains active
      }
    },
    [user]
  );

  return (
    <AuthCartContext.Provider
      value={{
        user,
        authLoading,
        demoSwitchEnabled,
        googleOAuthEnabled,
        requireAdmin2fa,
        refreshUser,
        switchDemoRole,
        logout,
        cart,
        cartCount,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        removeVariantsFromCart,
        addOutfitBundleToCart,
        updateOutfitBundleQuantity,
        removeOutfitBundle,
        breakOutfitBundlePiece,
        clearCart,
        wishlistIds,
        toggleWishlist,
        genderPreference,
        setGenderPreference,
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
