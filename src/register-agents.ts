/**
 * Register AI agents on Solana devnet via Metaplex Agent Registry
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
  createAgentCollection,
  registerAgent,
  generateNewKeypair,
  type AgentDefinition,
} from './solana.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Agent definitions — the roles our platform offers
const AGENTS: AgentDefinition[] = [
  {
    name: 'AgentForge Grant Evaluator',
    description: 'AI agent that evaluates open-source projects for grant funding. Analyzes GitHub repos for technical quality, innovation, impact potential, and ecosystem fit. Returns structured evaluation with scores and funding recommendation.',
    role: 'grant-evaluator',
    endpoint: '/api/agents/grant-evaluator/evaluate',
    price: '0.01 USDC',
  },
  {
    name: 'AgentForge Code Auditor',
    description: 'AI agent that performs security and quality audits on code repositories. Checks for vulnerabilities, code quality, architecture patterns, and dependency health. Returns audit report with risk rating.',
    role: 'code-auditor',
    endpoint: '/api/agents/code-auditor/audit',
    price: '0.01 USDC',
  },
];

async function main() {
  console.log('=== AgentForge — On-Chain Agent Registration ===\n');

  // Check for private key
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

  // Check balance
  const balance = await umi.rpc.getBalance(umi.payer.publicKey);
  const solBalance = Number(balance.basisPoints) / 1e9;
  console.log(`Balance: ${solBalance} SOL`);

  if (solBalance < 0.1) {
    console.log(`\nInsufficient balance! Need at least 0.1 SOL.`);
    console.log(`Run: solana airdrop 2 ${walletAddress} --url devnet`);
    return;
  }

  // Step 1: Create collection
  console.log('\n--- Step 1: Creating Agent Collection ---');
  let collection;
  try {
    collection = await createAgentCollection(umi);
    console.log(`Collection address: ${collection.publicKey}`);
  } catch (error: any) {
    console.error(`Failed to create collection: ${error.message}`);
    // Try without collection
    console.log('Proceeding without collection...');
  }

  // Step 2: Register each agent
  console.log('\n--- Step 2: Registering Agents ---');
  const registeredAgents = [];

  for (const agentDef of AGENTS) {
    console.log(`\nRegistering: ${agentDef.name}...`);
    try {
      const registered = await registerAgent(
        umi,
        agentDef,
        collection?.publicKey?.toString(),
      );
      registeredAgents.push(registered);
      console.log(`  Asset:    ${registered.assetAddress}`);
      console.log(`  Identity: ${registered.identityPda}`);
      console.log(`  Explorer: https://explorer.solana.com/address/${registered.assetAddress}?cluster=devnet`);
    } catch (error: any) {
      console.error(`  Failed: ${error.message}`);
      // Try without collection
      if (collection) {
        console.log('  Retrying without collection...');
        try {
          const registered = await registerAgent(umi, agentDef);
          registeredAgents.push(registered);
          console.log(`  Asset:    ${registered.assetAddress}`);
          console.log(`  Identity: ${registered.identityPda}`);
        } catch (error2: any) {
          console.error(`  Also failed: ${error2.message}`);
        }
      }
    }
  }

  // Save registry
  const registryPath = path.join(__dirname, '..', 'registry.json');
  fs.writeFileSync(registryPath, JSON.stringify(registeredAgents, null, 2));
  console.log(`\n--- Registration Complete ---`);
  console.log(`Registered ${registeredAgents.length}/${AGENTS.length} agents`);
  console.log(`Registry saved to: registry.json`);

  // Print summary
  console.log('\n=== Summary ===');
  for (const agent of registeredAgents) {
    console.log(`\n${agent.definition.name}:`);
    console.log(`  On-chain: https://explorer.solana.com/address/${agent.assetAddress}?cluster=devnet`);
    console.log(`  Role: ${agent.definition.role}`);
    console.log(`  Endpoint: ${agent.definition.endpoint}`);
    console.log(`  Price: ${agent.definition.price}`);
  }

  console.log(`\nNext: Start the server with "npm run dev" to serve agent APIs`);
}

main().catch(console.error);
