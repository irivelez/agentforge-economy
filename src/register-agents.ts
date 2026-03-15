/**
 * Register 5 AI agents on Solana devnet via Metaplex Agent Registry
 *
 * Prerequisites:
 * 1. Set SOLANA_PRIVATE_KEY in .env (base58 encoded)
 * 2. Fund the wallet with devnet SOL: solana airdrop 2 <ADDRESS> --url devnet
 *
 * Usage: npx tsx src/register-agents.ts
 */

import { config } from './config.js';
import {
  createUmiInstance,
  getWalletAddress,
  registerAgent,
  generateNewKeypair,
  type AgentDefinition,
} from './solana.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The 5 agents of the AgentForge Economy
const AGENTS: AgentDefinition[] = [
  {
    name: 'AgentForge SCOUT',
    description: 'Market Intelligence agent — analyzes market size, competitors, and timing for startup evaluation. Buys insights from FORGE and SIGNAL.',
    role: 'scout-market-intelligence',
    endpoint: '/agents/scout/market-analysis',
    price: '0.01 USDC',
  },
  {
    name: 'AgentForge FORGE',
    description: 'Technical Validation agent — assesses architecture feasibility, build complexity, and technical moat. Buys insights from SCOUT and NEXUS.',
    role: 'forge-tech-validation',
    endpoint: '/agents/forge/tech-validation',
    price: '0.01 USDC',
  },
  {
    name: 'AgentForge SIGNAL',
    description: 'Pitch & Narrative agent — evaluates pitch quality, narrative clarity, and persuasion strength. Buys insights from SCOUT and FORGE.',
    role: 'signal-pitch-narrative',
    endpoint: '/agents/signal/pitch-review',
    price: '0.01 USDC',
  },
  {
    name: 'AgentForge NEXUS',
    description: 'Team & Network agent — evaluates team strength, skill gaps, and advisor needs. Buys insights from FORGE and SIGNAL.',
    role: 'nexus-team-network',
    endpoint: '/agents/nexus/team-assessment',
    price: '0.01 USDC',
  },
  {
    name: 'AgentForge ORACLE',
    description: 'Deal Evaluator orchestrator — calls all 4 specialist agents, synthesizes into final investment recommendation. The main entry point for the agent economy.',
    role: 'oracle-deal-evaluator',
    endpoint: '/agents/oracle/evaluate',
    price: '0.03 USDC',
  },
];

async function main() {
  console.log('=== AgentForge Economy — On-Chain Agent Registration ===\n');

  if (!config.solana.privateKey) {
    console.log('No SOLANA_PRIVATE_KEY found. Generating a new keypair...\n');
    const { publicKey, privateKey } = generateNewKeypair();
    console.log(`Generated wallet:`);
    console.log(`  Public Key:  ${publicKey}`);
    console.log(`  Private Key: ${privateKey}`);
    console.log(`\nTo use this wallet:`);
    console.log(`1. Add to .env: SOLANA_PRIVATE_KEY=${privateKey}`);
    console.log(`2. Fund with devnet SOL: solana airdrop 2 ${publicKey} --url devnet`);
    console.log(`3. Run this script again: npx tsx src/register-agents.ts\n`);
    return;
  }

  const umi = createUmiInstance();
  const walletAddress = getWalletAddress(umi);
  console.log(`Wallet: ${walletAddress}`);
  console.log(`Network: Solana Devnet (${config.solana.rpcUrl})\n`);

  const balance = await umi.rpc.getBalance(umi.payer.publicKey);
  const solBalance = Number(balance.basisPoints) / 1e9;
  console.log(`Balance: ${solBalance} SOL`);

  if (solBalance < 0.2) {
    console.log(`\nInsufficient balance! Need at least 0.2 SOL for 5 agents.`);
    console.log(`Run: solana airdrop 2 ${walletAddress} --url devnet`);
    return;
  }

  // Load existing registry to avoid re-registering
  const registryPath = path.join(__dirname, '..', 'registry.json');
  let existingAgents: any[] = [];
  try {
    if (fs.existsSync(registryPath)) {
      existingAgents = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
    }
  } catch {}

  const existingRoles = new Set(existingAgents.map((a: any) => a.definition.role));

  console.log('\n--- Registering 5 Agents On-Chain ---');
  const registeredAgents = [...existingAgents];

  for (const agentDef of AGENTS) {
    if (existingRoles.has(agentDef.role)) {
      console.log(`\nSkipping ${agentDef.name} (already registered)`);
      continue;
    }

    console.log(`\nRegistering: ${agentDef.name}...`);
    try {
      const registered = await registerAgent(umi, agentDef);
      registeredAgents.push(registered);
      console.log(`  Asset:    ${registered.assetAddress}`);
      console.log(`  Identity: ${registered.identityPda}`);
      console.log(`  Explorer: https://explorer.solana.com/address/${registered.assetAddress}?cluster=devnet`);
    } catch (error: any) {
      console.error(`  Failed: ${error.message}`);
    }
  }

  fs.writeFileSync(registryPath, JSON.stringify(registeredAgents, null, 2));
  console.log(`\n--- Registration Complete ---`);
  console.log(`Registered ${registeredAgents.length}/${AGENTS.length} agents total`);
  console.log(`Registry saved to: registry.json`);

  console.log('\n=== Summary ===');
  for (const agent of registeredAgents) {
    console.log(`\n${agent.definition.name}:`);
    console.log(`  On-chain: https://explorer.solana.com/address/${agent.assetAddress}?cluster=devnet`);
    console.log(`  Role: ${agent.definition.role}`);
    console.log(`  Endpoint: ${agent.definition.endpoint}`);
    console.log(`  Price: ${agent.definition.price}`);
  }

  console.log(`\nNext: Start the server with "npx tsx src/server.ts"`);
}

main().catch(console.error);
