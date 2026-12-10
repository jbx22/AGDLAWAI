import { db } from "@/db";
import { userProfiles, users } from "@/db/schema";
import { DEFAULT_TABULAR_MODEL } from "./llm/models";
import { passwordFields } from "./accountPasswords";

export async function createAccount(input: {
  email: string;
  password: string;
  displayName: string | null;
  organisation?: string | null;
  role?: string;
}) {
  const fields = await passwordFields(input.password);
  return db.transaction(async tx => {
    const [user] = await tx.insert(users).values({
      ...fields, email: input.email, display_name: input.displayName,
    }).onConflictDoNothing({ target: users.email }).returning({ id: users.id });
    if (!user) return null;
    await tx.insert(userProfiles).values({
      user_id: user.id, display_name: input.displayName, organisation: input.organisation,
      role: input.role ?? "user", tabular_model: DEFAULT_TABULAR_MODEL,
    });
    return user;
  });
}
