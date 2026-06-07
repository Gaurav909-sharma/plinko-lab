import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import crypto from "crypto";
import { prisma } from "./src/lib/db";
import { makeCommit, makeCombinedSeed } from "./src/lib/hash";
import { runPlinkoEngine } from "./src/lib/engine";
import { getPayoutMultiplier } from "./src/lib/paytable";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Request logger middleware
  app.use((req, res, next) => {
    console.log(`[HTTP] ${req.method} ${req.path}`);
    next();
  });

  // API Route: POST /api/rounds/commit
  app.post("/api/rounds/commit", async (req, res) => {
    try {
      const serverSeed = crypto.randomBytes(32).toString("hex");
      // nonce can be a random 6-digit number to maintain uniqueness and safety
      const nonce = Math.floor(100000 + Math.random() * 900000).toString();
      const commitHex = makeCommit(serverSeed, nonce);

      const round = await prisma.round.create({
        data: {
          status: "CREATED",
          serverSeed,
          nonce,
          commitHex,
          clientSeed: "",
          combinedSeed: "",
          pegMapHash: "",
          rows: 12,
          dropColumn: 6,
          binIndex: 0,
          payoutMultiplier: 1.0,
          betCents: 100,
          pathJson: "[]",
        },
      });

      res.json({
        roundId: round.id,
        commitHex,
        nonce,
      });
    } catch (error: any) {
      console.error("Error creating round commit:", error);
      res.status(500).json({ error: "Failed to generate commitment" });
    }
  });

  // API Route: POST /api/rounds/:id/start
  app.post("/api/rounds/:id/start", async (req, res) => {
    try {
      const { id } = req.params;
      const { clientSeed, betCents, dropColumn } = req.body;

      // Server side validations
      if (!clientSeed || typeof clientSeed !== "string" || clientSeed.trim() === "") {
        return res.status(400).json({ error: "Client seed must be a non-empty string" });
      }

      const bet = parseInt(betCents, 10);
      if (isNaN(bet) || bet <= 0) {
        return res.status(400).json({ error: "Bet amount must be greater than zero" });
      }

      const col = parseInt(dropColumn, 10);
      if (isNaN(col) || col < 0 || col > 12) {
        return res.status(400).json({ error: "Drop column must be between 0 and 12" });
      }

      const round = await prisma.round.findUnique({ where: { id } });
      if (!round) {
        return res.status(404).json({ error: "Round not found" });
      }

      if (round.status !== "CREATED") {
        return res.status(400).json({ error: "Round is already started or revealed" });
      }

      const serverSeed = round.serverSeed || "";
      const combinedSeed = makeCombinedSeed(serverSeed, clientSeed, round.nonce);

      // Run physical Plinko board simulation engine
      const configRows = 12;
      const engineResult = runPlinkoEngine(combinedSeed, col, configRows);
      const multiplier = getPayoutMultiplier(engineResult.binIndex);

      // Update database round state
      const updatedRound = await prisma.round.update({
        where: { id },
        data: {
          status: "STARTED",
          clientSeed,
          combinedSeed,
          pegMapHash: engineResult.pegMapHash,
          rows: configRows,
          dropColumn: col,
          binIndex: engineResult.binIndex,
          payoutMultiplier: multiplier,
          betCents: bet,
          pathJson: JSON.stringify(engineResult.path),
        },
      });

      // DO NOT return serverSeed to maintain cryptographic fairness!
      res.json({
        roundId: updatedRound.id,
        pegMapHash: updatedRound.pegMapHash,
        rows: updatedRound.rows,
        binIndex: updatedRound.binIndex,
        payoutMultiplier: updatedRound.payoutMultiplier,
        path: engineResult.path,
        commitHex: updatedRound.commitHex,
      });
    } catch (error: any) {
      console.error("Error starting round:", error);
      res.status(500).json({ error: "Failed to simulate droplet" });
    }
  });

  // API Route: POST /api/rounds/:id/reveal
  app.post("/api/rounds/:id/reveal", async (req, res) => {
    try {
      const { id } = req.params;

      const round = await prisma.round.findUnique({ where: { id } });
      if (!round) {
        return res.status(404).json({ error: "Round not found" });
      }

      if (round.status !== "STARTED") {
        return res.status(400).json({ error: "Round must be in STARTED state to be revealed" });
      }

      const updatedRound = await prisma.round.update({
        where: { id },
        data: {
          status: "REVEALED",
          revealedAt: new Date(),
        },
      });

      res.json({
        serverSeed: updatedRound.serverSeed,
      });
    } catch (error: any) {
      console.error("Error revealing round:", error);
      res.status(500).json({ error: "Failed to reveal server seed" });
    }
  });

  // API Route: GET /api/rounds/:id
  app.get("/api/rounds/:id", async (req, res) => {
    try {
      const { id } = req.params;

      const round = await prisma.round.findUnique({ where: { id } });
      if (!round) {
        return res.status(404).json({ error: "Round not found" });
      }

      // Hide serverSeed if not REVEALED
      const sanitizedRound = {
        ...round,
        serverSeed: round.status === "REVEALED" ? round.serverSeed : null,
      };

      res.json(sanitizedRound);
    } catch (error: any) {
      console.error("Error looking up round:", error);
      res.status(500).json({ error: "Failed to fetch round details" });
    }
  });

  // API Route: GET /api/verify?serverSeed&clientSeed&nonce&dropColumn&roundId
  app.get("/api/verify", async (req, res) => {
    try {
      const { serverSeed, clientSeed, nonce, dropColumn, roundId } = req.query;

      if (!serverSeed || typeof serverSeed !== "string" ||
          !clientSeed || typeof clientSeed !== "string" ||
          !nonce || typeof nonce !== "string" ||
          !dropColumn) {
        return res.status(400).json({ error: "Missing required parameters for verification" });
      }

      const col = parseInt(dropColumn as string, 10);
      if (isNaN(col) || col < 0 || col > 12) {
        return res.status(400).json({ error: "Invalid drop column" });
      }

      const commitHex = makeCommit(serverSeed, nonce);
      const combinedSeed = makeCombinedSeed(serverSeed, clientSeed, nonce);
      const engineResult = runPlinkoEngine(combinedSeed, col, 12);

      let match = true;

      if (roundId && typeof roundId === "string") {
        const dbRound = await prisma.round.findUnique({ where: { id: roundId } });
        if (dbRound) {
          const dbMatch =
            dbRound.commitHex === commitHex &&
            dbRound.clientSeed === clientSeed &&
            dbRound.nonce === nonce &&
            dbRound.dropColumn === col &&
            dbRound.binIndex === engineResult.binIndex &&
            dbRound.pegMapHash === engineResult.pegMapHash;
          
          match = dbMatch;
        } else {
          match = false;
        }
      }

      res.json({
        commitHex,
        combinedSeed,
        pegMapHash: engineResult.pegMapHash,
        binIndex: engineResult.binIndex,
        match,
      });
    } catch (error: any) {
      console.error("Error in verification:", error);
      res.status(500).json({ error: "Verification calculation failed" });
    }
  });

  // API Route: GET /api/rounds?limit=20
  app.get("/api/rounds", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string, 10) || 20;
      const rounds = await prisma.round.findMany({
        take: Math.min(limit, 50),
        orderBy: { createdAt: "desc" },
      });

      const sanitizedRounds = rounds.map((r) => ({
        ...r,
        serverSeed: r.status === "REVEALED" ? r.serverSeed : null,
      }));

      res.json(sanitizedRounds);
    } catch (error: any) {
      console.error("Error listing rounds:", error);
      res.status(500).json({ error: "Failed to retrieve history" });
    }
  });

  // Vite middleware setup for application routing in development vs production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Plinko Lab] Server running on ${PORT}`);
  });
}

startServer();
