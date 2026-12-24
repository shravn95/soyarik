import "./env";
import { eq } from "drizzle-orm";
import { parsePhoneNumbers } from "@soyarik/domain";
import { createDbClient } from "./client";
import { users } from "./schema";

async function main() {
  const args = process.argv.slice(2);
  const phoneArg = args.find((a) => a.startsWith("--phone="))?.slice("--phone=".length);
  const clerkIdArg = args.find((a) => a.startsWith("--clerk-id="))?.slice("--clerk-id=".length);

  if (!phoneArg && !clerkIdArg) {
    console.error("Usage: pnpm db:set-admin -- --phone=9822012345  (or --clerk-id=user_xxx)");
    process.exit(1);
  }

  const { db, queryClient } = createDbClient();
  try {
    let whereClause;
    if (clerkIdArg) {
      whereClause = eq(users.clerkUserId, clerkIdArg.trim());
    } else {
      const normalized = parsePhoneNumbers(phoneArg)[0]?.phone;
      if (!normalized) {
        console.error(`Invalid phone number: ${phoneArg}`);
        process.exit(1);
      }
      whereClause = eq(users.phone, normalized);
    }

    const updated = await db
      .update(users)
      .set({ role: "admin", accountStatus: "approved", updatedAt: new Date() })
      .where(whereClause)
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
      });

    if (!updated[0]) {
      console.error("No matching user found. Sign in via Clerk first so the user row exists.");
      process.exit(1);
    }

    console.log("Promoted user to admin:", updated[0]);
  } finally {
    await queryClient.end();
  }
}

main().catch((err) => {
  console.error("Failed to promote admin:", err);
  process.exit(1);
});
