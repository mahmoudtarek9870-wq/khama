import type { FitFeedback, ProductSize } from "@prisma/client";

export type FitPreference = "FITTED" | "REGULAR" | "OVERSIZED";
export type BodyBuild = "SLIM" | "AVERAGE" | "BROAD";
export type GarmentCutType = "SLIM" | "REGULAR" | "OVERSIZED";

export interface FitProfile {
  heightCm: number;
  weightKg: number;
  fitPreference: FitPreference;
  bodyBuild: BodyBuild;
}

export interface FitFinderVariant {
  id: string;
  size: ProductSize;
  colorName: string;
  colorHex: string;
  stockQuantity: number;
}

export interface FitFinderProductInput {
  title: string;
  description: string;
  categorySlug?: string;
  sizeChartJson: string;
  variants: FitFinderVariant[];
  reviews: { fitFeedback: FitFeedback }[];
}

export interface FitAlternativeSuggestion {
  kind: "OTHER_COLOR" | "CLOSEST_SIZE" | "NONE";
  message: string;
  colorHex?: string;
  colorName?: string;
  size?: ProductSize;
}

export interface FitFinderResult {
  recommendedSize: ProductSize;
  confidence: number;
  garmentCut: GarmentCutType;
  reasons: string[];
  isAvailableInSelectedColor: boolean;
  selectedColorStock: number;
  alternativeSuggestion: FitAlternativeSuggestion | null;
}

const ORDERED_SIZES: ProductSize[] = ["XS", "S", "M", "L", "XL", "XXL"];

export const FIT_PREFERENCE_OPTIONS: {
  key: FitPreference;
  label: string;
  subtitle: string;
}[] = [
  {
    key: "FITTED",
    label: "مظبوط على الجسم",
    subtitle: "قصّة محددة وقريبة من الجسم",
  },
  {
    key: "REGULAR",
    label: "عادي ومريح",
    subtitle: "توازن مثالي للحركة اليومية",
  },
  {
    key: "OVERSIZED",
    label: "واسع أوفرسايز",
    subtitle: "مساحة إضافية وستريت ستايل",
  },
];

export const BODY_BUILD_OPTIONS: { key: BodyBuild; label: string }[] = [
  { key: "SLIM", label: "نحيف" },
  { key: "AVERAGE", label: "متوسط" },
  { key: "BROAD", label: "عريض" },
];

export const CUT_TYPE_LABELS: Record<GarmentCutType, string> = {
  REGULAR: "عادي (Regular)",
  OVERSIZED: "أوفرسايز (Oversized)",
  SLIM: "مظبوط (Slim)",
};

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function interpolate(
  val: number,
  anchors: readonly [number, number][]
): number {
  if (val <= anchors[0]![0]) return anchors[0]![1];
  for (let i = 1; i < anchors.length; i++) {
    const [x0, y0] = anchors[i - 1]!;
    const [x1, y1] = anchors[i]!;
    if (val <= x1) {
      const t = (val - x0) / (x1 - x0);
      return y0 + t * (y1 - y0);
    }
  }
  return anchors[anchors.length - 1]![1];
}

export function extractCutTypeFromChart(
  sizeChartJson: string
): GarmentCutType | null {
  try {
    const parsed = JSON.parse(sizeChartJson) as { cutType?: unknown };
    if (
      parsed.cutType === "SLIM" ||
      parsed.cutType === "REGULAR" ||
      parsed.cutType === "OVERSIZED"
    ) {
      return parsed.cutType;
    }
    return null;
  } catch {
    return null;
  }
}

export function detectGarmentCut(
  product: Pick<
    FitFinderProductInput,
    "title" | "description" | "categorySlug" | "sizeChartJson"
  >
): GarmentCutType {
  const explicitCut = extractCutTypeFromChart(product.sizeChartJson);
  if (explicitCut) return explicitCut;

  const text = `${product.title} ${product.description}`.toLowerCase();

  if (
    /أوفرسايز|بوكسي|باجي|كارجو|وايد\s*ليج|oversized|boxy|baggy|wide-leg|relaxed/.test(
      text
    )
  ) {
    return "OVERSIZED";
  }

  if (/سليم|كروب|محدد|ضيق|slim|fitted|cropped/.test(text)) {
    return "SLIM";
  }

  // Inspect size chart M chest width if available
  try {
    const chart = JSON.parse(product.sizeChartJson) as {
      headers?: string[];
      rows?: string[][];
    };
    const mRow = chart.rows?.find((r) => r[0]?.toUpperCase() === "M");
    const chestVal = mRow?.[1] ? Number(mRow[1]) : NaN;
    if (!Number.isNaN(chestVal)) {
      if (chestVal >= 118) return "OVERSIZED";
    }
  } catch {
    // ignore invalid chart json
  }

  if (product.categorySlug === "streetwear") {
    return "OVERSIZED";
  }

  return "REGULAR";
}

export function calculateSmartFit(
  profile: FitProfile,
  product: FitFinderProductInput,
  selectedColorHex: string
): FitFinderResult {
  const heightCm = clamp(Math.round(profile.heightCm), 145, 210);
  const weightKg = clamp(Math.round(profile.weightKg), 40, 140);
  const fitPreference = profile.fitPreference;
  const bodyBuild = profile.bodyBuild || "AVERAGE";

  // 1. Weight-first sizing calibrated to Egyptian apparel sizing (0=XS .. 5=XXL)
  // Midpoints: XS ~50kg, S ~60kg, M ~72kg, L ~84kg, XL ~96kg, XXL ~108kg
  const weightScore = interpolate(weightKg, [
    [48, 0.0],
    [60, 1.0],
    [72, 2.0],
    [84, 3.0],
    [96, 4.0],
    [108, 5.0],
  ]);

  // Gentle height & BMI frame adjustment (length for tall frames, compact adjustment only if BMI is lean/normal)
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);

  let frameShift = 0;
  if (heightCm >= 184 && weightScore < 3.5) {
    // Tall frame needs extra torso/sleeve length
    frameShift += Math.min(0.45, (heightCm - 181) * 0.045);
  } else if (heightCm <= 162 && bmi < 25 && weightScore > 0.8) {
    // Shorter lean/average frame fits slightly more compactly
    frameShift -= Math.min(0.25, (163 - heightCm) * 0.025);
  }

  if (bmi >= 28 && weightScore < 4.5) {
    // Higher BMI requires chest/waist ease regardless of shorter height
    frameShift += Math.min(0.35, (bmi - 27) * 0.05);
  }

  let score = weightScore + frameShift;

  const reasons: string[] = [];
  const buildLabel =
    BODY_BUILD_OPTIONS.find((b) => b.key === bodyBuild)?.label ?? "متوسط";
  const prefLabel =
    FIT_PREFERENCE_OPTIONS.find((p) => p.key === fitPreference)?.label ??
    "عادي ومريح";

  reasons.push(
    `بناءً على قياساتك (${heightCm} سم، ${weightKg} كجم، بنية ${buildLabel}) وتفضيل اللبس «${prefLabel}».`
  );

  if (bodyBuild === "SLIM") {
    score -= 0.25;
  } else if (bodyBuild === "BROAD") {
    score += 0.35;
  }

  // 2. Garment Cut Awareness (prevents double-sizing up on oversized streetwear)
  const garmentCut = detectGarmentCut(product);

  if (garmentCut === "OVERSIZED") {
    if (fitPreference === "OVERSIZED") {
      // Already cut oversized: keep natural score (never double-size up)
      reasons.push(
        "القطعة مصممة بقصّة أوفرسايز واسعة أصلاً، لذا مقاسك الأساسي يمنحك الوسع المطلوب بدون مبالغة."
      );
    } else if (fitPreference === "REGULAR") {
      score -= 0.2;
      reasons.push(
        "تمت مراعاة أن قصّة القطعة واسعة (Oversized) لتحصل على توازن مريح."
      );
    } else {
      // FITTED preference on an OVERSIZED garment
      score -= 0.6;
      reasons.push(
        "بما أن القطعة بقصّة أوفرسايز وتفضّل اللبس المظبوط، اقترحنا مقاساً أنسب لمحيط الجسم."
      );
    }
  } else if (garmentCut === "SLIM") {
    if (fitPreference === "FITTED") {
      reasons.push("قصّة القطعة مظبوطة أصلاً وتناسب تفضيلك بشكل مباشر.");
    } else if (fitPreference === "REGULAR") {
      score += 0.4;
    } else {
      score += 0.85;
      reasons.push(
        "القطعة بقصّة Slim، لذلك تم رفع المقاس لتمنحك الإحساس الواسع المطلوب."
      );
    }
  } else {
    // REGULAR cut
    if (fitPreference === "FITTED") score -= 0.45;
    if (fitPreference === "OVERSIZED") score += 0.55;
  }

  // 3. Crowd-Sourced Review Calibration (majority consensus shifts 0.55; mixed signal nudges 0.2)
  const totalReviews = product.reviews.length;
  let hasClearCrowdSignal = false;

  if (totalReviews >= 2) {
    const runsSmall = product.reviews.filter(
      (r) => r.fitFeedback === "RUNS_SMALL"
    ).length;
    const runsLarge = product.reviews.filter(
      (r) => r.fitFeedback === "RUNS_LARGE"
    ).length;
    const trueToSize = product.reviews.filter(
      (r) => r.fitFeedback === "TRUE_TO_SIZE"
    ).length;

    const smallRatio = runsSmall / totalReviews;
    const largeRatio = runsLarge / totalReviews;
    const trueRatio = trueToSize / totalReviews;

    if (smallRatio >= 0.6) {
      score += 0.55;
      hasClearCrowdSignal = true;
      reasons.push(
        `أشار ${Math.round(
          smallRatio * 100
        )}% من المشترين إلى أن القطعة أضيق من المعتاد، فتمت زيادة المقاس نصف درجة.`
      );
    } else if (smallRatio >= 0.5 && smallRatio > largeRatio) {
      score += 0.25;
      hasClearCrowdSignal = true;
      reasons.push(
        `أشار ${Math.round(
          smallRatio * 100
        )}% من المشترين إلى أن القطعة تميل للضيق قليلاً، وتمت مراعاة ذلك في التوصية.`
      );
    } else if (largeRatio >= 0.6) {
      score -= 0.55;
      hasClearCrowdSignal = true;
      reasons.push(
        `أفاد ${Math.round(
          largeRatio * 100
        )}% من المشترين بأن القطعة أوسع من المعتاد، فتم ضبط التوصية للأسفل.`
      );
    } else if (largeRatio >= 0.5 && largeRatio > smallRatio) {
      score -= 0.25;
      hasClearCrowdSignal = true;
      reasons.push(
        `أفاد ${Math.round(
          largeRatio * 100
        )}% من المشترين بأن القطعة تميل للوسع قليلاً، وتمت مراعاة ذلك.`
      );
    } else if (trueRatio >= 0.5) {
      hasClearCrowdSignal = true;
      reasons.push(
        `تؤكد تقييمات المشترين (${Math.round(
          trueRatio * 100
        )}%) أن مقاس هذه القطعة مظبوط بالملّي.`
      );
    }
  }

  // 4. Map continuous score to nearest size offered by the product
  const clampedScore = clamp(score, 0, 5);
  const offeredSizeSet = new Set(product.variants.map((v) => v.size));
  const offeredIndices = ORDERED_SIZES.map((sz, idx) =>
    offeredSizeSet.has(sz) ? idx : -1
  ).filter((idx) => idx >= 0);

  let bestIdx = Math.round(clampedScore);
  if (offeredIndices.length > 0 && !offeredSizeSet.has(ORDERED_SIZES[bestIdx]!)) {
    bestIdx = offeredIndices.reduce((best, curr) =>
      Math.abs(curr - clampedScore) < Math.abs(best - clampedScore)
        ? curr
        : best
    );
  }

  const recommendedSize = ORDERED_SIZES[bestIdx] ?? "M";

  // Confidence score (84% - 96%)
  const boundaryDist = Math.abs(clampedScore - bestIdx);
  let confidence = Math.round(94 - boundaryDist * 10);
  if (hasClearCrowdSignal) confidence += 1;
  if (!offeredSizeSet.has(ORDERED_SIZES[Math.round(clampedScore)]!)) {
    confidence -= 3;
  }
  confidence = clamp(confidence, 84, 96);

  // 5. Stock-Aware Cross-Check
  const selectedColorVariants = product.variants.filter(
    (v) => v.colorHex === selectedColorHex
  );
  const matchingVariant = selectedColorVariants.find(
    (v) => v.size === recommendedSize
  );
  const selectedColorStock = matchingVariant?.stockQuantity ?? 0;
  const isAvailableInSelectedColor = selectedColorStock > 0;

  let alternativeSuggestion: FitAlternativeSuggestion | null = null;

  if (!isAvailableInSelectedColor) {
    const otherColorMatch = product.variants.find(
      (v) =>
        v.colorHex !== selectedColorHex &&
        v.size === recommendedSize &&
        v.stockQuantity > 0
    );

    if (otherColorMatch) {
      alternativeSuggestion = {
        kind: "OTHER_COLOR",
        colorHex: otherColorMatch.colorHex,
        colorName: otherColorMatch.colorName,
        size: recommendedSize,
        message: `مقاس ${recommendedSize} نفد من هذا اللون، لكنه متوفر الآن بلون «${otherColorMatch.colorName}» (${otherColorMatch.stockQuantity} قطع متاحة).`,
      };
    } else {
      const inStockSameColor = selectedColorVariants
        .filter((v) => v.stockQuantity > 0)
        .sort((a, b) => {
          const distA = Math.abs(ORDERED_SIZES.indexOf(a.size) - bestIdx);
          const distB = Math.abs(ORDERED_SIZES.indexOf(b.size) - bestIdx);
          if (distA !== distB) return distA - distB;
          return ORDERED_SIZES.indexOf(b.size) - ORDERED_SIZES.indexOf(a.size);
        });

      const closestInColor = inStockSameColor[0];
      if (closestInColor) {
        alternativeSuggestion = {
          kind: "CLOSEST_SIZE",
          size: closestInColor.size,
          message: `مقاس ${recommendedSize} نفد من هذا اللون؛ أقرب مقاس متاح حالياً في نفس اللون هو ${closestInColor.size} (${closestInColor.stockQuantity} متاح).`,
        };
      } else {
        const anyAvailable = product.variants.find((v) => v.stockQuantity > 0);
        if (anyAvailable) {
          alternativeSuggestion = {
            kind: "OTHER_COLOR",
            colorHex: anyAvailable.colorHex,
            colorName: anyAvailable.colorName,
            size: anyAvailable.size,
            message: `هذا اللون غير متاح بمقاس ${recommendedSize}؛ يمكنك اختيار «${anyAvailable.colorName}» بمقاس ${anyAvailable.size}.`,
          };
        } else {
          alternativeSuggestion = {
            kind: "NONE",
            message: `مقاس ${recommendedSize} نفدت كميته حالياً من جميع الألوان المتوفرة.`,
          };
        }
      }
    }
  }

  return {
    recommendedSize,
    confidence,
    garmentCut,
    reasons: reasons.slice(0, 3),
    isAvailableInSelectedColor,
    selectedColorStock,
    alternativeSuggestion,
  };
}
