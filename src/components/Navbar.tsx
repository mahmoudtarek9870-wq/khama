"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Heart,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  X,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";

const DEMO_VENDORS = [
  { slug: "cairo-street", name: "كايرو ستريت" },
  { slug: "nile-basics", name: "نيل بيزكس" },
  { slug: "setti-style", name: "سِتّي ستايل" },
  { slug: "urban-denim", name: "أوربان دنيم" },
];

export function Navbar() {
  const { user, cartCount, wishlistIds, switchDemoRole } = useAuthCart();
  const router = useRouter();
  const pathname = usePathname();
  const [searchTerm, setSearchTerm] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [vendorDropdownOpen, setVendorDropdownOpen] = useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : "/shop");
    setMobileOpen(false);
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

  return (
    <header className="sticky top-0 z-40">
      {/* Top Demo Role Switcher Bar */}
      <div className="bg-[#141414] text-[#FAF8F5] border-b border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-stone-300">
            <Sparkles className="w-3.5 h-3.5 text-[#D99B52]" />
            <span className="font-semibold text-white">مبدّل الأدوار السريع:</span>
            <span className="hidden sm:inline text-stone-400">
              {user
                ? user.role === "ADMIN"
                  ? "الإدارة العليا (Super Admin)"
                  : user.role === "VENDOR"
                  ? `تاجر — ${user.vendor?.storeName ?? user.name}`
                  : `المشتري — ${user.name}`
                : "زائر (غير مسجل)"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 relative">
            <button suppressHydrationWarning
              type="button"
              onClick={handleSwitchCustomer}
              className={`px-2.5 py-1 rounded-full transition font-medium cursor-pointer flex items-center gap-1 ${
                user?.role === "CUSTOMER"
                  ? "bg-[#FAF8F5] text-[#141414]"
                  : "bg-stone-800 text-stone-200 hover:bg-stone-700"
              }`}
            >
              <User className="w-3 h-3" />
              المشتري
            </button>

            <div className="relative">
              <button suppressHydrationWarning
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
                    ? `التاجر: ${user.vendor.storeName}`
                    : "التاجر (4 براندات)"}
                </span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {vendorDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-48 rounded-xl bg-white text-[#141414] shadow-xl border border-stone-200 py-1.5 z-50">
                  <div className="px-3 py-1 text-[11px] font-bold text-stone-400">
                    اختر البراند للمعاينة
                  </div>
                  {DEMO_VENDORS.map((v) => (
                    <button suppressHydrationWarning
                      key={v.slug}
                      type="button"
                      onClick={() => handleSwitchVendor(v.slug)}
                      className={`w-full text-right px-3 py-2 text-xs font-semibold hover:bg-stone-100 flex items-center justify-between cursor-pointer ${
                        user?.vendor?.slug === v.slug
                          ? "bg-stone-100 text-[#A45A45]"
                          : ""
                      }`}
                    >
                      <span>{v.name}</span>
                      {user?.vendor?.slug === v.slug && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#A45A45]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button suppressHydrationWarning
              type="button"
              onClick={handleSwitchAdmin}
              className={`px-2.5 py-1 rounded-full transition font-medium cursor-pointer flex items-center gap-1 ${
                user?.role === "ADMIN"
                  ? "bg-emerald-500 text-[#141414] font-bold"
                  : "bg-stone-800 text-stone-200 hover:bg-stone-700"
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              الإدارة
            </button>
          </div>
        </div>
      </div>

      {/* Main Navigation Bar */}
      <div className="bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E6E0D6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Mobile menu toggle + Brand Logo */}
          <div className="flex items-center gap-3">
            <button suppressHydrationWarning
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2 rounded-lg hover:bg-stone-200/70"
              aria-label="القائمة"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link href="/" className="flex items-baseline gap-2 group">
              <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                خامة
              </span>
              <span className="text-xs font-bold tracking-[0.22em] text-[#71717A] group-hover:text-[#A45A45] transition">
                KHAMA
              </span>
            </Link>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-stone-700">
            <Link
              href="/shop"
              className={`hover:text-[#141414] transition ${
                pathname === "/shop" ? "text-[#141414] underline underline-offset-8" : ""
              }`}
            >
              تصفح الكتالوج
            </Link>
            <Link
              href="/shop?category=streetwear"
              className="hover:text-[#141414] transition"
            >
              ستريت وير
            </Link>
            <Link
              href="/shop?category=women"
              className="hover:text-[#141414] transition"
            >
              حريمي
            </Link>
            <Link
              href="/orders"
              className={`hover:text-[#141414] transition ${
                pathname === "/orders" ? "text-[#141414] underline underline-offset-8" : ""
              }`}
            >
              طلباتي
            </Link>
            <Link
              href="/sell-with-us"
              className={`hover:text-[#A45A45] transition ${
                pathname === "/sell-with-us" ? "text-[#A45A45]" : ""
              }`}
            >
              انضم كبراند
            </Link>
            {user?.role === "VENDOR" && (
              <Link
                href="/vendor"
                className="px-3 py-1.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] hover:bg-[#A45A45]/20 transition"
              >
                لوحة التاجر
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="px-3 py-1.5 rounded-full bg-emerald-900/10 text-emerald-900 hover:bg-emerald-900/20 transition"
              >
                لوحة الإدارة
              </Link>
            )}
          </nav>

          {/* Search & Action Icons */}
          <div className="flex items-center gap-2 sm:gap-3">
            <form
              onSubmit={handleSearch}
              className="hidden md:flex items-center bg-white border border-[#E6E0D6] rounded-full px-3 py-1.5 w-56 focus-within:border-[#141414] transition"
            >
              <input suppressHydrationWarning
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث عن هودي، كتان، براند..."
                className="bg-transparent text-xs w-full focus:outline-none placeholder:text-stone-400"
              />
              <button suppressHydrationWarning
                type="submit"
                aria-label="بحث"
                className="text-stone-500 hover:text-[#141414] cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            <Link
              href="/wishlist"
              className="relative p-2 rounded-full hover:bg-stone-200/70 transition"
              aria-label="المفضلة"
            >
              <Heart className="w-5 h-5 text-[#141414]" />
              {wishlistIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#A45A45] text-white text-[10px] font-bold flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              href="/cart"
              className="relative p-2 rounded-full hover:bg-stone-200/70 transition"
              aria-label="حقيبة التسوق"
            >
              <ShoppingBag className="w-5 h-5 text-[#141414]" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#141414] text-white text-[10px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            <Link
              href="/auth"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6E0D6] bg-white hover:border-[#141414] text-xs font-semibold transition"
            >
              <User className="w-3.5 h-3.5" />
              <span>{user ? user.name.split(" ")[0] : "دخول"}</span>
            </Link>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#E6E0D6] bg-white px-4 py-4 space-y-3">
            <form
              onSubmit={handleSearch}
              className="flex items-center bg-[#FAF8F5] border border-[#E6E0D6] rounded-xl px-3 py-2"
            >
              <input suppressHydrationWarning
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث في منتجات البراندات المصرية..."
                className="bg-transparent text-sm w-full focus:outline-none"
              />
              <button suppressHydrationWarning type="submit" aria-label="بحث">
                <Search className="w-4 h-4 text-stone-600" />
              </button>
            </form>
            <div className="grid grid-cols-2 gap-2 text-sm font-semibold">
              <Link
                href="/shop"
                onClick={() => setMobileOpen(false)}
                className="p-2.5 rounded-xl bg-[#FAF8F5]"
              >
                تصفح الكتالوج
              </Link>
              <Link
                href="/orders"
                onClick={() => setMobileOpen(false)}
                className="p-2.5 rounded-xl bg-[#FAF8F5]"
              >
                طلباتي
              </Link>
              <Link
                href="/sell-with-us"
                onClick={() => setMobileOpen(false)}
                className="p-2.5 rounded-xl bg-[#FAF8F5]"
              >
                انضم كبراند
              </Link>
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="p-2.5 rounded-xl bg-[#FAF8F5]"
              >
                الحساب
              </Link>
              {user?.role === "VENDOR" && (
                <Link
                  href="/vendor"
                  onClick={() => setMobileOpen(false)}
                  className="p-2.5 rounded-xl bg-[#A45A45]/10 text-[#A45A45] col-span-2"
                >
                  لوحة تحكم التاجر ({user.vendor?.storeName})
                </Link>
              )}
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="p-2.5 rounded-xl bg-emerald-50 text-emerald-900 col-span-2"
                >
                  لوحة تحكم الإدارة
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
