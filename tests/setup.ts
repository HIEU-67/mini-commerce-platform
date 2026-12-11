const originalDatabaseUrl = process.env.DATABASE_URL;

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
tryLoadEnvFile(".env.test");

if (process.env.DATABASE_URL_TEST) {
  if (
    originalDatabaseUrl &&
    process.env.DATABASE_URL_TEST === originalDatabaseUrl
  ) {
    throw new Error(
      "DATABASE_URL_TEST must point to a separate database from DATABASE_URL.",
    );
  }
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
}
