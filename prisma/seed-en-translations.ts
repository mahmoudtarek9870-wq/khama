import type { PrismaClient } from "@prisma/client";

const CATEGORY_EN: Record<string, string> = {
  men: "Men",
  women: "Women",
  streetwear: "Streetwear",
  basics: "Basics",
  hoodies: "Oversized Hoodies",
  denim: "Jeans & Denim",
  "cotton-tees": "Cotton T-Shirts",
  "abaya-kimono": "Kimonos & Abayas",
};

const VENDOR_EN: Record<
  string,
  { storeNameEn: string; bioEn: string; returnPolicyEn: string }
> = {
  "cairo-street": {
    storeNameEn: "Cairo Street",
    bioEn:
      "Downtown Cairo-born Egyptian streetwear label crafted in heavyweight 420 GSM cotton and functional oversized silhouettes.",
    returnPolicyEn:
      "Free exchange or refund within 14 days of delivery with original tags attached.",
  },
  "nile-basics": {
    storeNameEn: "Nile Basics",
    bioEn:
      "Everyday essentials spun from long-staple Mahalla and Mansoura Egyptian cotton with minimal fits and lasting colorfastness.",
    returnPolicyEn:
      "Instant size exchange within 14 days or full refund within 7 days of delivery.",
  },
  "setti-style": {
    storeNameEn: "Setti Style",
    bioEn:
      "Modern modest womenswear blending flowing silhouettes with fine Egyptian linen and luxury crepe fabrics.",
    returnPolicyEn:
      "14-day exchange or return across all abayas, dresses, and ready-to-wear pieces.",
  },
  "urban-denim": {
    storeNameEn: "Urban Denim",
    bioEn:
      "Egyptian denim studio specializing in wide-leg 14oz jeans and hand-washed denim jackets built with reinforced seams.",
    returnPolicyEn:
      "Free size exchange within 14 days or courier return within 10 days.",
  },
  "alex-harbor": {
    storeNameEn: "Alex Harbor",
    bioEn:
      "Alexandria coastal label specializing in breathable linen shirts and lightweight cotton tees for everyday wear.",
    returnPolicyEn:
      "14-day easy size exchange or refund via doorstep courier.",
  },
  "maadi-linen": {
    storeNameEn: "Maadi Linen",
    bioEn:
      "Dedicated to fluid 100% natural linen silhouettes in calm, earthy tones inspired by Cairo neighborhoods.",
    returnPolicyEn:
      "14-day exchange or refund on unworn items with original tags.",
  },
  "zamalek-studio": {
    storeNameEn: "Zamalek Studio",
    bioEn:
      "Contemporary smart-casual pieces tailored from curated fabrics for workdays and evening outings.",
    returnPolicyEn:
      "7-day return and 14-day size exchange on all studio garments.",
  },
  "shubra-clique": {
    storeNameEn: "Shubra Clique",
    bioEn:
      "Youth-driven streetwear brand focused on heavyweight hoodies, utility cargos, and boxy oversized cuts.",
    returnPolicyEn:
      "Free size replacement within 14 days of receipt.",
  },
  "dumyati-knits": {
    storeNameEn: "Dumyati Knits",
    bioEn:
      "Crafted fleece sweatshirts and heavy knitwear using premium Egyptian yarns and clean finishing.",
    returnPolicyEn:
      "14-day exchange or return on all fleece and knitwear items.",
  },
  "giza-cotton": {
    storeNameEn: "Giza Cotton",
    bioEn:
      "Value-driven everyday basics crafted from long-staple Giza Egyptian cotton with dependable quality.",
    returnPolicyEn:
      "14-day free exchange or refund guarantee.",
  },
  "asyut-heritage": {
    storeNameEn: "Asyut Heritage",
    bioEn:
      "Modern Upper-Egyptian inspired modest abayas and flowing maxi dresses crafted from natural linen and crepe.",
    returnPolicyEn:
      "14-day exchange or return on all modest pieces.",
  },
  "red-sea-flow": {
    storeNameEn: "Red Sea Flow",
    bioEn:
      "Breezy travel-ready resort shirts, lightweight cargo trousers, and breathable coastal tees.",
    returnPolicyEn:
      "10-day return or 14-day size swap nationwide.",
  },
  "mohandessin-look": {
    storeNameEn: "Mohandessin Look",
    bioEn:
      "Clean men's and women's smart silhouettes with durable woven fabrics designed for office and campus.",
    returnPolicyEn:
      "14-day exchange or refund with tags intact.",
  },
  "portsaid-workwear": {
    storeNameEn: "Port Said Workwear",
    bioEn:
      "Rugged canvas jackets, raw workwear denim, and triple-stitched heavyweight overshirts built in Egypt.",
    returnPolicyEn:
      "14-day size exchange or return guarantee.",
  },
  "taj-linen": {
    storeNameEn: "Taj Linen",
    bioEn:
      "Refined modest abayas, pleated midi dresses, and long tunics sewn in fine Egyptian crepe and linen.",
    returnPolicyEn:
      "Free size exchange within 14 days of delivery.",
  },
  "fustat-atelier": {
    storeNameEn: "Fustat Atelier",
    bioEn:
      "Curated womenswear collection spanning tailored blazers, boxy denim jackets, and summer dresses.",
    returnPolicyEn:
      "14-day return or exchange on unworn garments.",
  },
  "southside-cairo": {
    storeNameEn: "Southside Cairo",
    bioEn:
      "Bold Cairo street culture expressed through 400 GSM fleece hoodies, wide sweatpants, and baggy denim.",
    returnPolicyEn:
      "14-day hassle-free exchange or refund.",
  },
  "october-motion": {
    storeNameEn: "October Motion",
    bioEn:
      "Active everyday stretch cotton tees, zip-pocket sweatpants, and lightweight training hoodies.",
    returnPolicyEn:
      "14-day size exchange across all activewear.",
  },
  "mansoura-seams": {
    storeNameEn: "Mansoura Seams",
    bioEn:
      "Delta-manufactured denim shirts, relaxed jeans, and double-needle classic denim jackets.",
    returnPolicyEn:
      "14-day free exchange or courier return.",
  },
  "heliopolis-mode": {
    storeNameEn: "Heliopolis Mode",
    bioEn:
      "Modern everyday apparel for men and women balancing clean Egyptian fabrics with accessible budget pricing.",
    returnPolicyEn:
      "14-day easy size exchange and return policy.",
  },
  "delta-loom": {
    storeNameEn: "Delta Loom",
    bioEn:
      "Emerging Tanta knitwear brand crafting breathable summer and winter cardigans in 100% Egyptian yarn.",
    returnPolicyEn:
      "14-day exchange on all knitwear pieces.",
  },
};

const PRODUCT_EN: Record<string, { titleEn: string; descriptionEn: string }> = {
  "wust-elbalad-heavy-hoodie": {
    titleEn: "Wust El-Balad Heavy Oversized Hoodie 420 GSM",
    descriptionEn:
      "Boxy oversized hoodie in heavyweight 420 GSM brushed Egyptian cotton with dropped shoulders and reinforced double-lined hood.",
  },
  "zamalek-boxy-heavy-tee": {
    titleEn: "Zamalek Edition Boxy Heavyweight Tee",
    descriptionEn:
      "Heavy 260 GSM combed cotton boxy t-shirt with clean streetwear proportions and durable ribbed neckline.",
  },
  "ripstop-utility-cargo-pants": {
    titleEn: "Ripstop Utility Multi-Pocket Cargo Pants",
    descriptionEn:
      "Relaxed utility cargo trousers in tear-resistant cotton ripstop with articulated knees and ankle drawcords.",
  },
  "stone-washed-crewneck": {
    titleEn: "Stone-Washed Vintage Fleece Crewneck",
    descriptionEn:
      "Relaxed 380 GSM garment-dyed stone-washed crewneck sweatshirt with soft fleece interior.",
  },
  "egyptian-cotton-essential-tee": {
    titleEn: "Luxury Long-Staple Egyptian Cotton Tee 240 GSM",
    descriptionEn:
      "Breathable long-staple Egyptian cotton everyday t-shirt engineered for pre-shrunk durability.",
  },
  "nile-linen-overshirt": {
    titleEn: "Natural Nile Linen Relaxed Overshirt",
    descriptionEn:
      "Versatile pure linen overshirt with chest utility pockets and breathable tailored drape for warm evenings.",
  },
  "french-terry-wide-sweatpants": {
    titleEn: "French Terry Wide-Leg Lounge Sweatpants",
    descriptionEn:
      "Wide-leg 100% cotton French terry sweatpants with deep side pockets and elasticated drawstring waist.",
  },
  "mercerized-basic-crewneck": {
    titleEn: "Mercerized Basic Egyptian Cotton Crewneck",
    descriptionEn:
      "Ultra-smooth mercerized cotton crewneck pullover with subtle sheen and clean regular-fit tailoring.",
  },
  "maadi-linen-wrap-kimono": {
    titleEn: "Maadi Open Belted Natural Linen Kimono",
    descriptionEn:
      "Modest full-length Egyptian linen kimono featuring a detachable waist belt and airy wide sleeves.",
  },
  "pleated-crepe-modest-dress": {
    titleEn: "Silky Crepe Pleated Modest Midi Dress",
    descriptionEn:
      "Elegant pleated silky crepe midi dress offering full modest coverage with graceful movement.",
  },
  "relaxed-tailored-women-blazer": {
    titleEn: "Relaxed Tailored Women's Classic Collar Blazer",
    descriptionEn:
      "Structured yet effortless relaxed-fit crepe blazer designed for office, campus, and smart modest layering.",
  },
  "setti-everyday-crepe-abaya": {
    titleEn: "Setti Everyday Emirati Crepe Abaya",
    descriptionEn:
      "Lightweight wrinkle-resistant crepe everyday abaya with crisp seams and easy open-or-closed styling.",
  },
  "baggy-wide-leg-14oz-jeans": {
    titleEn: "Baggy Wide-Leg 14oz Ice-Wash Selvedge Jeans",
    descriptionEn:
      "Authentic heavyweight 14oz non-stretch Egyptian denim in a crisp ice wash and roomy wide-leg fit.",
  },
  "cropped-90s-denim-trucker-jacket": {
    titleEn: "Cropped 90s Boxy Denim Trucker Jacket",
    descriptionEn:
      "90s-inspired cropped boxy denim jacket with vintage copper hardware and enzyme-washed texture.",
  },
  "carpenter-contrast-stitch-jeans": {
    titleEn: "Carpenter Contrast-Stitch Wide Jeans",
    descriptionEn:
      "Street-ready carpenter denim trousers featuring hammer-loop detailing and heavy contrast topstitching.",
  },
  "lightweight-denim-overshirt-women": {
    titleEn: "Women's Lightweight Oversized Denim Overshirt",
    descriptionEn:
      "Soft washed 8oz denim overshirt cut comfortably oversized for effortless year-round layering.",
  },
  "alex-harbor-linen-shirt": {
    titleEn: "Alex Harbor Breezy Linen Shirt — Sea Blue",
    descriptionEn:
      "Coastal-inspired pure linen button-up shirt with breathable weave suited for warm Alexandria days.",
  },
  "alex-harbor-basic-tee": {
    titleEn: "Alexandria Basic 220 GSM Cotton Tee",
    descriptionEn:
      "Lightweight breathable 220 GSM cotton t-shirt pre-washed for soft everyday comfort.",
  },
  "alex-harbor-crewneck": {
    titleEn: "Harbor Lightweight Coastal Crewneck",
    descriptionEn:
      "Mid-weight unbrushed cotton crewneck pullover built for breezy evening walks.",
  },
  "maadi-natural-kimono": {
    titleEn: "Maadi Wide-Sleeve Natural Linen Kimono",
    descriptionEn:
      "Airy 100% natural linen kimono with clean open front drape and relaxed sleeves.",
  },
  "maadi-linen-dress": {
    titleEn: "Maadi Soft-Pleated Linen Midi Dress",
    descriptionEn:
      "Breathable linen midi dress with gentle side pleats for effortless modest daytime elegance.",
  },
  "maadi-linen-blazer": {
    titleEn: "Maadi Unlined Lightweight Linen Blazer",
    descriptionEn:
      "Soft-draping linen notch-lapel blazer tailored to stay cool through humid Cairo days.",
  },
  "zamalek-oxford-shirt": {
    titleEn: "Zamalek Slim-Fit Cotton Oxford Shirt",
    descriptionEn:
      "Crisp brushed Oxford cotton button-down shirt balancing polished collar structure with everyday comfort.",
  },
  "zamalek-classic-blazer": {
    titleEn: "Zamalek Classic Crepe Tailored Blazer",
    descriptionEn:
      "Clean double-faced crepe blazer tailored for sharp smart-casual and evening looks.",
  },
  "zamalek-mercerized-crew": {
    titleEn: "Zamalek Fine Mercerized Knit Crewneck",
    descriptionEn:
      "Refined lightweight knit crewneck engineered for clean layering under tailored outerwear.",
  },
  "shubra-double-hoodie": {
    titleEn: "Shubra Clique 450 GSM Double-Hood Hoodie",
    descriptionEn:
      "Ultra-heavyweight 450 GSM boxy streetwear hoodie built with an oversized double-layered hood.",
  },
  "shubra-parachute-cargo": {
    titleEn: "Shubra Ripstop Parachute Cargo Pants",
    descriptionEn:
      "Wide parachute cargo pants with adjustable knee pleats and toggle cuffs.",
  },
  "shubra-boxy-tee": {
    titleEn: "Shubra Clique Heavy 260 GSM Boxy Tee",
    descriptionEn:
      "Thick drop-shoulder boxy cotton t-shirt designed to hold structured streetwear volume.",
  },
  "dumyati-fleece-crewneck": {
    titleEn: "Dumyati Brushed Milton Fleece Crewneck",
    descriptionEn:
      "Warm brushed Egyptian Milton fleece crewneck with snug ribbed cuffs and lasting shape.",
  },
  "dumyati-heavy-sweatpants": {
    titleEn: "Dumyati Heavyweight Cotton Sweatpants",
    descriptionEn:
      "Thick cold-weather fleece sweatpants crafted for cozy comfort and durable stitching.",
  },
  "dumyati-solid-hoodie": {
    titleEn: "Dumyati Essential Winter Fleece Hoodie",
    descriptionEn:
      "Minimal solid winter hoodie tailored in dense Egyptian fleece with roomy kangaroo pocket.",
  },
  "giza-everyday-tee": {
    titleEn: "Giza Cotton Essential Slim-Regular Tee",
    descriptionEn:
      "Affordable long-staple Giza cotton everyday tee offering breathable softness and clean fit.",
  },
  "giza-relaxed-tee": {
    titleEn: "Giza Everyday 210 GSM Oversized Tee",
    descriptionEn:
      "Accessible relaxed-cut Egyptian cotton t-shirt designed for daily campus and casual rotation.",
  },
  "giza-light-sweatpants": {
    titleEn: "Giza Lightweight All-Season Sweatpants",
    descriptionEn:
      "Breathable loop-back cotton lounge joggers tailored for warm-to-mild Egyptian weather.",
  },
  "asyut-heritage-abaya": {
    titleEn: "Asyut Heritage Striped Linen-Crepe Abaya",
    descriptionEn:
      "Modest heritage-inspired vertical-weave abaya combining refined drape with artisan cuff trim.",
  },
  "asyut-maxi-dress": {
    titleEn: "Asyut Wide-Sleeve Modest Maxi Dress",
    descriptionEn:
      "Full-length flowing maxi dress offering effortless breathability and classic modest coverage.",
  },
  "asyut-nile-kimono": {
    titleEn: "Nile Design Open Crepe Kimono",
    descriptionEn:
      "Lightweight open crepe outer kimono crafted for versatile everyday modest styling.",
  },
  "redsea-resort-shirt": {
    titleEn: "Red Sea Relaxed Cotton-Linen Resort Shirt",
    descriptionEn:
      "Camp-collar breezy resort shirt in cotton-linen blend built for sunny weekend escapes.",
  },
  "redsea-light-cargo": {
    titleEn: "Red Sea Lightweight Travel Cargo Pants",
    descriptionEn:
      "Quick-drying cotton poplin cargo trousers with secure travel pockets and relaxed fit.",
  },
  "redsea-cool-tee": {
    titleEn: "Red Sea Cool-Touch 190 GSM Summer Tee",
    descriptionEn:
      "Ultra-lightweight combed cotton summer t-shirt keeping you cool outdoors.",
  },
  "mohandessin-utility-jacket": {
    titleEn: "Mohandessin Half-Zip Utility Jacket",
    descriptionEn:
      "Smart structured half-zip field jacket in tightly woven cotton twill with clean pockets.",
  },
  "mohandessin-office-blazer": {
    titleEn: "Mohandessin Wide-Lapel Office Blazer",
    descriptionEn:
      "Tailored formal blazer featuring structured shoulders and breathable half-lined interior.",
  },
  "mohandessin-poplin-shirt": {
    titleEn: "Mohandessin Crisp Cotton Poplin Shirt",
    descriptionEn:
      "Classic crisp high-thread-count cotton poplin dress shirt for sharp daily wear.",
  },
  "portsaid-canvas-jacket": {
    titleEn: "Port Said Lined Canvas Workwear Jacket",
    descriptionEn:
      "Heavy duck-canvas chore jacket with corduroy collar and reinforced bar-tack seams.",
  },
  "portsaid-raw-denim": {
    titleEn: "Port Said Raw Straight Workwear Jeans",
    descriptionEn:
      "Unwashed straight-cut heavyweight workwear denim crafted to break in authentically over time.",
  },
  "portsaid-twill-overshirt": {
    titleEn: "Port Said Heavy Twill Triple-Stitch Overshirt",
    descriptionEn:
      "Dense cotton twill overshirt reinforced with triple-needle workwear seams.",
  },
  "taj-crepe-abaya": {
    titleEn: "Taj Hidden-Button Soft Crepe Abaya",
    descriptionEn:
      "Streamlined soft matte crepe abaya featuring concealed snap placket for clean minimal lines.",
  },
  "taj-pleated-midi": {
    titleEn: "Taj Soft Pleated Modest Midi Dress",
    descriptionEn:
      "Fine accordion-pleated midi dress crafted in fluid breathable crepe.",
  },
  "taj-long-tunic-shirt": {
    titleEn: "Taj Long Linen Tunic Shirt",
    descriptionEn:
      "Relaxed knee-length Egyptian linen tunic shirt designed for effortless modest layering.",
  },
  "fustat-summer-dress": {
    titleEn: "Fustat Puff-Sleeve Flowing Summer Dress",
    descriptionEn:
      "Airy long cotton-blend dress with gentle puff sleeves and feminine ankle-length hem.",
  },
  "fustat-denim-jacket": {
    titleEn: "Fustat Women's Boxy Washed Denim Jacket",
    descriptionEn:
      "Cropped boxy women's denim layer washed for soft shoulder drape.",
  },
  "fustat-smart-blazer": {
    titleEn: "Fustat Relaxed Smart Everyday Blazer",
    descriptionEn:
      "Versatile smart-casual women's blazer tailored to pair seamlessly over dresses or denim.",
  },
  "southside-heavy-hoodie": {
    titleEn: "Southside Oversized 400 GSM Fleece Hoodie",
    descriptionEn:
      "Street-engineered 400 GSM thick fleece hoodie with drop shoulders and heavyweight rib trim.",
  },
  "southside-wide-sweatpants": {
    titleEn: "Southside Open-Hem Wide-Leg Sweatpants",
    descriptionEn:
      "Baggy open-hem heavyweight sweatpants delivering relaxed Cairo street proportions.",
  },
  "southside-vintage-jeans": {
    titleEn: "Southside Vintage-Wash Baggy Street Jeans",
    descriptionEn:
      "Wide-leg vintage faded jeans with relaxed seat and skate-ready stack at the hem.",
  },
  "october-stretch-tee": {
    titleEn: "October Active Stretch Cotton Tee 200 GSM",
    descriptionEn:
      "Flexible cotton-elastane crew tee built to move seamlessly between gym and campus.",
  },
  "october-zip-sweatpants": {
    titleEn: "October Zip-Pocket Athletic Sweatpants",
    descriptionEn:
      "Tapered performance sweatpants equipped with secure zippered side pockets.",
  },
  "october-light-hoodie": {
    titleEn: "October Lightweight Training Pullover Hoodie",
    descriptionEn:
      "Mid-weight breathable French terry active hoodie suited for warmups and brisk commutes.",
  },
  "mansoura-classic-denim-jacket": {
    titleEn: "Mansoura Classic Lined Denim Jacket",
    descriptionEn:
      "Timeless mid-indigo denim trucker jacket sewn with clean double-needle stitching.",
  },
  "mansoura-relaxed-jeans": {
    titleEn: "Mansoura Relaxed Everyday Fit Jeans",
    descriptionEn:
      "Comfortable relaxed-taper Egyptian cotton denim built for everyday wear.",
  },
  "mansoura-denim-shirt": {
    titleEn: "Mansoura Casual Button-Front Denim Shirt",
    descriptionEn:
      "Soft indigo chambray-denim button shirt suitable solo or layered open over basic tees.",
  },
  "heliopolis-value-tee": {
    titleEn: "Heliopolis Value 200 GSM Everyday Tee",
    descriptionEn:
      "Budget-friendly soft Egyptian cotton crewneck tee with durable color retention.",
  },
  "heliopolis-casual-kimono": {
    titleEn: "Heliopolis Lightweight Casual Kimono",
    descriptionEn:
      "Easy everyday crepe-linen outer layer cut cleanly for quick smart-modest outfits.",
  },
  "heliopolis-mode-crewneck": {
    titleEn: "Heliopolis Mode Brushed Cotton Crewneck",
    descriptionEn:
      "Soft everyday fleece crewneck sweatshirt combining accessible pricing with clean Delta finishing.",
  },
};

export async function seedEnglishTranslations(prisma: PrismaClient) {
  console.log("🌐 Applying English translations to Categories, Vendors & Products...");

  const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
  await prisma.$transaction(
    categories
      .filter((c) => CATEGORY_EN[c.slug])
      .map((c) =>
        prisma.category.update({
          where: { id: c.id },
          data: { nameEn: CATEGORY_EN[c.slug] },
        })
      )
  );

  const vendors = await prisma.vendor.findMany({ select: { id: true, slug: true } });
  await prisma.$transaction(
    vendors
      .filter((v) => VENDOR_EN[v.slug])
      .map((v) =>
        prisma.vendor.update({
          where: { id: v.id },
          data: VENDOR_EN[v.slug]!,
        })
      )
  );

  const products = await prisma.product.findMany({ select: { id: true, slug: true } });
  await prisma.$transaction(
    products
      .filter((p) => PRODUCT_EN[p.slug])
      .map((p) =>
        prisma.product.update({
          where: { id: p.id },
          data: PRODUCT_EN[p.slug]!,
        })
      )
  );
}
