import express from 'express';
import { config } from './config.js';
import { createUmiInstance, getWalletAddress, verifyAgentRegistration } from './solana.js';
import { paymentMiddleware } from '@x402/express';
import { x402ResourceServer, HTTPFacilitatorClient } from '@x402/core/server';
import { ExactSvmScheme } from '@x402/svm/exact/server';
import { runScout, runForge, runSignal, runNexus, runOracle, type StartupInput } from './agents/economy.js';
import { paymentLog, getPaymentStats } from './payment-log.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.use(express.json());

// Load registered agent data if available
let registeredAgents: any[] = [];
const registryPath = path.join(__dirname, '..', 'registry.json');
try {
  if (fs.existsSync(registryPath)) {
    registeredAgents = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
  }
} catch {}

// --- x402 Payment Configuration ---
const ORACLE_PRICE = '$0.03';
const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' as const;
const FACILITATOR_URL = 'https://x402.org/facilitator';

let walletAddress = 'WALLET_NOT_CONFIGURED';
try {
  if (config.solana.privateKey) {
    walletAddress = getWalletAddress(createUmiInstance());
  }
} catch {}

// Setup x402 payment middleware
const facilitatorClient = new HTTPFacilitatorClient({ url: FACILITATOR_URL });
const resourceServer = new x402ResourceServer(facilitatorClient)
  .register(SOLANA_DEVNET, new ExactSvmScheme());

// x402 on ORACLE endpoint only (the human-facing paid endpoint)
const x402Routes = {
  'POST /agents/oracle/evaluate': {
    accepts: {
      scheme: 'exact' as const,
      price: ORACLE_PRICE,
      network: SOLANA_DEVNET,
      payTo: walletAddress,
    },
    description: 'ORACLE Deal Evaluator — full 5-agent startup analysis',
    mimeType: 'application/json',
  },
};

app.use(paymentMiddleware(
  x402Routes,
  resourceServer,
  { appName: 'AgentForge Economy', testnet: true },
  undefined,
  true,
));

// --- Helper: validate startup input ---
function validateStartup(body: any): StartupInput | null {
  if (!body?.startup?.name || !body?.startup?.description) return null;
  return {
    startup: body.startup,
    enrichments: body.enrichments || {},
    depth: typeof body.depth === 'number' ? body.depth : 0,
  };
}

// ============================================================
// AGENT ENDPOINTS
// ============================================================

// SCOUT — Market Intelligence
app.post('/agents/scout/market-analysis', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[SCOUT] Market analysis for: ${input.startup.name}`);
    const result = await runScout(input);
    res.json(result);
  } catch (error: any) {
    console.error('[SCOUT] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// FORGE — Technical Validation
app.post('/agents/forge/tech-validation', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[FORGE] Tech validation for: ${input.startup.name}`);
    const result = await runForge(input);
    res.json(result);
  } catch (error: any) {
    console.error('[FORGE] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// SIGNAL — Pitch & Narrative
app.post('/agents/signal/pitch-review', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[SIGNAL] Pitch review for: ${input.startup.name}`);
    const result = await runSignal(input);
    res.json(result);
  } catch (error: any) {
    console.error('[SIGNAL] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// NEXUS — Team & Network
app.post('/agents/nexus/team-assessment', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[NEXUS] Team assessment for: ${input.startup.name}`);
    const result = await runNexus(input);
    res.json(result);
  } catch (error: any) {
    console.error('[NEXUS] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ORACLE — Deal Evaluator (x402 PAID endpoint)
app.post('/agents/oracle/evaluate', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[ORACLE] Full evaluation for: ${input.startup.name}`);
    const result = await runOracle(input);
    res.json({ success: true, paymentSettled: true, ...result });
  } catch (error: any) {
    console.error('[ORACLE] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// FREE DEMO ENDPOINT (for judges)
// ============================================================

app.post('/demo/evaluate', async (req, res) => {
  try {
    const input = validateStartup(req.body);
    if (!input) return res.status(400).json({ error: 'startup.name and startup.description required' });
    console.log(`[DEMO] Free full evaluation for: ${input.startup.name}`);
    const result = await runOracle(input);
    res.json({
      success: true,
      mode: 'demo (free)',
      note: 'In production, this costs $0.03 via x402 payment protocol',
      ...result,
    });
  } catch (error: any) {
    console.error('[DEMO] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// PAYMENT LOG & STATS
// ============================================================

app.get('/api/payments', (_req, res) => {
  res.json(getPaymentStats());
});

// ============================================================
// PLATFORM INFO
// ============================================================

app.get('/', (_req, res) => {
  const agents = [
    { name: 'SCOUT', role: 'Market Intelligence', endpoint: '/agents/scout/market-analysis', price: '$0.01', buysFrom: ['FORGE', 'SIGNAL'] },
    { name: 'FORGE', role: 'Technical Validation', endpoint: '/agents/forge/tech-validation', price: '$0.01', buysFrom: ['SCOUT', 'NEXUS'] },
    { name: 'SIGNAL', role: 'Pitch & Narrative', endpoint: '/agents/signal/pitch-review', price: '$0.01', buysFrom: ['SCOUT', 'FORGE'] },
    { name: 'NEXUS', role: 'Team & Network', endpoint: '/agents/nexus/team-assessment', price: '$0.01', buysFrom: ['FORGE', 'SIGNAL'] },
    { name: 'ORACLE', role: 'Deal Evaluator (Orchestrator)', endpoint: '/agents/oracle/evaluate', price: '$0.03', buysFrom: ['SCOUT', 'FORGE', 'SIGNAL', 'NEXUS'] },
  ];

  res.json({
    name: 'AgentForge Economy',
    description: '5-agent economy on Solana — agents buy skills from each other to evaluate startups',
    version: '2.0.0',
    agents,
    registry: registeredAgents.map((a: any) => ({
      name: a.definition.name,
      assetAddress: a.assetAddress,
      identityPda: a.identityPda,
      explorerUrl: `https://explorer.solana.com/address/${a.assetAddress}?cluster=devnet`,
    })),
    economy: {
      description: 'ORACLE orchestrates 4 agents, each enriches from 2 others = 12 agent-to-agent payments per evaluation',
      perEvaluation: { agentCalls: 12, totalValue: '$0.12' },
    },
    x402: {
      protocol: 'HTTP 402 Payment Required',
      network: SOLANA_DEVNET,
      facilitator: FACILITATOR_URL,
      oraclePrice: ORACLE_PRICE,
      payTo: walletAddress,
    },
    demo: {
      endpoint: 'POST /demo/evaluate',
      description: 'Free demo — same as ORACLE but no x402 payment required',
    },
    payments: getPaymentStats(),
  });
});

// List registered on-chain agents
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

// Serve static UI
app.use('/ui', express.static(path.join(__dirname, '..', 'public')));

// Start server
app.listen(config.server.port, () => {
  console.log(`\n========================================`);
  console.log(`  AgentForge Economy — 5-Agent System`);
  console.log(`========================================`);
  console.log(`\nServer: http://localhost:${config.server.port}`);
  console.log(`Dashboard: http://localhost:${config.server.port}/ui/`);
  console.log(`\nAgents:`);
  console.log(`  SCOUT  — Market Intelligence    /agents/scout/market-analysis`);
  console.log(`  FORGE  — Technical Validation   /agents/forge/tech-validation`);
  console.log(`  SIGNAL — Pitch & Narrative      /agents/signal/pitch-review`);
  console.log(`  NEXUS  — Team & Network         /agents/nexus/team-assessment`);
  console.log(`  ORACLE — Deal Evaluator         /agents/oracle/evaluate ($0.03 x402)`);
  console.log(`\nDemo: POST /demo/evaluate (free)`);
  console.log(`Payments: GET /api/payments`);
  console.log(`\nOn-chain agents: ${registeredAgents.length}`);
  registeredAgents.forEach((a: any) => {
    console.log(`  ${a.definition.name}: ${a.assetAddress}`);
  });
  console.log(`\nx402: ${SOLANA_DEVNET} | Pay to: ${walletAddress}`);
  console.log(`========================================\n`);
});

export default app;
