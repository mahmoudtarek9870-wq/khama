-- CreateTable
CREATE TABLE "VendorLedgerEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendorId" TEXT NOT NULL,
    "vendorOrderId" TEXT NOT NULL,
    "entryType" TEXT NOT NULL DEFAULT 'ORDER_DELIVERY',
    "grossAmount" REAL NOT NULL,
    "commissionRate" REAL NOT NULL,
    "commissionAmount" REAL NOT NULL,
    "deductions" REAL NOT NULL DEFAULT 0,
    "netPayable" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'UNSETTLED',
    "payoutId" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VendorLedgerEntry_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "VendorLedgerEntry_vendorOrderId_fkey" FOREIGN KEY ("vendorOrderId") REFERENCES "VendorOrder" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendorLedgerEntry_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "VendorPayout" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VendorPayout" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "vendorId" TEXT NOT NULL,
    "totalAmount" REAL NOT NULL,
    "payoutMethod" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "receiptUrl" TEXT,
    "notes" TEXT,
    "paidAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VendorPayout_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderNumber" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "shippingAddress" TEXT NOT NULL,
    "governorate" TEXT NOT NULL,
    "subtotalAmount" REAL NOT NULL,
    "shippingTotal" REAL NOT NULL,
    "discountAmount" REAL NOT NULL DEFAULT 0,
    "totalAmount" REAL NOT NULL,
    "promoCodeUsed" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "paymentMethod" TEXT NOT NULL DEFAULT 'COD',
    "paymentScope" TEXT NOT NULL DEFAULT 'NONE',
    "paidAmount" REAL NOT NULL DEFAULT 0,
    "remainingCodAmount" REAL NOT NULL DEFAULT 0,
    "paymentReceiptUrl" TEXT,
    "senderReference" TEXT,
    "paymentVerificationStatus" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    "paymentRejectionReason" TEXT,
    "paymentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "confirmedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Order" ("createdAt", "customerId", "customerName", "customerPhone", "discountAmount", "governorate", "id", "orderNumber", "paymentMethod", "paymentStatus", "promoCodeUsed", "shippingAddress", "shippingTotal", "subtotalAmount", "totalAmount") SELECT "createdAt", "customerId", "customerName", "customerPhone", "discountAmount", "governorate", "id", "orderNumber", "paymentMethod", "paymentStatus", "promoCodeUsed", "shippingAddress", "shippingTotal", "subtotalAmount", "totalAmount" FROM "Order";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
CREATE UNIQUE INDEX "Order_orderNumber_key" ON "Order"("orderNumber");
CREATE INDEX "Order_customerId_idx" ON "Order"("customerId");
CREATE INDEX "Order_status_idx" ON "Order"("status");
CREATE INDEX "Order_paymentVerificationStatus_idx" ON "Order"("paymentVerificationStatus");
CREATE INDEX "Order_createdAt_idx" ON "Order"("createdAt");
CREATE TABLE "new_Vendor" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "storeName" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "logoUrl" TEXT NOT NULL,
    "coverUrl" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "returnPolicy" TEXT NOT NULL,
    "socialHandle" TEXT,
    "commissionRate" REAL NOT NULL DEFAULT 12.0,
    "telegramChatId" TEXT,
    "telegramNotificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "telegramLinkToken" TEXT,
    "freeShippingThreshold" REAL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Vendor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Vendor" ("bio", "commissionRate", "coverUrl", "createdAt", "freeShippingThreshold", "id", "isVerified", "logoUrl", "returnPolicy", "slug", "socialHandle", "status", "storeName", "userId") SELECT "bio", "commissionRate", "coverUrl", "createdAt", "freeShippingThreshold", "id", "isVerified", "logoUrl", "returnPolicy", "slug", "socialHandle", "status", "storeName", "userId" FROM "Vendor";
DROP TABLE "Vendor";
ALTER TABLE "new_Vendor" RENAME TO "Vendor";
CREATE UNIQUE INDEX "Vendor_userId_key" ON "Vendor"("userId");
CREATE UNIQUE INDEX "Vendor_slug_key" ON "Vendor"("slug");
CREATE UNIQUE INDEX "Vendor_telegramLinkToken_key" ON "Vendor"("telegramLinkToken");
CREATE INDEX "Vendor_userId_idx" ON "Vendor"("userId");
CREATE INDEX "Vendor_status_idx" ON "Vendor"("status");
CREATE TABLE "new_VendorOrder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "subtotal" REAL NOT NULL,
    "shippingFee" REAL NOT NULL,
    "discountAllocated" REAL NOT NULL DEFAULT 0,
    "commissionAmount" REAL NOT NULL,
    "netPayout" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "courierName" TEXT,
    "trackingNumber" TEXT,
    "actualShippingCost" REAL,
    "codCollectedAmount" REAL,
    "stockRestored" BOOLEAN NOT NULL DEFAULT false,
    "readyAt" DATETIME,
    "shippedAt" DATETIME,
    "deliveredAt" DATETIME,
    "telegramNotifiedAt" DATETIME,
    "telegramLastError" TEXT,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VendorOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VendorOrder_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_VendorOrder" ("commissionAmount", "discountAllocated", "id", "netPayout", "orderId", "shippingFee", "status", "subtotal", "trackingNumber", "updatedAt", "vendorId") SELECT "commissionAmount", "discountAllocated", "id", "netPayout", "orderId", "shippingFee", "status", "subtotal", "trackingNumber", "updatedAt", "vendorId" FROM "VendorOrder";
DROP TABLE "VendorOrder";
ALTER TABLE "new_VendorOrder" RENAME TO "VendorOrder";
CREATE INDEX "VendorOrder_orderId_idx" ON "VendorOrder"("orderId");
CREATE INDEX "VendorOrder_vendorId_idx" ON "VendorOrder"("vendorId");
CREATE INDEX "VendorOrder_status_idx" ON "VendorOrder"("status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "VendorLedgerEntry_vendorId_status_idx" ON "VendorLedgerEntry"("vendorId", "status");

-- CreateIndex
CREATE INDEX "VendorLedgerEntry_payoutId_idx" ON "VendorLedgerEntry"("payoutId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorLedgerEntry_vendorOrderId_entryType_key" ON "VendorLedgerEntry"("vendorOrderId", "entryType");

-- CreateIndex
CREATE INDEX "VendorPayout_vendorId_paidAt_idx" ON "VendorPayout"("vendorId", "paidAt");
