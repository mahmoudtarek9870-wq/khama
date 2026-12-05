import { prisma } from "../src/lib/prisma";
import { computeAndPersistAllStoreRankings } from "../src/lib/ranking/OfflineRankingService";

async function main() {
  const start = Date.now();
  console.log("Running Layer 1 Offline Store Ranking job...");
  const results = await computeAndPersistAllStoreRankings(prisma);
  const elapsedMs = Date.now() - start;

  const sorted = [...results].sort(
    (a, b) => b.effectiveBaseScore - a.effectiveBaseScore
  );

  console.log(
    `Updated ${results.length} approved stores in ${elapsedMs}ms:`
  );
  for (const row of sorted) {
    console.log(
      ` - ${row.vendorId}: effective=${row.effectiveBaseScore.toFixed(
        2
      )} (base=${row.baseScore.toFixed(2)}, penalty=${row.penaltyFactor.toFixed(
        2
      )}, tier=${row.priceTier}, median=${row.medianPrice}, style=${
        row.primaryStyleTag
      }, bayesian=${row.bayesianRating.toFixed(3)}, v=${
        row.verifiedReviewCount
      }, orders30d=${row.completedOrders30d}, stock=${row.inStockCount})`
    );
  }
}

main()
  .catch((err) => {
    console.error("Offline Store Ranking job failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
