import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import {
  GENDER_PREF_COOKIE_NAME,
  normalizeGenderPreference,
  type GenderPreference,
} from "@/lib/gender";
import { parseGenderPreferenceQuery } from "@/lib/validations";

/**
 * Resolves the active GenderPreference during SSR inside a <Suspense> boundary.
 * Priority: explicit URL ?gender= -> optional ?category=men|women fallback ->
 * logged-in User.shoppingPreference -> visitor cookie `mersal_gender_pref` -> "ALL".
 */
export async function resolveServerGenderPreference(
  searchParams?: Record<string, string | string[] | undefined>,
  options?: { allowCategoryFallback?: boolean }
): Promise<{
  gender: GenderPreference;
  hasExplicitUrlParam: boolean;
}> {
  const rawGender =
    typeof searchParams?.gender === "string" ? searchParams.gender : undefined;
  const parsedUrl = parseGenderPreferenceQuery(rawGender);
  if (parsedUrl.ok && parsedUrl.gender) {
    return { gender: parsedUrl.gender, hasExplicitUrlParam: true };
  }

  if (options?.allowCategoryFallback) {
    const rawCat =
      typeof searchParams?.category === "string"
        ? searchParams.category.trim().toLowerCase()
        : undefined;
    if (rawCat === "men") {
      return { gender: "MEN", hasExplicitUrlParam: true };
    }
    if (rawCat === "women") {
      return { gender: "WOMEN", hasExplicitUrlParam: true };
    }
  }

  const [currentUser, cookieStore] = await Promise.all([
    getCurrentUser(),
    cookies(),
  ]);

  if (currentUser && currentUser.shoppingPreference !== "ALL") {
    return {
      gender: currentUser.shoppingPreference,
      hasExplicitUrlParam: false,
    };
  }

  const cookieVal = cookieStore.get(GENDER_PREF_COOKIE_NAME)?.value;
  const fromCookie = normalizeGenderPreference(cookieVal, "ALL");
  return {
    gender: fromCookie,
    hasExplicitUrlParam: false,
  };
}
