import express from "express";
import { WebSocketServer } from "ws";
import bodyParser from "body-parser";
import crypto from "crypto";
import dotenv from "dotenv";
import { pool, registerUser, loginUser } from "./db.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// для JSON API
app.use(bodyParser.json());

// Регистрация
app.post("/api/register", async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await registerUser(username, password);
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Логин
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;
  const user = await loginUser(username, password);
  if (!user)
    return res.status(401).json({ ok: false, error: "Неверный логин/пароль" });

  const token = crypto.randomBytes(16).toString("hex");
  await pool.query("INSERT INTO sessions (user_id, token) VALUES ($1,$2)", [
    user.id,
    token
  ]);

  res.json({ ok: true, token, username: user.username });
});

// Статика
app.use(express.static("public"));

// HTTP + WebSocket сервер
const server = app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);

// ---------------- WebSocket signaling ----------------
const wss = new WebSocketServer({ server });
const clients = new Map(); // ws -> username

function broadcastUsers() {
  const users = Array.from(clients.values());
  for (const [sock] of clients) {
    if (sock.readyState === 1) {
      sock.send(JSON.stringify({ type: "users", users }));
    }
  }
}

wss.on("connection", (ws) => {
  ws.on("message", (msg) => {
    try {
      const data = JSON.parse(msg.toString());
      if (data.type === "join") {
        clients.set(ws, data.username);
        broadcastUsers();
      } else if (
        ["offer", "answer", "ice", "hangup", "reject"].includes(data.type)
      ) {
        for (const [sock, user] of clients) {
          if (user === data.to && sock.readyState === 1) {
            sock.send(JSON.stringify(data));
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  });

  ws.on("close", () => {
    clients.delete(ws);
    broadcastUsers();
  });
});
