import pkg from "pg";
import bcrypt from "bcrypt";

const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// --- Регистрация
export async function registerUser(username, password) {
  const hash = await bcrypt.hash(password, 10);
  const result = await pool.query(
    "INSERT INTO users (username, password_hash) VALUES ($1,$2) RETURNING id, username",
    [username, hash]
  );
  return result.rows[0];
}

// --- Логин
export async function loginUser(username, password) {
  const result = await pool.query(
    "SELECT * FROM users WHERE username=$1",
    [username]
  );
  if (!result.rows.length) return null;
  const user = result.rows[0];
  const ok = await bcrypt.compare(password, user.password_hash);
  return ok ? user : null;
}

export { pool };
