import express from 'express';
import { config } from './config.js';
import { GrantEvaluator } from './agents/grant-evaluator.js';
import { CodeAuditor } from './agents/code-auditor.js';
import { createUmiInstance, getWalletAddress, verifyAgentRegistration } from './solana.js';
import { paymentMiddleware } from '@x402/express';
import { x402ResourceServer, HTTPFacilitatorClient } from '@x402/core/server';
import { ExactSvmScheme } from '@x402/svm/exact/server';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());

// Agent instances
const grantEvaluator = new GrantEvaluator();
const codeAuditor = new CodeAuditor();

// Load registered agent data if available
let registeredAgents: any[] = [];
const registryPath = path.join(__dirname, '..', 'registry.json');
try {
  if (fs.existsSync(registryPath)) {
    registeredAgents = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
  }
} catch {}

// --- x402 Payment Configuration ---
const PAYMENT_PRICE = '$0.01'; // $0.01 USDC per request
const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' as const;
const FACILITATOR_URL = 'https://x402.org/facilitator';

// Get wallet address for receiving payments
let walletAddress = 'WALLET_NOT_CONFIGURED';
try {
  if (config.solana.privateKey) {
    walletAddress = getWalletAddress(createUmiInstance());
  }
} catch {}

// Setup x402 payment middleware with real facilitator + Solana scheme
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const resourceServer = new x402ResourceServer(facilitatorClient)
  .register(SOLANA_DEVNET, new ExactSvmScheme());

// x402 protected routes configuration
const x402Routes = {
  'POST /api/agents/grant-evaluator/evaluate': {
    accepts: {
      scheme: 'exact' as const,
      price: PAYMENT_PRICE,
      network: SOLANA_DEVNET,
      payTo: walletAddress,
    },
    description: 'AI Grant Evaluator — analyzes GitHub repos for funding worthiness',
    mimeType: 'application/json',
  },
  'POST /api/agents/code-auditor/audit': {
    accepts: {
      scheme: 'exact' as const,
      price: PAYMENT_PRICE,
      network: SOLANA_DEVNET,
      payTo: walletAddress,
    },
    description: 'AI Code Auditor — security and quality audit for repositories',
    mimeType: 'application/json',
  },
};

// Apply x402 payment middleware (handles 402 responses, payment verification, settlement)
app.use(paymentMiddleware(
  x402Routes,
  resourceServer,
  { appName: 'AgentForge', testnet: true },
  undefined,
  true, // sync facilitator on start to discover supported payment schemes
));

// --- API Routes ---

// Health check / platform info
app.get('/', (_req, res) => {
  res.json({
    name: 'AgentForge Platform',
    description: 'Agent-as-a-Service on Solana via Metaplex Agent Registry',
    version: '1.0.0',
    agents: [
      {
        name: 'Grant Evaluator',
        endpoint: '/api/agents/grant-evaluator/evaluate',
        price: PAYMENT_PRICE,
        description: 'Evaluates GitHub repos for grant funding worthiness',
      },
      {
        name: 'Code Auditor',
        endpoint: '/api/agents/code-auditor/audit',
        price: PAYMENT_PRICE,
        description: 'Security and quality audit for code repositories',
      },
    ],
    registry: registeredAgents.map((a: any) => ({
      name: a.definition.name,
      assetAddress: a.assetAddress,
      identityPda: a.identityPda,
      explorerUrl: `https://explorer.solana.com/address/${a.assetAddress}?cluster=devnet`,
    })),
    x402: {
      protocol: 'HTTP 402 Payment Required',
      network: SOLANA_DEVNET,
      facilitator: FACILITATOR_URL,
      paymentAsset: 'USDC (devnet)',
      pricePerRequest: PAYMENT_PRICE,
      payTo: walletAddress,
    },
  });
});

// List registered agents
app.get('/api/agents', (_req, res) => {
  res.json({
    agents: registeredAgents.map((a: any) => ({
      ...a.definition,
      assetAddress: a.assetAddress,
      identityPda: a.identityPda,
      onChainVerified: true,
      explorerUrl: `https://explorer.solana.com/address/${a.assetAddress}?cluster=devnet`,
    })),
  });
});

// Verify agent on-chain
app.get('/api/agents/:assetAddress/verify', async (req, res) => {
  try {
    const umi = createUmiInstance();
    const isRegistered = await verifyAgentRegistration(umi, req.params.assetAddress);
    res.json({
      assetAddress: req.params.assetAddress,
      isRegistered,
      explorerUrl: `https://explorer.solana.com/address/${req.params.assetAddress}?cluster=devnet`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// --- PAID ENDPOINTS (x402 protected by middleware above) ---

// Grant Evaluator
app.post('/api/agents/grant-evaluator/evaluate', async (req, res) => {
  try {
    const { repoUrl, additionalContext } = req.body;
    if (!repoUrl) {
      return res.status(400).json({ error: 'repoUrl is required' });
    }

    console.log(`[Grant Evaluator] Evaluating: ${repoUrl}`);
    const result = await grantEvaluator.processRequest({ repoUrl, additionalContext });

    res.json({
      success: true,
      paymentSettled: true,
      ...result,
    });
  } catch (error: any) {
    console.error('[Grant Evaluator] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Code Auditor
app.post('/api/agents/code-auditor/audit', async (req, res) => {
  try {
    const { repoUrl, focusAreas } = req.body;
    if (!repoUrl) {
      return res.status(400).json({ error: 'repoUrl is required' });
    }

    console.log(`[Code Auditor] Auditing: ${repoUrl}`);
    const result = await codeAuditor.processRequest({ repoUrl, focusAreas });

    res.json({
      success: true,
      paymentSettled: true,
      ...result,
    });
  } catch (error: any) {
    console.error('[Code Auditor] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- FREE DEMO ENDPOINTS (no payment required) ---

app.post('/api/demo/evaluate', async (req, res) => {
  try {
    const { repoUrl } = req.body;
    if (!repoUrl) {
      return res.status(400).json({ error: 'repoUrl is required' });
    }

    console.log(`[Demo] Free evaluation: ${repoUrl}`);
    const result = await grantEvaluator.processRequest({ repoUrl });

    res.json({
      success: true,
      mode: 'demo (free)',
      note: 'In production, this endpoint requires x402 payment',
      ...result,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/demo/audit', async (req, res) => {
  try {
    const { repoUrl } = req.body;
    if (!repoUrl) {
      return res.status(400).json({ error: 'repoUrl is required' });
    }

    console.log(`[Demo] Free audit: ${repoUrl}`);
    const result = await codeAuditor.processRequest({ repoUrl });

    res.json({
      success: true,
      mode: 'demo (free)',
      note: 'In production, this endpoint requires x402 payment',
      ...result,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Serve static UI
app.use('/ui', express.static(path.join(__dirname, '..', 'public')));

// Start server
app.listen(config.server.port, () => {
  console.log(`\nAgentForge Platform running on http://localhost:${config.server.port}`);
  console.log(`API docs: http://localhost:${config.server.port}/`);
  console.log(`Web UI: http://localhost:${config.server.port}/ui/`);
  console.log(`\nRegistered agents: ${registeredAgents.length}`);
  if (registeredAgents.length > 0) {
    registeredAgents.forEach((a: any) => {
      console.log(`  - ${a.definition.name}: ${a.assetAddress}`);
    });
  }
  console.log(`\nx402 payment:`);
  console.log(`  Network: ${SOLANA_DEVNET}`);
  console.log(`  Facilitator: ${FACILITATOR_URL}`);
  console.log(`  Price: ${PAYMENT_PRICE} per request`);
  console.log(`  Pay to: ${walletAddress}\n`);
});

export default app;
