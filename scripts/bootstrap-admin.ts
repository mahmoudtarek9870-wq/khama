import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/auth";

const WEAK_PASSWORDS = new Set([
  "admin123",
  "admin1234",
  "password",
  "password123",
  "12345678",
  "mersal123",
  "khama123",
]);

function validateBootstrapInputs() {
  const emailRaw = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() ?? "";
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD?.trim() ?? "";
  const name = process.env.ADMIN_BOOTSTRAP_NAME?.trim() || "MERSAL Super Admin";
  const phone = process.env.ADMIN_BOOTSTRAP_PHONE?.trim() || "01000000999";

  if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    throw new Error(
      "ADMIN_BOOTSTRAP_EMAIL must be set to a valid admin email address."
    );
  }

  if (
    password.length < 12 ||
    !/[a-zA-Z]/.test(password) ||
    !/\d/.test(password) ||
    WEAK_PASSWORDS.has(password.toLowerCase())
  ) {
    throw new Error(
      "ADMIN_BOOTSTRAP_PASSWORD must be at least 12 characters with letters and digits, and not a common password."
    );
  }

  return { email: emailRaw, password, name, phone };
}

async function main() {
  const { email, password, name, phone } = validateBootstrapInputs();
  const passwordHash = hashPassword(password);
  const now = new Date();

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true },
  });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        role: "ADMIN",
        isActive: true,
        passwordHash,
        mustSetPassword: false,
        emailVerifiedAt: now,
        tokenVersion: { increment: 1 },
      },
    });
    console.log(`[bootstrap-admin] Updated existing admin account: ${email}`);
    return;
  }

  const existingPhoneOwner = await prisma.user.findFirst({
    where: { phone },
    select: { id: true },
  });
  const finalPhone = existingPhoneOwner
    ? `010${String(Date.now()).slice(-8)}`
    : phone;

  await prisma.user.create({
    data: {
      name,
      email,
      phone: finalPhone,
      passwordHash,
      role: "ADMIN",
      isActive: true,
      mustSetPassword: false,
      emailVerifiedAt: now,
      phoneVerifiedAt: now,
    },
  });

  console.log(`[bootstrap-admin] Created private admin account: ${email}`);
}

main()
  .catch((err) => {
    console.error(
      "[bootstrap-admin] Failed:",
      err instanceof Error ? err.message : "unknown error"
    );
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
