"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Globe,
  Heart,
  Layers,
  Menu,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  X,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { ThemeToggle } from "@/components/ThemeToggle";

const DEMO_VENDORS = [
  { slug: "cairo-street", nameAr: "كايرو ستريت", nameEn: "Cairo Street" },
  { slug: "nile-basics", nameAr: "نيل بيزكس", nameEn: "Nile Basics" },
  { slug: "setti-style", nameAr: "سِتّي ستايل", nameEn: "Setti Style" },
  { slug: "urban-denim", nameAr: "أوربان دنيم", nameEn: "Urban Denim" },
];

interface NavCategory {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
  parentId: string | null;
}

interface NavStore {
  id: string;
  storeName: string;
  storeNameEn?: string | null;
  slug: string;
  logoUrl: string;
  productCount: number;
}

export function Navbar() {
  const { user, demoSwitchEnabled, cartCount, wishlistIds, switchDemoRole } = useAuthCart();
  const { locale, setLocale, t, localize } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const headerRef = useRef<HTMLElement | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [storesOpen, setStoresOpen] = useState(false);
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);

  const [categories, setCategories] = useState<NavCategory[]>([]);
  const [stores, setStores] = useState<NavStore[]>([]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const [catRes, storeRes] = await Promise.all([
          fetch("/api/categories"),
          fetch("/api/brands?pageSize=100"),
        ]);
        if (catRes.ok && active) {
          const cData = await catRes.json();
          if (Array.isArray(cData.categories)) {
            setCategories(cData.categories);
          }
        }
        if (storeRes.ok && active) {
          const sData = await storeRes.json();
          if (Array.isArray(sData.brands)) {
            setStores(sData.brands);
          }
        }
      } catch {
        // ignore network errors in navbar loader
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : "/shop");
    closeMenu();
  };

  const handleSwitchCustomer = async () => {
    setVendorDropdownOpen(false);
    await switchDemoRole("CUSTOMER");
    if (pathname.startsWith("/vendor") || pathname.startsWith("/admin")) {
      router.push("/");
    } else {
      router.refresh();
    }
  };

  const handleSwitchVendor = async (slug: string) => {
    setVendorDropdownOpen(false);
    await switchDemoRole("VENDOR", slug);
    if (!pathname.startsWith("/vendor")) {
      router.push("/vendor");
    } else {
      router.refresh();
    }
  };

  const handleSwitchAdmin = async () => {
    setVendorDropdownOpen(false);
    await switchDemoRole("ADMIN");
    if (!pathname.startsWith("/admin")) {
      router.push("/admin");
    } else {
      router.refresh();
    }
  };

  const closeMenu = () => {
    setMenuOpen(false);
    setCategoriesOpen(false);
    setStoresOpen(false);
  };

  const toggleMenu = () => {
    if (menuOpen) {
      closeMenu();
    } else {
      setCategoriesOpen(false);
      setStoresOpen(false);
      setMenuOpen(true);
    }
  };

  useEffect(() => {
    if (!menuOpen && !vendorDropdownOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        headerRef.current &&
        e.target instanceof Node &&
        !headerRef.current.contains(e.target)
      ) {
        closeMenu();
        setVendorDropdownOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
        setVendorDropdownOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, vendorDropdownOpen]);

  const activeVendorDisplay = user?.vendor
    ? localize(user.vendor.storeName, user.vendor.storeNameEn)
    : user?.name ?? "";

  return (
    <header ref={headerRef} className="sticky top-0 z-40">
      {/* Top Demo Role Switcher Bar (hidden cleanly in production) */}
      {demoSwitchEnabled && (
      <div className="bg-[#141414] text-[#FAF8F5] border-b border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-stone-300">
            <Sparkles className="w-3.5 h-3.5 text-[#D99B52]" />
            <span className="font-semibold text-white">
              {t("roleSwitcherLabel")}
            </span>
            <span className="hidden sm:inline text-stone-400">
              {user
                ? user.role === "ADMIN"
                  ? t("roleActiveAdmin")
                  : user.role === "VENDOR"
                  ? `${t("roleActiveVendor")} — ${activeVendorDisplay}`
                  : `${t("roleActiveCustomer")} — ${user.name}`
                : t("roleActiveGuest")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 relative">
            <button
              suppressHydrationWarning
              type="button"
              onClick={handleSwitchCustomer}
              className={`px-2.5 py-1 rounded-full transition font-medium cursor-pointer flex items-center gap-1 ${
                user?.role === "CUSTOMER"
                  ? "bg-[#FAF8F5] text-[#141414]"
                  : "bg-stone-800 text-stone-200 hover:bg-stone-700"
              }`}
            >
              <User className="w-3 h-3" />
              {t("roleBuyer")}
            </button>

            <div className="relative">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setVendorDropdownOpen((o) => !o)}
                className={`px-2.5 py-1 rounded-full transition font-medium cursor-pointer flex items-center gap-1 ${
                  user?.role === "VENDOR"
                    ? "bg-[#A45A45] text-white"
                    : "bg-stone-800 text-stone-200 hover:bg-stone-700"
                }`}
              >
                <Store className="w-3 h-3" />
                <span>
                  {user?.role === "VENDOR" && user.vendor
                    ? `${t("roleVendorStoresPrefix")}: ${localize(
                        user.vendor.storeName,
                        user.vendor.storeNameEn
                      )}`
                    : t("roleVendorDemoCount")}
                </span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {vendorDropdownOpen && (
                <div className="absolute end-0 mt-1.5 w-48 rounded-xl bg-white text-[#141414] shadow-xl border border-stone-200 py-1.5 z-50">
                  <div className="px-3 py-1 text-[11px] font-bold text-stone-400 text-start">
                    {t("drawerSelectStorePreview")}
                  </div>
                  {DEMO_VENDORS.map((v) => (
                    <button
                      suppressHydrationWarning
                      key={v.slug}
                      type="button"
                      onClick={() => handleSwitchVendor(v.slug)}
                      className={`w-full text-start px-3 py-2 text-xs font-semibold hover:bg-stone-100 flex items-center justify-between cursor-pointer ${
                        user?.vendor?.slug === v.slug
                          ? "bg-stone-100 text-[#A45A45]"
                          : ""
                      }`}
                    >
                      <span>{locale === "en" ? v.nameEn : v.nameAr}</span>
                      {user?.vendor?.slug === v.slug && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A45A45]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              suppressHydrationWarning
              type="button"
              onClick={handleSwitchAdmin}
              className={`px-2.5 py-1 rounded-full transition font-medium cursor-pointer flex items-center gap-1 ${
                user?.role === "ADMIN"
                  ? "bg-emerald-500 text-[#141414] font-bold"
                  : "bg-stone-800 text-stone-200 hover:bg-stone-700"
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              {t("roleAdmin")}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Main Navigation Bar */}
      <div className="bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6E0D6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* 3-line Menu Toggle + Brand Logo + Portal Pill */}
          <div className="flex items-center gap-3 sm:gap-5">
            <button
              suppressHydrationWarning
              type="button"
              onClick={toggleMenu}
              aria-expanded={menuOpen}
              className="p-2 rounded-lg hover:bg-stone-200/70 transition cursor-pointer"
              aria-label={menuOpen ? t("closeMenuAria") : t("openMenuAria")}
            >
              {menuOpen ? (
                <X className="w-5 h-5 text-[#141414]" />
              ) : (
                <Menu className="w-5 h-5 text-[#141414]" />
              )}
            </button>

            <Link
              href="/"
              onClick={closeMenu}
              className="flex items-baseline gap-2 group"
            >
              <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                {t("brandName")}
              </span>
              <span className="text-xs font-bold tracking-[0.18em] text-[#71717A] group-hover:text-[#A45A45] transition">
                {t("brandSub")}
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-2 text-sm font-bold text-stone-700 ms-2">
              <Link
                href="/outfits"
                onClick={closeMenu}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E0D6] hover:border-[#A45A45] text-[#141414] hover:text-[#A45A45] text-xs font-extrabold transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#A45A45]" />
                <span>{t("navOutfits")}</span>
              </Link>
              {user?.role === "VENDOR" && (
                <Link
                  href="/vendor"
                  className="px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] hover:bg-[#A45A45]/20 text-xs transition"
                >
                  {t("vendorDashboard")}
                </Link>
              )}
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className="px-3 py-1 rounded-full bg-emerald-900/10 text-emerald-900 hover:bg-emerald-900/20 text-xs transition"
                >
                  {t("adminDashboard")}
                </Link>
              )}
            </nav>
          </div>

          {/* Search, Language Toggle, Theme Toggle & Action Icons */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <form
              onSubmit={handleSearch}
              className="hidden md:flex items-center bg-white border border-[#E6E0D6] rounded-full px-3 py-1.5 w-52 lg:w-56 focus-within:border-[#141414] transition"
            >
              <input
                suppressHydrationWarning
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="bg-transparent text-xs w-full focus:outline-none placeholder:text-stone-400"
              />
              <button
                suppressHydrationWarning
                type="submit"
                aria-label={t("searchAria")}
                className="text-stone-500 hover:text-[#141414] cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {/* Sleek Single-Click Bilingual Switcher */}
            <div
              role="group"
              aria-label={t("langSwitchAria")}
              className="inline-flex items-center rounded-full border border-[#E6E0D6] bg-white p-0.5 text-[11px] font-extrabold"
            >
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setLocale("ar")}
                aria-pressed={locale === "ar"}
                className={`px-2 py-1 rounded-full transition cursor-pointer ${
                  locale === "ar"
                    ? "bg-[#141414] text-white"
                    : "text-stone-600 hover:text-[#141414]"
                }`}
              >
                عربي
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setLocale("en")}
                aria-pressed={locale === "en"}
                className={`px-2 py-1 rounded-full transition cursor-pointer inline-flex items-center gap-1 ${
                  locale === "en"
                    ? "bg-[#141414] text-white"
                    : "text-stone-600 hover:text-[#141414]"
                }`}
              >
                <Globe className="w-3 h-3 hidden sm:inline" />
                <span>EN</span>
              </button>
            </div>

            <ThemeToggle />

            <Link
              href="/wishlist"
              className="relative p-2 rounded-full hover:bg-stone-200/70 transition"
              aria-label={t("wishlistAria")}
            >
              <Heart className="w-5 h-5 text-[#141414]" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#A45A45] text-white text-[10px] font-bold flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className="relative p-2 rounded-full hover:bg-stone-200/70 transition"
              aria-label={t("cartAria")}
            >
              <ShoppingBag className="w-5 h-5 text-[#141414]" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#141414] text-white text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            <Link
              href="/auth"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-semibold transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>{user ? user.name.split(" ")[0] : t("signIn")}</span>
            </Link>
          </div>
        </div>

        {/* 3-Bar Menu Drawer */}
        {menuOpen && (
          <div className="border-t border-[#E6E0D6] bg-white shadow-xl">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-4">
              {/* Mobile Search */}
              <form
                onSubmit={handleSearch}
                className="flex md:hidden items-center bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl px-3 py-2"
              >
                <input
                  suppressHydrationWarning
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t("drawerMobileSearchPlaceholder")}
                  className="bg-transparent text-sm w-full focus:outline-none"
                />
                <button
                  suppressHydrationWarning
                  type="submit"
                  aria-label={t("searchAria")}
                >
                  <Search className="w-4 h-4 text-stone-600" />
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* Featured: Shop the Look / Outfits */}
                <Link
                  href="/outfits"
                  onClick={closeMenu}
                  className="rounded-2xl bg-[#A45A45]/10 border border-[#A45A45]/30 p-4 hover:border-[#A45A45] transition flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#141414]">
                    <Sparkles className="w-4 h-4 text-[#A45A45]" />
                    <span>{t("navOutfits")}</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    {t("drawerOutfitsDesc")}
                  </p>
                </Link>

                {/* 1. Categories */}
                <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
                  <button
                    suppressHydrationWarning
                    type="button"
                    aria-expanded={categoriesOpen}
                    onClick={() => setCategoriesOpen((v) => !v)}
                    className="w-full flex items-center justify-between text-sm font-extrabold text-[#141414] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#A45A45]" />
                      <span>{t("drawerCategories")}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        categoriesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {categoriesOpen && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Link
                        href="/shop"
                        onClick={closeMenu}
                        className="px-3 py-1 rounded-full bg-[#141414] text-white text-xs font-bold"
                      >
                        {t("drawerAllCategoriesChip")}
                      </Link>
                      {(categories.length > 0
                        ? categories
                        : [
                            { id: "men", name: "رجالي", nameEn: "Men", slug: "men", parentId: null },
                            { id: "women", name: "حريمي", nameEn: "Women", slug: "women", parentId: null },
                            { id: "streetwear", name: "ستريت وير", nameEn: "Streetwear", slug: "streetwear", parentId: null },
                            { id: "basics", name: "بيزكس", nameEn: "Basics", slug: "basics", parentId: null },
                          ]
                      ).map((cat) => (
                        <Link
                          key={cat.id}
                          href={`/shop?category=${cat.slug}`}
                          onClick={closeMenu}
                          className="px-3 py-1 rounded-full bg-white border border-[#E6E0D6] text-xs font-semibold hover:border-[#141414] transition"
                        >
                          {localize(cat.name, cat.nameEn)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Stores */}
                <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
                  <button
                    suppressHydrationWarning
                    type="button"
                    aria-expanded={storesOpen}
                    onClick={() => setStoresOpen((v) => !v)}
                    className="w-full flex items-center justify-between text-sm font-extrabold text-[#141414] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Store className="w-4 h-4 text-[#A45A45]" />
                      <span>{t("drawerStores")}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        storesOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {storesOpen && (
                    <div className="space-y-1.5 pt-1">
                      <div className="max-h-52 overflow-y-auto space-y-1.5 pe-1">
                        {stores.map((st) => (
                          <Link
                            key={st.id}
                            href={`/brand/${st.slug}`}
                            onClick={closeMenu}
                            className="flex items-center justify-between rounded-xl bg-white border border-[#E6E0D6] px-3 py-1.5 text-xs font-bold hover:border-[#141414] transition"
                          >
                            <span className="flex items-center gap-2">
                              <img
                                src={st.logoUrl}
                                alt={localize(st.storeName, st.storeNameEn)}
                                className="w-5 h-5 rounded object-cover"
                              />
                              <span>{localize(st.storeName, st.storeNameEn)}</span>
                            </span>
                            <span className="text-[11px] text-stone-400">
                              {t("drawerItemsSuffix", { count: st.productCount })}
                            </span>
                          </Link>
                        ))}
                      </div>
                      <Link
                        href="/brands"
                        onClick={closeMenu}
                        className="block text-center text-xs font-extrabold text-[#A45A45] hover:underline pt-1"
                      >
                        {t("drawerViewAllStores", { count: stores.length })}
                      </Link>
                    </div>
                  )}
                </div>

                {/* 3. My Orders */}
                <Link
                  href="/orders"
                  onClick={closeMenu}
                  className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 hover:border-[#141414] transition flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#141414]">
                    <Package className="w-4 h-4 text-[#A45A45]" />
                    <span>{t("drawerMyOrders")}</span>
                  </div>
                  <p className="text-xs text-stone-500">
                    {t("drawerMyOrdersDesc")}
                  </p>
                </Link>

                {/* 4. Contact Us */}
                <Link
                  href="/contact"
                  onClick={closeMenu}
                  className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 hover:border-[#141414] transition flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#141414]">
                    <MessageCircle className="w-4 h-4 text-[#A45A45]" />
                    <span>{t("drawerContactUs")}</span>
                  </div>
                  <p className="text-xs text-stone-500">
                    {t("drawerContactUsDesc")}
                  </p>
                </Link>
              </div>

              {(user?.role === "VENDOR" || user?.role === "ADMIN") && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                  {user?.role === "VENDOR" && (
                    <Link
                      href="/vendor"
                      onClick={closeMenu}
                      className="px-4 py-2 rounded-xl bg-[#A45A45]/10 text-[#A45A45] text-xs font-extrabold"
                    >
                      {t("drawerVendorPortalStore", {
                        store: localize(
                          user.vendor?.storeName ?? "",
                          user.vendor?.storeNameEn
                        ),
                      })}
                    </Link>
                  )}
                  {user?.role === "ADMIN" && (
                    <Link
                      href="/admin"
                      onClick={closeMenu}
                      className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-900 text-xs font-extrabold"
                    >
                      {t("drawerAdminControlPanel")}
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
