import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { hashPassword, verifyPassword } from "../src/lib/auth";
import {
  anonymizeUserAccountInTx,
  evaluateAccountDeletionGuardrails,
} from "../src/lib/account-deletion";
import {
  deleteAccountSchema,
  registerSchema,
  vendorApplySchema,
} from "../src/lib/validations";
import { SITE_CONTACT } from "../src/lib/site-config";

describe("Legal Compliance, Terms Consent & Safe Account Deletion", () => {
  it("requires explicit acceptedTerms: true on customer registration and vendor onboarding schemas", () => {
    const baseReg = {
      name: "نوران محمود",
      email: "nouran@mersal.eg",
      phone: "01012345678",
      password: "Password123",
    };

    assert.equal(registerSchema.safeParse(baseReg).success, false);
    assert.equal(
      registerSchema.safeParse({ ...baseReg, acceptedTerms: false }).success,
      false
    );
    assert.equal(
      registerSchema.safeParse({ ...baseReg, acceptedTerms: true }).success,
      true
    );

    const baseVendor = {
      storeName: "Nile Wear",
      ownerName: "Karim Adel",
      email: "karim@nilewear.eg",
      phone: "01098765432",
      pickupGovernorate: "Cairo" as const,
      targetAudience: "UNISEX" as const,
      socialHandle: "@nilewear",
      bio: "Egyptian cotton basics and heavy knitwear brand.",
      returnPolicy: "14 days return policy per consumer protection law.",
    };

    assert.equal(vendorApplySchema.safeParse(baseVendor).success, false);
    assert.equal(
      vendorApplySchema.safeParse({ ...baseVendor, acceptedTerms: false })
        .success,
      false
    );
    assert.equal(
      vendorApplySchema.safeParse({ ...baseVendor, acceptedTerms: true })
        .success,
      true
    );
  });

  it("validates deleteAccountSchema and enforces guardrails for password, ADMIN, VENDOR, and open orders", () => {
    assert.equal(deleteAccountSchema.safeParse({ currentPassword: "" }).success, false);
    assert.equal(deleteAccountSchema.safeParse({ currentPassword: "MyPassword123" }).success, true);

    const validHash = hashPassword("CorrectPass123");

    // 1. Wrong password -> 403
    const wrongPass = evaluateAccountDeletionGuardrails({
      user: { id: "u1", role: "CUSTOMER", passwordHash: validHash, vendor: null },
      currentPassword: "WrongPassword!",
      openCustomerOrdersCount: 0,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 0,
    });
    assert.deepEqual(wrongPass.ok, false);
    if (!wrongPass.ok) assert.equal(wrongPass.status, 403);

    // 2. OAuth user without password set -> 403
    const oauthNoPass = evaluateAccountDeletionGuardrails({
      user: {
        id: "u2",
        role: "CUSTOMER",
        passwordHash: validHash,
        mustSetPassword: true,
        vendor: null,
      },
      currentPassword: "CorrectPass123",
      openCustomerOrdersCount: 0,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 0,
    });
    assert.equal(oauthNoPass.ok, false);
    if (!oauthNoPass.ok) assert.equal(oauthNoPass.status, 403);

    // 3. ADMIN blocked -> 403
    const adminBlocked = evaluateAccountDeletionGuardrails({
      user: { id: "admin1", role: "ADMIN", passwordHash: validHash, vendor: null },
      currentPassword: "CorrectPass123",
      openCustomerOrdersCount: 0,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 0,
    });
    assert.equal(adminBlocked.ok, false);
    if (!adminBlocked.ok) assert.equal(adminBlocked.status, 403);

    // 4. VENDOR with active store or unsettled payouts -> 409
    const vendorBlocked = evaluateAccountDeletionGuardrails({
      user: {
        id: "vuser1",
        role: "VENDOR",
        passwordHash: validHash,
        vendor: { id: "v1", status: "APPROVED" },
      },
      currentPassword: "CorrectPass123",
      openCustomerOrdersCount: 0,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 1,
    });
    assert.equal(vendorBlocked.ok, false);
    if (!vendorBlocked.ok) assert.equal(vendorBlocked.status, 409);

    // 5. CUSTOMER with active orders -> 409
    const activeOrdersBlocked = evaluateAccountDeletionGuardrails({
      user: { id: "u3", role: "CUSTOMER", passwordHash: validHash, vendor: null },
      currentPassword: "CorrectPass123",
      openCustomerOrdersCount: 2,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 0,
    });
    assert.equal(activeOrdersBlocked.ok, false);
    if (!activeOrdersBlocked.ok) assert.equal(activeOrdersBlocked.status, 409);

    // 6. Clean CUSTOMER with valid password and 0 open orders -> ok: true
    const cleanCustomer = evaluateAccountDeletionGuardrails({
      user: { id: "u4", role: "CUSTOMER", passwordHash: validHash, vendor: null },
      currentPassword: "CorrectPass123",
      openCustomerOrdersCount: 0,
      openVendorOrdersCount: 0,
      unsettledLedgerCount: 0,
    });
    assert.deepEqual(cleanCustomer, { ok: true });
  });

  it("anonymizes user PII, revokes tokens/2FA/password, and clears wishlist/OTPs inside transaction", async () => {
    const oldPassword = "CustomerPass123!";
    let updatedUserData: Record<string, unknown> = {};
    let userUpdated = false;
    const deletedModels: string[] = [];

    const mockTx = {
      user: {
        update: async (args: { where: { id: string }; data: Record<string, unknown> }) => {
          updatedUserData = args.data;
          userUpdated = true;
          return args.where;
        },
      },
      wishlistItem: {
        deleteMany: async () => {
          deletedModels.push("wishlistItem");
          return { count: 2 };
        },
      },
      authToken: {
        deleteMany: async () => {
          deletedModels.push("authToken");
          return { count: 1 };
        },
      },
      emailOtp: {
        deleteMany: async () => {
          deletedModels.push("emailOtp");
          return { count: 1 };
        },
      },
      phoneOtp: {
        deleteMany: async () => {
          deletedModels.push("phoneOtp");
          return { count: 1 };
        },
      },
    } as unknown as Prisma.TransactionClient;

    const result = await anonymizeUserAccountInTx(mockTx, {
      userId: "user_abc123",
      originalEmail: "user@mersal.eg",
      originalPhone: "01012345678",
    });

    assert.equal(result.anonymizedEmail, "deleted-user_abc123@deleted.mersal.invalid");
    assert.equal(userUpdated, true);
    assert.equal(updatedUserData.name, "Deleted Account");
    assert.equal(updatedUserData.email, "deleted-user_abc123@deleted.mersal.invalid");
    assert.equal(updatedUserData.phone, "");
    assert.equal(updatedUserData.isActive, false);
    assert.equal(updatedUserData.twoFactorEnabled, false);
    assert.equal(updatedUserData.twoFactorSecretEnc, null);
    assert.equal(updatedUserData.twoFactorBackupCodesJson, null);
    assert.equal(updatedUserData.googleId, null);
    assert.deepEqual(updatedUserData.tokenVersion, { increment: 1 });
    assert.equal(
      verifyPassword(oldPassword, String(updatedUserData.passwordHash)),
      false
    );
    assert.deepEqual(deletedModels, ["wishlistItem", "authToken", "emailOtp", "phoneOtp"]);
  });

  it("provides dedicated legal & register routes and config-driven support metadata", () => {
    for (const rel of [
      "src/app/privacy/page.tsx",
      "src/app/terms/page.tsx",
      "src/app/returns-policy/page.tsx",
      "src/app/register/page.tsx",
      "src/app/api/account/delete/route.ts",
    ]) {
      assert.equal(
        fs.existsSync(path.join(process.cwd(), rel)),
        true,
        `Missing expected route file: ${rel}`
      );
    }
    assert.ok(SITE_CONTACT.supportEmail.includes("@"));
    assert.ok(SITE_CONTACT.whatsappUrl.startsWith("https://wa.me/"));
  });
});
