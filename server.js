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


// Public campaign tracking redirect
app.get("/t/:id", async (req, res) => {
  const campaignId = Number(req.params.id);

  if (!Number.isSafeInteger(campaignId) || campaignId < 1) {
    return res.status(400).send("Invalid tracking link");
  }

  try {
    const result = await db.query(
      `SELECT p.website
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       WHERE c.id = $1`,
      [campaignId]
    );

    if (!result.rowCount) {
      return res.status(404).send("Campaign not found");
    }

    await db.query(
      `INSERT INTO tracking_events (campaign_id, event_type)
       VALUES ($1, 'click')`,
      [campaignId]
    );

    const destination = new URL(result.rows[0].website);

    if (
      destination.hostname === "t.me" &&
      destination.pathname === "/TradeGuardAI_Majid_2026_bot/TradeGuard"
    ) {
      destination.searchParams.set("startapp", `campaign_${campaignId}`);
    }

    return res.redirect(302, destination.toString());
  } catch (error) {
    console.error("Click tracking failed:", error.message);
    return res.status(503).send("Tracking temporarily unavailable");
  }
});

// Secure server-to-server signup conversion endpoint
app.post("/api/conversions/signup", async (req, res) => {
  const secret = process.env.CONVERSION_SECRET;
  const supplied = req.get("x-conversion-secret") || "";

  if (!secret || !supplied) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const a = Buffer.from(secret);
  const b = Buffer.from(supplied);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { campaignId, eventId } = req.body || {};

  if (
    !Number.isSafeInteger(Number(campaignId)) ||
    Number(campaignId) < 1 ||
    String(campaignId) !== String(Number(campaignId)) ||
    typeof eventId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)
  ) {
    return res.status(400).json({ error: "Invalid conversion data" });
  }

  try {
    const result = await db.query(
      `INSERT INTO tracking_events
         (campaign_id, event_type, external_event_id)
       SELECT id, 'signup', $2
       FROM campaigns
       WHERE id = $1
       ON CONFLICT (external_event_id)
       WHERE external_event_id IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [Number(campaignId), eventId]
    );

    if (!result.rowCount) {
      const campaign = await db.query(
        "SELECT id FROM campaigns WHERE id = $1",
        [Number(campaignId)]
      );

      if (!campaign.rowCount) {
        return res.status(404).json({ error: "Campaign not found" });
      }

      return res.json({ success: true, duplicate: true });
    }

    return res.json({ success: true, duplicate: false });
  } catch (error) {
    console.error("Signup conversion failed:", error.message);
    return res.status(503).json({ error: "Conversion temporarily unavailable" });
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


app.get("/api/analytics", async (req, res) => {
  try {
    const [total, campaigns, signups] = await Promise.all([
      db.query(
        `SELECT COUNT(*)::int AS total
         FROM tracking_events
         WHERE event_type = 'click'`
      ),
      db.query(
        `SELECT c.id AS campaign_id,
                COUNT(t.id) FILTER (WHERE t.event_type = 'click')::int AS clicks,
                COUNT(t.id) FILTER (WHERE t.event_type = 'signup')::int AS signups
         FROM campaigns c
         LEFT JOIN tracking_events t ON t.campaign_id = c.id
         GROUP BY c.id
         ORDER BY c.id DESC`
      ),
      db.query(
        `SELECT COUNT(*)::int AS total
         FROM tracking_events
         WHERE event_type = 'signup'`
      )
    ]);

    res.json({
      totalClicks: total.rows[0].total,
      totalSignups: signups.rows[0].total,
      campaigns: campaigns.rows
    });
  } catch (error) {
    console.error("Analytics loading failed:", error.message);
    res.status(503).json({ error: "Could not load analytics" });
  }
});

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


app.get("/api/campaigns", async (req, res) => {
  try {
    const result = await db.query(
      `SELECT c.id, c.product_id, c.name, c.platform,
              c.language, c.status, c.created_at, p.name AS product_name
       FROM campaigns c
       JOIN products p ON p.id = c.product_id
       ORDER BY c.id DESC`
    );
    res.json({ campaigns: result.rows });
  } catch (error) {
    console.error("Campaign loading failed:", error.message);
    res.status(503).json({ error: "Could not load campaigns" });
  }
});

app.post("/api/campaigns", async (req, res) => {
  try {
    const { product_id, name, platform = "Telegram", language = "en" } = req.body;

    if (!Number.isSafeInteger(Number(product_id)) ||
        Number(product_id) < 1 ||
        typeof name !== "string" ||
        !name.trim() ||
        name.length > 150 ||
        typeof platform !== "string" ||
        platform.length > 80 ||
        !["en", "es"].includes(language)) {
      return res.status(400).json({ error: "Invalid campaign data" });
    }

    const result = await db.query(
      `INSERT INTO campaigns (product_id, name, platform, language)
       VALUES ($1, $2, $3, $4)
       RETURNING id, product_id, name, platform, language, status, created_at`,
      [Number(product_id), name.trim(), platform.trim(), language]
    );

    res.status(201).json({ campaign: result.rows[0] });
  } catch (error) {
    console.error("Campaign creation failed:", error.message);
    res.status(503).json({ error: "Could not create campaign" });
  }
});


app.get("/api/campaigns/:id/content", async (req, res) => {
  const campaignId = Number(req.params.id);

  if (!Number.isSafeInteger(campaignId) || campaignId < 1) {
    return res.status(400).json({ error: "Invalid campaign ID" });
  }

  try {
    const result = await db.query(
      `SELECT id, campaign_id, title, content, language,
              content_type, created_at
       FROM content_variants
       WHERE campaign_id = $1
       ORDER BY id DESC`,
      [campaignId]
    );
    res.json({ variants: result.rows });
  } catch (error) {
    console.error("Content loading failed:", error.message);
    res.status(503).json({ error: "Could not load saved content" });
  }
});

app.post("/api/campaigns/:id/content", async (req, res) => {
  const campaignId = Number(req.params.id);
  const { title, content, language = "en", content_type = "social" } = req.body;

  if (
    !Number.isSafeInteger(campaignId) || campaignId < 1 ||
    typeof title !== "string" || !title.trim() || title.length > 150 ||
    typeof content !== "string" || !content.trim() || content.length > 10000 ||
    !["en", "es"].includes(language) ||
    !["social", "short", "community"].includes(content_type)
  ) {
    return res.status(400).json({ error: "Invalid content data" });
  }

  try {
    const result = await db.query(
      `INSERT INTO content_variants
       (campaign_id, title, content, language, content_type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, campaign_id, title, content, language,
                 content_type, created_at`,
      [campaignId, title.trim(), content.trim(), language, content_type]
    );
    res.status(201).json({ variant: result.rows[0] });
  } catch (error) {
    console.error("Content saving failed:", error.message);
    res.status(503).json({ error: "Could not save content" });
  }
});


app.put("/api/campaigns/:id/content/:contentId", async (req, res) => {
  const campaignId = Number(req.params.id);
  const contentId = Number(req.params.contentId);
  const { title, content } = req.body;

  if (
    !Number.isSafeInteger(campaignId) || campaignId < 1 ||
    !Number.isSafeInteger(contentId) || contentId < 1 ||
    typeof title !== "string" || !title.trim() || title.length > 150 ||
    typeof content !== "string" || !content.trim() || content.length > 10000
  ) {
    return res.status(400).json({ error: "Invalid content data" });
  }

  try {
    const result = await db.query(
      `UPDATE content_variants
       SET title = $1, content = $2
       WHERE id = $3 AND campaign_id = $4
       RETURNING id, campaign_id, title, content, language,
                 content_type, created_at`,
      [title.trim(), content.trim(), contentId, campaignId]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Content version not found" });
    }

    res.json({ variant: result.rows[0] });
  } catch (error) {
    console.error("Content update failed:", error.message);
    res.status(503).json({ error: "Could not update content" });
  }
});

app.delete("/api/campaigns/:id/content/:contentId", async (req, res) => {
  const campaignId = Number(req.params.id);
  const contentId = Number(req.params.contentId);

  if (
    !Number.isSafeInteger(campaignId) || campaignId < 1 ||
    !Number.isSafeInteger(contentId) || contentId < 1
  ) {
    return res.status(400).json({ error: "Invalid content ID" });
  }

  try {
    const result = await db.query(
      `DELETE FROM content_variants
       WHERE id = $1 AND campaign_id = $2
       RETURNING id`,
      [contentId, campaignId]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Content version not found" });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Content deletion failed:", error.message);
    res.status(503).json({ error: "Could not delete content" });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AdPilot AI running on port ${PORT}`);
});
