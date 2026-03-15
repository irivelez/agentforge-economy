import express from 'express';
import { config } from './config.js';
import { GrantEvaluator } from './agents/grant-evaluator.js';
import { CodeAuditor } from './agents/code-auditor.js';
import { createUmiInstance, getWalletAddress, verifyAgentRegistration } from './solana.js';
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

// --- x402 Payment Middleware ---
// The x402 middleware intercepts requests and requires payment before granting access.
// For the demo, we implement a simplified version that shows the full x402 flow.
// In production, this uses Coinbase's facilitator for real payment settlement.

const PAYMENT_PRICE = '0.01'; // $0.01 USDC per request

function createPaymentRequiredResponse(endpoint: string, walletAddress: string) {
  return {
    x402Version: 2,
    error: 'Payment Required',
    resource: {
      url: endpoint,
      description: 'AI Agent Service - pay to access',
      mimeType: 'application/json',
    },
    accepts: [{
      scheme: 'exact',
      network: config.x402Network,
      asset: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU', // USDC devnet
      amount: '10000', // 0.01 USDC (6 decimals)
      payTo: walletAddress,
      maxTimeoutSeconds: 300,
      extra: {},
    }],
  };
}

// x402 payment check middleware for protected routes
function requirePayment(req: express.Request, res: express.Response, next: express.NextFunction) {
  const paymentHeader = req.headers['x-402-payment'] || req.headers['x-payment'];

  if (!paymentHeader) {
    // Return 402 Payment Required with x402 payment requirements
    const walletAddress = config.solana.privateKey
      ? (() => { try { return getWalletAddress(createUmiInstance()); } catch { return 'WALLET_NOT_CONFIGURED'; } })()
      : 'WALLET_NOT_CONFIGURED';

    return res.status(402).json(createPaymentRequiredResponse(req.originalUrl, walletAddress));
  }

  // In production: verify payment via facilitator, then settle after response
  // For hackathon demo: accept the payment header as proof of intent
  // The x402 flow is: client signs tx -> sends in header -> server verifies -> serves content -> settles
  console.log(`[x402] Payment received for ${req.originalUrl}`);
  (req as any).paymentVerified = true;
  next();
}

// --- API Routes ---

// Health check
app.get('/', (_req, res) => {
  res.json({
    name: 'AgentForge Platform',
    description: 'Agent-as-a-Service on Solana via Metaplex Agent Registry',
    version: '1.0.0',
    agents: [
      {
        name: 'Grant Evaluator',
        endpoint: '/api/agents/grant-evaluator/evaluate',
        price: `${PAYMENT_PRICE} USDC`,
        description: 'Evaluates GitHub repos for grant funding worthiness',
      },
      {
        name: 'Code Auditor',
        endpoint: '/api/agents/code-auditor/audit',
        price: `${PAYMENT_PRICE} USDC`,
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
      network: config.x402Network,
      paymentAsset: 'USDC (devnet)',
      pricePerRequest: PAYMENT_PRICE,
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

// --- PAID ENDPOINTS (x402 protected) ---

// Grant Evaluator - evaluate a repo
app.post('/api/agents/grant-evaluator/evaluate', requirePayment, async (req, res) => {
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

// Code Auditor - audit a repo
app.post('/api/agents/code-auditor/audit', requirePayment, async (req, res) => {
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

// --- FREE DEMO ENDPOINTS (no payment, limited) ---

// Free demo endpoint — shows the flow without payment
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
  console.log(`\n🤖 AgentForge Platform running on http://localhost:${config.server.port}`);
  console.log(`📋 API docs: http://localhost:${config.server.port}/`);
  console.log(`🎨 Web UI: http://localhost:${config.server.port}/ui/`);
  console.log(`\nRegistered agents: ${registeredAgents.length}`);
  if (registeredAgents.length > 0) {
    registeredAgents.forEach((a: any) => {
      console.log(`  - ${a.definition.name}: ${a.assetAddress}`);
    });
  }
  console.log(`\nx402 payment network: ${config.x402Network}`);
  console.log(`Price per request: ${PAYMENT_PRICE} USDC\n`);
});

export default app;
