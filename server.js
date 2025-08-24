import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createPublicClient, http } from "viem";
import { polygonAmoy } from "viem/chains";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const abi = require("./Marketplace.abi.json");

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// Configure these:
const MARKETPLACE_ADDRESS = "0xa6165bbb69f7e8f3d960220B5F28e990ea5F630D"; // marketplace contract address
const PORT = process.env.PORT || 4000;

// Public client to read contract state
const publicClient = createPublicClient({
  chain: polygonAmoy,
  transport: http("https://rpc-amoy.polygon.technology")
});

// In-memory credential store: replace with DB in production
// Map: listingId -> { anydeskId, anydeskPassword, note }
const credentialsStore = new Map();

// Add some test credentials for demo purposes
credentialsStore.set(0, { 
  anydeskId: "123456789", 
  anydeskPassword: "testpass123", 
  note: "Test GPU - RTX 4090" 
});
credentialsStore.set(1, { 
  anydeskId: "987654321", 
  anydeskPassword: "demo456", 
  note: "Test CPU - Intel i9" 
});

// Provider sets or updates credentials (basic auth by address is omitted here; add signature-based auth for production)
app.post("/api/credentials/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { anydeskId, anydeskPassword, note } = req.body || {};
    if (!id || !anydeskId || !anydeskPassword) return res.status(400).json({ error: "missing fields" });

    // Optional: verify caller is provider (requires signature-based auth)
    credentialsStore.set(id, { anydeskId, anydeskPassword, note: note || "" });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// Renter fetches credentials; backend verifies renter is activeRenter & status is Streaming
app.get("/api/credentials/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const renter = String(req.query.renter || "");
    if (!id || !renter) return res.status(400).json({ error: "missing id or renter" });

    const data = await publicClient.readContract({
      address: MARKETPLACE_ADDRESS,
      abi,
      functionName: "getListing",
      args: [BigInt(id)]
    });

    const activeRenter = data[5];
    const status = Number(data[1]); // 0=Idle, 1=Streaming

    if (status !== 1 || activeRenter.toLowerCase() !== renter.toLowerCase()) {
      return res.status(403).json({ error: "not authorized" });
    }

    const creds = credentialsStore.get(id);
    if (!creds) return res.status(404).json({ error: "no credentials" });
    res.json(creds);
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// Optional: provider notification endpoint to receive stop callback from frontend
app.post("/api/notify/stop", (req, res) => {
  // e.g., send Discord/Telegram/email
  res.json({ ok: true });
});

// Test endpoint to add credentials (for development only)
app.post("/api/test/add-credentials", (req, res) => {
  try {
    const { id, anydeskId, anydeskPassword, note } = req.body;
    if (!id || !anydeskId || !anydeskPassword) {
      return res.status(400).json({ error: "missing fields" });
    }
    credentialsStore.set(Number(id), { anydeskId, anydeskPassword, note: note || "" });
    res.json({ ok: true, message: `Credentials added for listing ${id}` });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// Test endpoint to list all credentials (for development only)
app.get("/api/test/credentials", (req, res) => {
  const creds = Object.fromEntries(credentialsStore);
  res.json(creds);
});

// Payment tracking endpoint
app.post("/api/payments/track", (req, res) => {
  try {
    const { type, listingId, renter, provider, flowRate, superToken, streamTxHash, sessionTxHash } = req.body;
    
    // In a real app, you'd store this in a database
    console.log("Payment tracked:", {
      type,
      listingId,
      renter,
      provider,
      flowRate,
      superToken,
      streamTxHash,
      sessionTxHash,
      timestamp: new Date().toISOString()
    });
    
    res.json({ ok: true, message: "Payment tracked successfully" });
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

// Get payment history for a user
app.get("/api/payments/history/:address", (req, res) => {
  try {
    const address = req.params.address;
    
    // In a real app, you'd fetch from database
    // For demo, return mock data
    const mockPayments = [
      {
        id: 1,
        type: "stream_start",
        listingId: 0,
        listingTitle: "RTX 4090 Gaming Rig",
        renter: address,
        provider: "0xDemoProvider123",
        flowRate: "277777777777777",
        superToken: "fDAIx",
        streamTxHash: "0xDemoStreamHash123",
        sessionTxHash: "0xDemoSessionHash123",
        timestamp: new Date().toISOString(),
        status: "active"
      }
    ];
    
    res.json(mockPayments);
  } catch (e) {
    res.status(500).json({ error: String(e?.message || e) });
  }
});

app.listen(PORT, () => console.log(`Backend running on :${PORT}`));
