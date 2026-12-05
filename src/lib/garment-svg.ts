export type GarmentType =
  | "hoodie"
  | "tee"
  | "cargo"
  | "crewneck"
  | "abaya"
  | "dress"
  | "shirt"
  | "jeans"
  | "jacket"
  | "blazer"
  | "sweatpants";

export function buildGarmentImageUrl(params: {
  type: GarmentType;
  colorHex: string;
  brand?: string;
  badge?: string;
  view?: "front" | "detail";
}): string {
  const search = new URLSearchParams();
  search.set("type", params.type);
  search.set("color", params.colorHex);
  if (params.brand) search.set("brand", params.brand);
  if (params.badge) search.set("badge", params.badge);
  if (params.view) search.set("view", params.view);
  return `/api/garment-svg?${search.toString()}`;
}

export function buildBrandAssetUrl(params: {
  kind: "logo" | "cover" | "lookbook";
  name: string;
  subtitle?: string;
  bg?: string;
  fg?: string;
}): string {
  const search = new URLSearchParams();
  search.set("kind", params.kind);
  search.set("name", params.name);
  if (params.subtitle) search.set("subtitle", params.subtitle);
  if (params.bg) search.set("bg", params.bg);
  if (params.fg) search.set("fg", params.fg);
  return `/api/brand-svg?${search.toString()}`;
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#27272A";
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.65;
}

function escapeXml(str: string): string {
  return str
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const ALLOWED_GARMENT_TYPES = new Set<string>([
  "hoodie",
  "tee",
  "cargo",
  "crewneck",
  "abaya",
  "dress",
  "shirt",
  "jeans",
  "jacket",
  "blazer",
  "sweatpants",
]);

export function renderGarmentSvg(options: {
  type: string;
  color: string;
  brand?: string;
  badge?: string;
  view?: string;
}): string {
  const safeType = ALLOWED_GARMENT_TYPES.has(options.type)
    ? options.type
    : "shirt";
  const rawColor = /^#[0-9a-fA-F]{6}$/.test(options.color)
    ? options.color
    : "#18181B";
  const light = isLightColor(rawColor);
  const shade = adjustHex(rawColor, light ? -24 : -18);
  const deepShade = adjustHex(rawColor, light ? -42 : -32);
  const highlight = adjustHex(rawColor, light ? -10 : 28);
  const strokeColor = light ? "#B8B2A8" : "#0A0A0B";
  const stitchColor = light ? "rgba(60,55,48,0.35)" : "rgba(255,255,255,0.28)";
  const brandLabel = escapeXml((options.brand || "KHAMA").slice(0, 22));
  const badgeLabel = escapeXml((options.badge || "EGYPTIAN CRAFT").slice(0, 18));
  const isDetail = options.view === "detail";

  let garmentPath = "";

  switch (safeType) {
    case "hoodie":
      garmentPath = `
        <g transform="translate(0, 12)">
          <!-- Hood back -->
          <path d="M180 78 C180 42, 220 34, 240 34 C260 34, 300 42, 300 78 L286 112 L194 112 Z" fill="${deepShade}" stroke="${strokeColor}" stroke-width="2"/>
          <!-- Body & dropped sleeves -->
          <path d="M192 98 L108 134 L74 284 L124 298 L148 192 L150 422 L330 422 L332 192 L356 298 L406 284 L372 134 L288 98 C272 122, 208 122, 192 98 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Ribbed cuffs & hem -->
          <rect x="150" y="400" width="180" height="22" rx="3" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <path d="M74 284 L124 298 L120 315 L70 301 Z" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <path d="M406 284 L356 298 L360 315 L410 301 Z" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <!-- Hood front rim -->
          <path d="M184 96 C204 128, 276 128, 296 96 C284 62, 260 52, 240 52 C220 52, 196 62, 184 96 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="2"/>
          <!-- Kangaroo pocket -->
          <path d="M182 290 L298 290 L314 374 L166 374 Z" fill="${shade}" stroke="${stitchColor}" stroke-width="1.8" stroke-dasharray="4 3"/>
          <!-- Drawstrings -->
          <path d="M225 114 L222 178" stroke="${light ? "#52525B" : "#E4E4E7"}" stroke-width="3" stroke-linecap="round"/>
          <path d="M255 114 L258 174" stroke="${light ? "#52525B" : "#E4E4E7"}" stroke-width="3" stroke-linecap="round"/>
          <!-- Seam details -->
          <path d="M150 185 L150 400 M330 185 L330 400" stroke="${stitchColor}" stroke-width="1.3" stroke-dasharray="3 3"/>
        </g>
      `;
      break;

    case "tee":
      garmentPath = `
        <g transform="translate(0, 18)">
          <path d="M188 86 L92 126 L68 228 L138 242 L148 188 L148 424 L332 424 L332 188 L342 242 L412 228 L388 126 L292 86 C272 114, 208 114, 188 86 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Thick ribbed collar -->
          <path d="M188 86 C208 116, 272 116, 292 86 C282 76, 200 76, 188 86 Z" fill="${deepShade}" stroke="${strokeColor}" stroke-width="2"/>
          <path d="M180 92 C206 128, 274 128, 300 92" fill="none" stroke="${shade}" stroke-width="8" stroke-linecap="round"/>
          <path d="M180 92 C206 128, 274 128, 300 92" fill="none" stroke="${stitchColor}" stroke-width="1.4" stroke-dasharray="3 3"/>
          <!-- Shoulder & hem stitching -->
          <line x1="148" y1="406" x2="332" y2="406" stroke="${stitchColor}" stroke-width="1.4" stroke-dasharray="3 3"/>
          <rect x="266" y="168" width="42" height="16" rx="2" fill="${highlight}" opacity="0.7" stroke="${stitchColor}" stroke-width="1"/>
        </g>
      `;
      break;

    case "crewneck":
      garmentPath = `
        <g transform="translate(0, 18)">
          <path d="M190 88 L104 126 L70 296 L122 310 L148 192 L150 418 L330 418 L332 192 L358 310 L410 296 L376 126 L290 88 C268 116, 212 116, 190 88 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M190 88 C212 118, 268 118, 290 88 C278 78, 202 78, 190 88 Z" fill="${deepShade}" stroke="${strokeColor}" stroke-width="1.8"/>
          <path d="M228 116 L240 138 L252 116" fill="${shade}" stroke="${stitchColor}" stroke-width="1.4"/>
          <rect x="150" y="394" width="180" height="24" rx="2" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <path d="M70 296 L122 310 L118 326 L66 312 Z" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <path d="M410 296 L358 310 L362 326 L414 312 Z" fill="${shade}" stroke="${strokeColor}" stroke-width="1.5"/>
        </g>
      `;
      break;

    case "cargo":
    case "sweatpants":
      garmentPath = `
        <g transform="translate(0, 12)">
          <!-- Waistband -->
          <rect x="148" y="66" width="184" height="34" rx="4" fill="${shade}" stroke="${strokeColor}" stroke-width="2"/>
          <!-- Drawstring -->
          <path d="M234 86 L228 128 M246 86 L252 128" stroke="${light ? "#52525B" : "#E4E4E7"}" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Wide legs -->
          <path d="M148 100 L122 444 L218 444 L236 220 L244 220 L262 444 L358 444 L332 100 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          ${
            options.type === "cargo"
              ? `
          <!-- Cargo utility pockets -->
          <rect x="122" y="218" width="44" height="68" rx="3" fill="${shade}" stroke="${strokeColor}" stroke-width="1.6"/>
          <rect x="122" y="218" width="44" height="18" rx="2" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.3"/>
          <rect x="314" y="218" width="44" height="68" rx="3" fill="${shade}" stroke="${strokeColor}" stroke-width="1.6"/>
          <rect x="314" y="218" width="44" height="18" rx="2" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.3"/>`
              : `
          <!-- Jogger center seams -->
          <line x1="176" y1="120" x2="170" y2="435" stroke="${stitchColor}" stroke-width="1.4" stroke-dasharray="4 3"/>
          <line x1="304" y1="120" x2="310" y2="435" stroke="${stitchColor}" stroke-width="1.4" stroke-dasharray="4 3"/>`
          }
          <line x1="240" y1="104" x2="240" y2="215" stroke="${stitchColor}" stroke-width="1.5"/>
        </g>
      `;
      break;

    case "jeans":
      garmentPath = `
        <g transform="translate(0, 12)">
          <rect x="148" y="64" width="184" height="32" rx="3" fill="${shade}" stroke="${strokeColor}" stroke-width="2"/>
          <circle cx="240" cy="80" r="4.5" fill="#D4AF37" stroke="#785A12" stroke-width="1"/>
          <path d="M148 96 L118 446 L216 446 L236 226 L244 226 L264 446 L362 446 L332 96 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Denim contrast stitching -->
          <path d="M156 108 C178 134, 186 154, 152 162" fill="none" stroke="#D99B52" stroke-width="1.8"/>
          <path d="M324 108 C302 134, 294 154, 328 162" fill="none" stroke="#D99B52" stroke-width="1.8"/>
          <path d="M240 96 L240 218" stroke="#D99B52" stroke-width="1.8"/>
          <path d="M126 432 L214 432 M266 432 L354 432" stroke="#D99B52" stroke-width="1.5" stroke-dasharray="4 2"/>
        </g>
      `;
      break;

    case "jacket":
      garmentPath = `
        <g transform="translate(0, 16)">
          <path d="M192 84 L106 122 L72 296 L124 308 L150 186 L152 406 L328 406 L330 186 L356 308 L408 296 L374 122 L288 84 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Collar lapels -->
          <path d="M192 84 L240 124 L176 132 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <path d="M288 84 L240 124 L304 132 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <!-- Center placket & metallic buttons -->
          <line x1="240" y1="124" x2="240" y2="406" stroke="${strokeColor}" stroke-width="2"/>
          <circle cx="240" cy="168" r="4" fill="#D4D4D8" stroke="#52525B" stroke-width="1"/>
          <circle cx="240" cy="224" r="4" fill="#D4D4D8" stroke="#52525B" stroke-width="1"/>
          <circle cx="240" cy="280" r="4" fill="#D4D4D8" stroke="#52525B" stroke-width="1"/>
          <circle cx="240" cy="336" r="4" fill="#D4D4D8" stroke="#52525B" stroke-width="1"/>
          <!-- Chest flap pockets -->
          <rect x="174" y="166" width="46" height="54" rx="2" fill="${shade}" stroke="${stitchColor}" stroke-width="1.6"/>
          <rect x="260" y="166" width="46" height="54" rx="2" fill="${shade}" stroke="${stitchColor}" stroke-width="1.6"/>
        </g>
      `;
      break;

    case "abaya":
    case "dress":
      garmentPath = `
        <g transform="translate(0, 10)">
          <!-- Flowing silhouette -->
          <path d="M196 72 L94 122 L66 286 L136 296 L154 198 L128 456 L352 456 L326 198 L344 296 L414 286 L386 122 L284 72 C264 98, 216 98, 196 72 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Center drape / kimono lapel -->
          <path d="M196 72 L240 218 L284 72" fill="none" stroke="${shade}" stroke-width="10" stroke-linejoin="round"/>
          <line x1="240" y1="218" x2="240" y2="456" stroke="${stitchColor}" stroke-width="1.6"/>
          <!-- Waist tie belt -->
          <rect x="148" y="218" width="184" height="16" rx="4" fill="${deepShade}" stroke="${strokeColor}" stroke-width="1.5"/>
          <path d="M214 234 L196 292 M254 234 L270 288" stroke="${deepShade}" stroke-width="8" stroke-linecap="round"/>
          <!-- Vertical fold lines -->
          <path d="M180 264 L164 446 M300 264 L316 446" stroke="${stitchColor}" stroke-width="1.4" stroke-dasharray="4 3"/>
        </g>
      `;
      break;

    case "blazer":
      garmentPath = `
        <g transform="translate(0, 14)">
          <path d="M192 84 L112 120 L82 308 L130 318 L152 192 L148 424 L332 424 L328 192 L350 318 L398 308 L368 120 L288 84 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2"/>
          <path d="M192 84 L240 232 L176 172 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <path d="M288 84 L240 232 L304 172 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <line x1="240" y1="232" x2="240" y2="424" stroke="${strokeColor}" stroke-width="1.8"/>
          <circle cx="240" cy="256" r="4.5" fill="${deepShade}" stroke="${strokeColor}" stroke-width="1.2"/>
          <circle cx="240" cy="306" r="4.5" fill="${deepShade}" stroke="${strokeColor}" stroke-width="1.2"/>
          <line x1="170" y1="312" x2="216" y2="312" stroke="${stitchColor}" stroke-width="2"/>
          <line x1="264" y1="312" x2="310" y2="312" stroke="${stitchColor}" stroke-width="2"/>
        </g>
      `;
      break;

    case "shirt":
    default:
      garmentPath = `
        <g transform="translate(0, 16)">
          <path d="M192 84 L106 122 L72 296 L124 308 L150 186 L150 420 L330 420 L330 186 L356 308 L408 296 L374 122 L288 84 Z" fill="url(#fabricGrad)" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M192 84 L240 120 L182 128 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <path d="M288 84 L240 120 L298 128 Z" fill="${highlight}" stroke="${strokeColor}" stroke-width="1.8"/>
          <rect x="232" y="120" width="16" height="300" fill="${shade}" opacity="0.55" stroke="${stitchColor}" stroke-width="1"/>
          <circle cx="240" cy="154" r="3.5" fill="${light ? "#A1A1AA" : "#E4E4E7"}"/>
          <circle cx="240" cy="214" r="3.5" fill="${light ? "#A1A1AA" : "#E4E4E7"}"/>
          <circle cx="240" cy="274" r="3.5" fill="${light ? "#A1A1AA" : "#E4E4E7"}"/>
          <circle cx="240" cy="334" r="3.5" fill="${light ? "#A1A1AA" : "#E4E4E7"}"/>
          <rect x="266" y="176" width="44" height="50" rx="2" fill="${shade}" stroke="${stitchColor}" stroke-width="1.4"/>
        </g>
      `;
      break;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 560" width="480" height="560">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F7F5F0"/>
      <stop offset="100%" stop-color="#ECE7DF"/>
    </linearGradient>
    <linearGradient id="fabricGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${highlight}"/>
      <stop offset="55%" stop-color="${rawColor}"/>
      <stop offset="100%" stop-color="${shade}"/>
    </linearGradient>
    <radialGradient id="studioGlow" cx="50%" cy="42%" r="52%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="480" height="560" fill="url(#bgGrad)"/>
  <circle cx="240" cy="250" r="210" fill="url(#studioGlow)"/>
  ${
    isDetail
      ? `<g transform="translate(240, 265) scale(1.26) translate(-240, -255)">${garmentPath}</g>`
      : garmentPath
  }
  <!-- Editorial Top & Bottom Metadata -->
  <rect x="24" y="22" width="136" height="26" rx="13" fill="#141414" fill-opacity="0.07"/>
  <text x="92" y="39" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" letter-spacing="1.2" fill="#27272A">${badgeLabel}</text>
  <circle cx="444" cy="35" r="9" fill="${rawColor}" stroke="#D4D4D8" stroke-width="2"/>
  <line x1="28" y1="510" x2="452" y2="510" stroke="#141414" stroke-opacity="0.1"/>
  <text x="28" y="534" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5" fill="#18181B">${brandLabel}</text>
  <text x="452" y="534" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="600" fill="#71717A">${isDetail ? "DETAIL VIEW" : "KHAMA ARCHIVE"}</text>
</svg>`;
}

export function renderBrandSvg(options: {
  kind: string;
  name: string;
  subtitle?: string;
  bg?: string;
  fg?: string;
}): string {
  const safeKind =
    options.kind === "logo" ||
    options.kind === "lookbook" ||
    options.kind === "cover"
      ? options.kind
      : "logo";
  const bg = /^#[0-9a-fA-F]{6}$/.test(options.bg || "")
    ? (options.bg as string)
    : "#141414";
  const fg = /^#[0-9a-fA-F]{6}$/.test(options.fg || "")
    ? (options.fg as string)
    : "#FAF8F5";
  const rawName = (options.name || "KHAMA").slice(0, 60);
  const rawSub = (options.subtitle || "EGYPTIAN LABEL").slice(0, 80);
  const name = escapeXml(rawName.slice(0, 28));
  const subtitle = escapeXml(rawSub.slice(0, 40));

  if (safeKind === "logo") {
    const initials = escapeXml(
      rawName
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "KH"
    );
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
      <rect width="200" height="200" rx="36" fill="${bg}"/>
      <rect x="14" y="14" width="172" height="172" rx="26" fill="none" stroke="${fg}" stroke-opacity="0.2" stroke-width="2"/>
      <text x="100" y="102" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="800" fill="${fg}">${initials}</text>
      <text x="100" y="146" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="600" letter-spacing="1.5" fill="${fg}" fill-opacity="0.82">${name}</text>
    </svg>`;
  }

  if (safeKind === "lookbook") {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 620" width="480" height="620">
      <defs>
        <linearGradient id="lbBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F5F0E8"/>
          <stop offset="100%" stop-color="#E7DFD3"/>
        </linearGradient>
        <linearGradient id="coatGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${adjustHex(bg, 18)}"/>
          <stop offset="100%" stop-color="${bg}"/>
        </linearGradient>
      </defs>
      <rect width="480" height="620" fill="url(#lbBg)"/>
      <circle cx="240" cy="240" r="195" fill="#FFFFFF" fill-opacity="0.55"/>
      <!-- Editorial Stylized Silhouette: Head + Layered Top + Trouser/Skirt -->
      <circle cx="240" cy="112" r="24" fill="#D5C2B2"/>
      <path d="M222 142 C222 134 258 134 258 142 L262 158 L218 158 Z" fill="#D5C2B2"/>
      <!-- Inner Tee / Shirt Layer -->
      <path d="M204 156 L276 156 L284 295 L196 295 Z" fill="#FAF8F5" stroke="#D6CEC2" stroke-width="2"/>
      <!-- Outer Jacket / Hoodie / Kimono Layer -->
      <path d="M168 170 L208 152 L226 176 L226 322 L156 318 L142 260 Z" fill="url(#coatGrad)"/>
      <path d="M312 170 L272 152 L254 176 L254 322 L324 318 L338 260 Z" fill="url(#coatGrad)"/>
      <!-- Trousers / Skirt Silhouette -->
      <path d="M192 316 L288 316 L302 522 L252 522 L240 398 L228 522 L178 522 Z" fill="${adjustHex(bg, 30)}" stroke="#141414" stroke-opacity="0.16" stroke-width="2"/>
      <!-- Editorial Badges -->
      <rect x="24" y="24" width="132" height="28" rx="14" fill="#141414"/>
      <text x="90" y="42" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="800" letter-spacing="1.4" fill="#FAF8F5">SHOP THE LOOK</text>
      <line x1="28" y1="554" x2="452" y2="554" stroke="#141414" stroke-opacity="0.14"/>
      <text x="28" y="582" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="800" letter-spacing="1.5" fill="#141414">${name}</text>
      <text x="452" y="582" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="#A45A45">${subtitle}</text>
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420" width="1200" height="420">
    <defs>
      <linearGradient id="cGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg}"/>
        <stop offset="100%" stop-color="${adjustHex(bg, 26)}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="420" fill="url(#cGrad)"/>
    <circle cx="980" cy="110" r="240" fill="${fg}" fill-opacity="0.05"/>
    <circle cx="180" cy="360" r="180" fill="${fg}" fill-opacity="0.04"/>
    <text x="600" y="198" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="56" font-weight="800" fill="${fg}">${name}</text>
    <text x="600" y="252" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" letter-spacing="3" fill="${fg}" fill-opacity="0.75">${subtitle}</text>
  </svg>`;
}
