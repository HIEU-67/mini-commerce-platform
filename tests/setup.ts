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
const devDatabaseUrl = process.env.DATABASE_URL;

tryLoadEnvFile(".env.test");

const testDatabaseUrl = process.env.DATABASE_URL_TEST;

if (testDatabaseUrl) {
  if (devDatabaseUrl && testDatabaseUrl === devDatabaseUrl) {
    throw new Error(
      "DATABASE_URL_TEST must point to a separate database from DATABASE_URL.",
    );
  }
  process.env.DATABASE_URL = testDatabaseUrl;
}
