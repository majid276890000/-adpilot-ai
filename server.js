require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const basicAuth = require("express-basic-auth");
const path = require("path");
const db = require("./src/db");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "100kb" }));

app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100
}));

app.get("/api/health", async (req, res) => {
  try {
    const database = await db.checkDatabase();
    res.json({
      project: "AdPilot AI",
      status: "Backend is running",
      database: database ? "connected" : "not_configured"
    });
  } catch (error) {
    console.error("Database health check failed:", error.code || error.name, error.message);
    res.status(503).json({
      project: "AdPilot AI",
      status: "Backend is running",
      database: "connection_failed"
    });
  }
});

const adminUser = process.env.ADMIN_USER;
const adminPassword = process.env.ADMIN_PASSWORD;

const adminAuth = adminUser && adminPassword
  ? basicAuth({
      users: { [adminUser]: adminPassword },
      challenge: true
    })
  : (req, res) => {
      res.status(503).json({ error: "Admin authentication is not configured" });
    };

app.use(adminAuth);
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT id, name, website, description, created_at FROM products ORDER BY id DESC"
    );
    res.json({ products: result.rows });
  } catch {
    res.status(503).json({ error: "Database unavailable" });
  }
});

app.post("/api/products", async (req, res) => {
  try {
    const { name, website, description = "" } = req.body;

    if (
      typeof name !== "string" ||
      typeof website !== "string" ||
      !name.trim() ||
      !website.trim() ||
      name.length > 150 ||
      website.length > 2048 ||
      typeof description !== "string" ||
      description.length > 5000
    ) {
      return res.status(400).json({ error: "Invalid product data" });
    }

    let url;
    try {
      url = new URL(website);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error();
    } catch {
      return res.status(400).json({ error: "Invalid website URL" });
    }

    const result = await db.query(
      `INSERT INTO products (name, website, description)
       VALUES ($1, $2, $3)
       RETURNING id, name, website, description, created_at`,
      [name.trim(), url.toString(), description.trim()]
    );

    res.status(201).json({ product: result.rows[0] });
  } catch {
    res.status(503).json({ error: "Could not save product" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AdPilot AI running on port ${PORT}`);
});
