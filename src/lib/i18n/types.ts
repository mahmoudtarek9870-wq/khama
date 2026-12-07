export type Locale = "ar" | "en";

export const LOCALE_COOKIE_NAME = "mersal_locale";
export const DEFAULT_LOCALE: Locale = "ar";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export interface TranslationDictionary {
  brandName: string;
  brandSub: string;
  siteTitle: string;
  siteDescription: string;

  // Quick Role Switcher Bar
  roleSwitcherLabel: string;
  roleBuyer: string;
  roleBuyerName: string;
  roleVendorStoresPrefix: string;
  roleVendorDemoCount: string;
  roleAdmin: string;
  roleAdminFull: string;
  roleCombinedOwner: string;
  roleActiveGuest: string;
  roleActiveCustomer: string;
  roleActiveVendor: string;
  roleActiveAdmin: string;

  // Navbar & Drawer
  openMenuAria: string;
  closeMenuAria: string;
  vendorDashboard: string;
  adminDashboard: string;
  searchPlaceholder: string;
  searchAria: string;
  wishlistAria: string;
  cartAria: string;
  signIn: string;
  accountSettings: string;
  myOrdersNav: string;
  signOut: string;
  accountMenuAria: string;
  langSwitchToEn: string;
  langSwitchToAr: string;
  langSwitchAria: string;

  // Theme Toggle
  themeDark: string;
  themeLight: string;
  themeDarkSwitchTitle: string;
  themeLightSwitchTitle: string;

  // 3-bar Menu Drawer
  drawerCategories: string;
  drawerAllProducts: string;
  drawerStores: string;
  drawerViewAllStores: string;
  drawerLoadingStores: string;
  drawerMyOrders: string;
  drawerMyOrdersDesc: string;
  drawerContactUs: string;
  drawerContactUsDesc: string;
  drawerSellWithUs: string;
  drawerItemsSuffix: string;
  drawerSelectStorePreview: string;
  drawerAllCategoriesChip: string;
  drawerMobileSearchPlaceholder: string;
  drawerVendorPortalStore: string;
  drawerAdminControlPanel: string;

  // Footer
  footerTagline: string;
  footerExploreHeading: string;
  footerMen: string;
  footerWomen: string;
  footerAllCategories: string;
  footerStores: string;
  footerUsersHeading: string;
  footerOrders: string;
  footerContact: string;
  footerSellWithUs: string;
  footerCart: string;
  footerCopyright: string;
  footerPaymentSummary: string;

  // /brands Directory Page
  brandsTitle: string;
  brandsSubtitle: string;
  backToAllProducts: string;
  showingStoresLabel: string;
  storesParticipatingUnit: string;
  pageOfLabel: string;
  clearFilters: string;
  sortByLabel: string;
  styleFilterLabel: string;
  priceTierFilterLabel: string;
  allChip: string;
  itemsAvailableUnit: string;
  freeShippingAbove: string;
  flatShippingLabel: string;
  visitStoreLink: string;
  risingStoreBadge: string;
  sponsoredStoreBadge: string;
  noStoresTitle: string;
  noStoresSubtitle: string;
  previousPage: string;
  nextPageLabel: string;
  pageItemPrefix: string;
  paginationStatusMore: string;
  paginationStatusLast: string;
  adminDebugTitle: string;
  sortModeKeyLabel: string;
  bypassedKeyLabel: string;
  boolTrue: string;
  boolFalse: string;

  // Store Style Tags (strict single-language)
  style_streetwear: string;
  style_basic: string;
  style_oversized: string;
  style_formal: string;
  style_modest: string;
  style_denim: string;
  style_linen: string;

  // Price Tiers (strict single-language)
  tier_budget: string;
  tier_mid: string;
  tier_premium: string;

  // Store Sort Modes
  sort_recommended: string;
  sort_top_rated: string;
  sort_best_selling: string;
  sort_newest: string;
  sort_lowest_price: string;
  sort_most_stock: string;

  // Outfits & Shop the Look
  navOutfits: string;
  drawerOutfitsDesc: string;
  shopTheLookHeading: string;
  shopTheLookSub: string;
  viewAllOutfits: string;
  outfitBadgeLabel: string;
  outfitPiecesCount: string;
  outfitSaveAmount: string;
  outfitSavePct: string;
  outfitUnavailableBadge: string;
  outfitStoreLooksHeading: string;

  // Forgot Password
  forgotEmailNotFound: string;
  forgotResetSent: string;
}

export type TranslationKey = keyof TranslationDictionary;
