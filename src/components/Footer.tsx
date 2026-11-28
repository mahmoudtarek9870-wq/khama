import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-[#141414] text-[#FAF8F5] mt-20 border-t border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold">خامة</span>
            <span className="text-xs tracking-[0.25em] text-stone-400 font-semibold">
              KHAMA MARKETPLACE
            </span>
          </div>
          <p className="text-sm text-stone-400 leading-relaxed max-w-md">
            أول سوق إلكتروني تحريري يجمع أفضل براندات الملابس المصرية الناشئة في
            مكان واحد — خامات قطن مصري أصلية، شحن لكل المحافظات، وسياسة
            استبدال واضحة من كل براند.
          </p>
          <div className="flex flex-wrap gap-2 pt-2 text-xs text-stone-300">
            <span className="px-3 py-1 rounded-full bg-stone-800">
              كود خصم المنصة: KHAMA10
            </span>
            <span className="px-3 py-1 rounded-full bg-stone-800">
              كود كايرو ستريت: CAIRO15
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold text-white">تسوق حسب القسم</h3>
          <ul className="space-y-2 text-sm text-stone-400">
            <li>
              <Link href="/shop?category=men" className="hover:text-white transition">
                ملابس رجالي
              </Link>
            </li>
            <li>
              <Link href="/shop?category=women" className="hover:text-white transition">
                ملابس حريمي ومحتشمة
              </Link>
            </li>
            <li>
              <Link
                href="/shop?category=streetwear"
                className="hover:text-white transition"
              >
                ستريت وير أوفرسايز
              </Link>
            </li>
            <li>
              <Link href="/shop?category=basics" className="hover:text-white transition">
                بيزكس قطن مصري
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-bold text-white">خامة للبراندات والعملاء</h3>
          <ul className="space-y-2 text-sm text-stone-400">
            <li>
              <Link href="/sell-with-us" className="hover:text-white transition">
                انضم كبراند مصري
              </Link>
            </li>
            <li>
              <Link href="/orders" className="hover:text-white transition">
                تتبع الطلبات والاستبدال
              </Link>
            </li>
            <li>
              <Link href="/wishlist" className="hover:text-white transition">
                قائمة المفضلة
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-white transition">
                حقيبة التسوق
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-stone-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
          <span>© 2026 خامة | KHAMA — صُنع في مصر لدعم البراندات المحلية</span>
          <span>الدفع عند الاستلام · إنستاباي · بطاقات بنكية</span>
        </div>
      </div>
    </footer>
  );
}
