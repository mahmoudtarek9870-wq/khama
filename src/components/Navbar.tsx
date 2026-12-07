"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Globe,
  Heart,
  Layers,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
  X,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { MersalLogoMark } from "@/components/MersalLogoMark";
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
  const {
    user,
    authLoading,
    demoSwitchEnabled,
    cartCount,
    wishlistIds,
    switchDemoRole,
    logout,
  } = useAuthCart();
  const { locale, setLocale, t, localize } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const headerRef = useRef<HTMLElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasMenuOpenRef = useRef(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [storesOpen, setStoresOpen] = useState(false);
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const [categories, setCategories] = useState<NavCategory[]>([]);
  const [stores, setStores] = useState<NavStore[]>([]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const [catRes, storeRes] = await Promise.all([
          fetch("/api/categories", { cache: "no-store" }),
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
    setSearchOpen(false);
    closeMenu();
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : "/shop");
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
    if (
      typeof document !== "undefined" &&
      drawerRef.current?.contains(document.activeElement)
    ) {
      menuButtonRef.current?.focus({ preventScroll: true });
    }
    setMenuOpen(false);
    setCategoriesOpen(false);
    setStoresOpen(false);
  };

  const closeUserMenu = () => {
    setUserMenuOpen(false);
  };

  const toggleSearch = () => {
    setMenuOpen(false);
    setUserMenuOpen(false);
    setVendorDropdownOpen(false);
    setSearchOpen((prev) => !prev);
  };

  const toggleMenu = () => {
    setUserMenuOpen(false);
    setSearchOpen(false);
    if (menuOpen) {
      closeMenu();
    } else {
      setCategoriesOpen(false);
      setStoresOpen(false);
      setMenuOpen(true);
    }
  };

  const handleLogout = async () => {
    setUserMenuOpen(false);
    closeMenu();
    await logout();
    if (
      pathname.startsWith("/vendor") ||
      pathname.startsWith("/admin") ||
      pathname.startsWith("/orders") ||
      pathname.startsWith("/account")
    ) {
      router.push("/");
    } else {
      router.refresh();
    }
  };

  useEffect(() => {
    if (!searchOpen) return;
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [searchOpen]);

  useEffect(() => {
    if (menuOpen) {
      wasMenuOpenRef.current = true;
      const prevBodyOverflow = document.body.style.overflow;
      const prevBodyPaddingRight = document.body.style.paddingRight;
      const scrollbarGap =
        window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      if (scrollbarGap > 0) {
        document.body.style.paddingRight = `${scrollbarGap}px`;
      }
      const frame = requestAnimationFrame(() => {
        drawerCloseBtnRef.current?.focus({ preventScroll: true });
      });
      return () => {
        cancelAnimationFrame(frame);
        document.body.style.overflow = prevBodyOverflow;
        document.body.style.paddingRight = prevBodyPaddingRight;
      };
    } else if (wasMenuOpenRef.current) {
      wasMenuOpenRef.current = false;
      const frame = requestAnimationFrame(() => {
        menuButtonRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen && !vendorDropdownOpen && !userMenuOpen && !searchOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;

      const insideHeader = headerRef.current?.contains(target) ?? false;
      const insideDrawer = drawerRef.current?.contains(target) ?? false;

      if (!insideHeader && !insideDrawer) {
        closeMenu();
        setVendorDropdownOpen(false);
        setSearchOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
        setVendorDropdownOpen(false);
        setUserMenuOpen(false);
        setSearchOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, vendorDropdownOpen, userMenuOpen, searchOpen]);

  const activeVendorDisplay = user?.vendor
    ? localize(user.vendor.storeName, user.vendor.storeNameEn)
    : user?.name ?? "";

  const userFirstName = user?.name.trim().split(/\s+/)[0] || user?.name || "";
  const userAvatarInitial = Array.from(userFirstName)[0]?.toUpperCase() || "M";
  const userRoleBadgeLabel = user
    ? user.role === "ADMIN" && user.hasVendorAccess
      ? t("roleCombinedOwner")
      : user.role === "ADMIN"
      ? t("roleAdmin")
      : user.role === "VENDOR"
      ? t("roleActiveVendor")
      : t("roleActiveCustomer")
    : "";
  const userSubLabel = user
    ? user.email && !user.email.endsWith("@phone.mersal.eg")
      ? user.email
      : user.phone
    : "";

  const isEn = locale === "en";
  const drawerId = "mersal-nav-drawer";

  return (
    <>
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
        <div className="max-w-7xl mx-auto px-2 sm:px-6 h-16 flex items-center justify-between gap-1.5 sm:gap-4">
          {/* 3-line Menu Toggle + Brand Logo + Portal Pill */}
          <div className="flex items-center gap-1 sm:gap-4 shrink-0">
            <button
              ref={menuButtonRef}
              suppressHydrationWarning
              type="button"
              onClick={toggleMenu}
              aria-expanded={menuOpen}
              aria-controls={drawerId}
              className="p-1.5 sm:p-2 rounded-lg hover:bg-stone-200/70 transition cursor-pointer shrink-0"
              aria-label={menuOpen ? t("closeMenuAria") : t("openMenuAria")}
            >
              <span className="relative block w-5 h-5" aria-hidden="true">
                <Menu
                  className={`w-5 h-5 text-[#141414] absolute inset-0 transition-[transform,opacity] duration-200 motion-reduce:transition-none ${
                    menuOpen
                      ? "opacity-0 rotate-90 scale-75"
                      : "opacity-100 rotate-0 scale-100"
                  }`}
                />
                <X
                  className={`w-5 h-5 text-[#141414] absolute inset-0 transition-[transform,opacity] duration-200 motion-reduce:transition-none ${
                    menuOpen
                      ? "opacity-100 rotate-0 scale-100"
                      : "opacity-0 -rotate-90 scale-75"
                  }`}
                />
              </span>
            </button>

            <Link
              href="/"
              onClick={() => {
                closeMenu();
                closeUserMenu();
                setSearchOpen(false);
              }}
              className="flex items-center gap-1 sm:gap-2 group shrink-0"
            >
              <MersalLogoMark className="w-[22px] h-[22px] sm:w-8 sm:h-8 shrink-0" />
              <span className="text-[15px] sm:text-2xl font-extrabold tracking-tight text-[#141414] whitespace-nowrap leading-none">
                {t("brandName")}
              </span>
              <span className="hidden xl:inline text-xs font-bold tracking-[0.18em] text-[#71717A] group-hover:text-[#A45A45] transition whitespace-nowrap">
                {t("brandSub")}
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1.5 lg:gap-2 text-sm font-bold text-stone-700 ms-1 shrink-0">
              <Link
                href="/outfits"
                onClick={closeMenu}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E6E0D6] hover:border-[#A45A45] text-[#141414] hover:text-[#A45A45] text-xs font-extrabold transition whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#A45A45] shrink-0" />
                <span>{t("navOutfits")}</span>
              </Link>
              {(user?.role === "VENDOR" || user?.hasVendorAccess) && (
                <Link
                  href="/vendor"
                  className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-[#A45A45]/10 text-[#A45A45] hover:bg-[#A45A45]/20 text-xs transition whitespace-nowrap"
                >
                  {t("vendorDashboard")}
                </Link>
              )}
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className="hidden lg:inline-flex items-center px-3 py-1 rounded-full bg-emerald-900/10 text-emerald-900 hover:bg-emerald-900/20 text-xs transition whitespace-nowrap"
                >
                  {t("adminDashboard")}
                </Link>
              )}
            </nav>
          </div>

          {/* Search Toggle, Language Toggle, Theme Toggle, Action Icons & User Chip */}
          <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
            <button
              suppressHydrationWarning
              type="button"
              onClick={toggleSearch}
              aria-expanded={searchOpen}
              aria-label={t("searchAria")}
              title={t("searchPlaceholder")}
              className={`p-1 sm:p-2 rounded-full border transition cursor-pointer shrink-0 ${
                searchOpen
                  ? "bg-[#141414] text-white border-[#141414]"
                  : "border-transparent hover:bg-stone-200/70 text-[#141414]"
              }`}
            >
              <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            </button>

            {/* Compact Mobile Single-Button + Desktop Dual Bilingual Switcher */}
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
              aria-label={t("langSwitchAria")}
              className="sm:hidden inline-flex items-center px-2 py-1 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-[10px] font-extrabold text-[#141414] transition cursor-pointer shrink-0"
            >
              {locale === "ar" ? "EN" : "عربي"}
            </button>

            <div
              role="group"
              aria-label={t("langSwitchAria")}
              className="hidden sm:inline-flex items-center rounded-full border border-[#E6E0D6] bg-white p-0.5 text-[11px] font-extrabold shrink-0"
            >
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setLocale("ar")}
                aria-pressed={locale === "ar"}
                className={`px-1.5 sm:px-2 py-1 rounded-full transition cursor-pointer ${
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
                className={`px-1.5 sm:px-2 py-1 rounded-full transition cursor-pointer inline-flex items-center gap-1 ${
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
              className="relative p-1 sm:p-2 rounded-full hover:bg-stone-200/70 transition shrink-0"
              aria-label={t("wishlistAria")}
            >
              <Heart className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-[#141414]" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] sm:min-w-[18px] h-4 sm:h-[18px] px-1 rounded-full bg-[#A45A45] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className="relative p-1 sm:p-2 rounded-full hover:bg-stone-200/70 transition shrink-0"
              aria-label={t("cartAria")}
            >
              <ShoppingBag className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-[#141414]" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -end-0.5 min-w-[16px] sm:min-w-[18px] h-4 sm:h-[18px] px-1 rounded-full bg-[#141414] text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Always-Visible Account Chip / Sign In (Mobile & Desktop) */}
            {authLoading && !user ? (
              <div
                aria-hidden="true"
                className="h-7 sm:h-8 w-16 sm:w-24 rounded-full border border-[#E6E0D6] bg-white/70 animate-pulse shrink-0"
              />
            ) : user ? (
              <div ref={userMenuRef} className="relative shrink-0">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    closeMenu();
                    setSearchOpen(false);
                    setUserMenuOpen((prev) => !prev);
                  }}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  aria-label={t("accountMenuAria")}
                  className="inline-flex items-center gap-1 sm:gap-1.5 ps-1 pe-1.5 sm:ps-1.5 sm:pe-2.5 py-1 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-bold text-[#141414] transition cursor-pointer"
                >
                  <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#141414] text-white text-[10px] sm:text-[11px] font-extrabold flex items-center justify-center shrink-0">
                    {userAvatarInitial}
                  </span>
                  <span className="max-w-[46px] sm:max-w-[120px] truncate">
                    {userFirstName}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-stone-500 transition-transform shrink-0 ${
                      userMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {userMenuOpen && (
                  <div
                    role="menu"
                    aria-label={t("accountMenuAria")}
                    className="absolute end-0 mt-2 w-64 max-w-[calc(100vw-1.25rem)] rounded-2xl bg-white border border-[#E6E0D6] shadow-xl overflow-hidden z-50"
                  >
                    {/* User Identity Header */}
                    <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E6E0D6] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-extrabold text-[#141414] truncate">
                          {user.name}
                        </p>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E6E0D6] text-[10px] font-extrabold text-stone-700 shrink-0">
                          {userRoleBadgeLabel}
                        </span>
                      </div>
                      {userSubLabel && (
                        <p
                          dir="ltr"
                          className="text-[11px] text-stone-500 truncate text-start"
                        >
                          {userSubLabel}
                        </p>
                      )}
                    </div>

                    {/* Quick Account Links */}
                    <div className="p-1.5 space-y-0.5">
                      <Link
                        role="menuitem"
                        href="/auth"
                        onClick={closeUserMenu}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#141414] hover:bg-stone-100 flex items-center gap-2.5 transition"
                      >
                        <Settings className="w-4 h-4 text-[#A45A45] shrink-0" />
                        <span>{t("accountSettings")}</span>
                      </Link>

                      <Link
                        role="menuitem"
                        href="/orders"
                        onClick={closeUserMenu}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#141414] hover:bg-stone-100 flex items-center gap-2.5 transition"
                      >
                        <Package className="w-4 h-4 text-[#A45A45] shrink-0" />
                        <span>{t("myOrdersNav")}</span>
                      </Link>

                      {(user.role === "VENDOR" || user.hasVendorAccess) && (
                        <Link
                          role="menuitem"
                          href="/vendor"
                          onClick={closeUserMenu}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold text-[#A45A45] hover:bg-stone-100 flex items-center gap-2.5 transition"
                        >
                          <Store className="w-4 h-4 shrink-0" />
                          <span>{t("vendorDashboard")}</span>
                        </Link>
                      )}

                      {user.role === "ADMIN" && (
                        <Link
                          role="menuitem"
                          href="/admin"
                          onClick={closeUserMenu}
                          className="w-full px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 hover:bg-stone-100 flex items-center gap-2.5 transition"
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>{t("adminDashboard")}</span>
                        </Link>
                      )}
                    </div>

                    {/* Sign Out Action */}
                    <div className="p-1.5 border-t border-[#E6E0D6]">
                      <button
                        suppressHydrationWarning
                        role="menuitem"
                        type="button"
                        onClick={() => void handleLogout()}
                        className="w-full px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-stone-100 flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <LogOut className="w-4 h-4 shrink-0" />
                        <span>{t("signOut")}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-[11px] sm:text-xs font-bold text-[#141414] transition whitespace-nowrap shrink-0"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>{t("signIn")}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Collapsible Search Bar Strip */}
        {searchOpen && (
          <div className="border-t border-[#E6E0D6] bg-white/95">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5">
              <form
                onSubmit={handleSearch}
                className="flex items-center gap-2 bg-[#FAF8F5] border border-[#E6E0D6] focus-within:border-[#141414] rounded-2xl px-3.5 py-2 transition shadow-sm"
              >
                <Search className="w-4 h-4 text-stone-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  suppressHydrationWarning
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  className="bg-transparent text-sm w-full focus:outline-none placeholder:text-stone-400"
                />
                {searchTerm && (
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      setSearchTerm("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label={locale === "en" ? "Clear" : "مسح"}
                    className="p-1 rounded-full text-stone-400 hover:text-[#141414] transition cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  suppressHydrationWarning
                  type="submit"
                  className="px-3.5 py-1.5 rounded-xl bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer shrink-0"
                >
                  {t("searchAria")}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label={t("closeMenuAria")}
                  className="p-1.5 rounded-xl border border-[#E6E0D6] bg-white text-stone-600 hover:text-[#141414] hover:border-[#141414] transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        )}

      </div>
    </header>

      {/* Slide-In Side Navigation Drawer (Animated Open & Close, RTL Right / LTR Left) */}
      <div
        id={drawerId}
        aria-hidden={!menuOpen}
        inert={!menuOpen}
        className={`fixed inset-0 z-50 ${
          menuOpen ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        {/* Dimmed Backdrop */}
        <div
          onClick={closeMenu}
          aria-hidden="true"
          className={`fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            menuOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Drawer Panel */}
        <aside
          ref={drawerRef}
          role="dialog"
          aria-modal={menuOpen ? "true" : undefined}
          aria-label={t("openMenuAria")}
          className={`fixed top-0 bottom-0 z-10 w-[min(90vw,390px)] sm:w-[410px] bg-white border-[#E6E0D6] shadow-2xl flex flex-col will-change-transform transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isEn ? "left-0 border-r" : "right-0 border-l"
          } ${
            menuOpen
              ? "translate-x-0 opacity-100"
              : isEn
              ? "-translate-x-full opacity-0"
              : "translate-x-full opacity-0"
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between px-4 sm:px-5 h-16 border-b border-[#E6E0D6] shrink-0">
            <Link
              href="/"
              onClick={closeMenu}
              className="flex items-center gap-2"
            >
              <MersalLogoMark className="w-7 h-7 shrink-0" />
              <span className="text-lg font-extrabold tracking-tight text-[#141414] leading-none">
                {t("brandName")}
              </span>
              <span className="text-[11px] font-bold tracking-[0.16em] text-[#71717A]">
                {t("brandSub")}
              </span>
            </Link>
            <button
              ref={drawerCloseBtnRef}
              suppressHydrationWarning
              type="button"
              onClick={closeMenu}
              aria-label={t("closeMenuAria")}
              className="p-2 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] text-[#141414] hover:border-[#141414] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Content */}
          <nav
            aria-label={t("openMenuAria")}
            className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-5 space-y-4"
          >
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
                className="p-1 cursor-pointer"
              >
                <Search className="w-4 h-4 text-stone-600" />
              </button>
            </form>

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
              <p className="text-xs text-stone-600">{t("drawerOutfitsDesc")}</p>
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
                  className={`w-4 h-4 transition-transform duration-200 ${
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
                  className={`w-4 h-4 transition-transform duration-200 ${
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
              <p className="text-xs text-stone-500">{t("drawerMyOrdersDesc")}</p>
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

            {(user?.role === "VENDOR" ||
              user?.role === "ADMIN" ||
              user?.hasVendorAccess) && (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                {(user?.role === "VENDOR" || user?.hasVendorAccess) && (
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
          </nav>
        </aside>
      </div>
    </>
  );
}
