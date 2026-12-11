process.env.NODE_ENV = "test";
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:5173";
process.env.JWT_SECRET =
  process.env.JWT_SECRET ||
  "lubrillantas-sucre-jwt-secret-key-test-2026-univalle";
process.env.JWT_EXPIRES_IN = "8h";
process.env.DATABASE_HOST = process.env.DATABASE_HOST || "localhost";
process.env.DATABASE_PORT = process.env.DATABASE_PORT || "5432";
process.env.DATABASE_NAME = process.env.DATABASE_NAME || "lubrillantas";
process.env.DATABASE_USER = process.env.DATABASE_USER || "postgres";
process.env.DATABASE_PASSWORD = process.env.DATABASE_PASSWORD || "postgres";
