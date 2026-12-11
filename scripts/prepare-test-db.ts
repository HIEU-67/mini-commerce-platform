import { execSync } from "node:child_process";

function tryLoadEnvFile(filePath: string) {
  try {
    if (typeof process.loadEnvFile === "function") {
      process.loadEnvFile(filePath);
    }
  } catch {
    // Ignore missing optional env files
  }
}

tryLoadEnvFile(".env");
const devUrl = process.env.DATABASE_URL;
tryLoadEnvFile(".env.test");

const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  console.error("Error: DATABASE_URL_TEST is not configured.");
  process.exit(1);
}

if (devUrl && testUrl === devUrl) {
  console.error(
    "Error: DATABASE_URL_TEST must be different from DATABASE_URL.",
  );
  process.exit(1);
}

console.log("Applying Prisma migrations to DATABASE_URL_TEST...");
execSync("npx prisma migrate deploy", {
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: testUrl,
  },
});
