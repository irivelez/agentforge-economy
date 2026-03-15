/**
 * Setup script — generates wallet, requests airdrop, retries if needed
 *
 * Usage: npx tsx src/setup-wallet.ts
 */

import { Keypair, Connection, LAMPORTS_PER_SOL } from '@solana/web3.js';
import bs58 from 'bs58';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '..', '.env');

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function requestAirdropWithRetry(
  connection: Connection,
  publicKey: any,
  amount: number,
  maxRetries = 5,
): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      console.log(`  Attempt ${i + 1}/${maxRetries}...`);
      const sig = await connection.requestAirdrop(publicKey, amount);
      await connection.confirmTransaction(sig, 'confirmed');
      return true;
    } catch (error: any) {
      if (error.message?.includes('429') || error.message?.includes('rate limit')) {
        console.log(`  Rate limited. Waiting ${(i + 1) * 10}s...`);
        await sleep((i + 1) * 10000);
      } else {
        console.log(`  Error: ${error.message}`);
        await sleep(3000);
      }
    }
  }
  return false;
}

async function main() {
  console.log('=== AgentForge Wallet Setup ===\n');

  // Check if we already have a key
  const envContent = fs.readFileSync(envPath, 'utf-8');
  const existingKey = envContent.match(/SOLANA_PRIVATE_KEY=(\S+)/)?.[1];

  let keypair: Keypair;

  if (existingKey) {
    console.log('Found existing private key in .env');
    keypair = Keypair.fromSecretKey(bs58.decode(existingKey));
  } else {
    console.log('Generating new Solana keypair...');
    keypair = Keypair.generate();
    const privateKey = bs58.encode(keypair.secretKey);

    // Update .env
    const newEnv = envContent.replace('SOLANA_PRIVATE_KEY=', `SOLANA_PRIVATE_KEY=${privateKey}`);
    fs.writeFileSync(envPath, newEnv);
    console.log('Private key saved to .env');
  }

  console.log(`\nWallet: ${keypair.publicKey.toBase58()}`);

  const connection = new Connection('https://api.devnet.solana.com', 'confirmed');

  // Check balance
  const balance = await connection.getBalance(keypair.publicKey);
  console.log(`Balance: ${balance / LAMPORTS_PER_SOL} SOL`);

  if (balance >= 0.5 * LAMPORTS_PER_SOL) {
    console.log('\nWallet has enough SOL. Ready to register agents!');
    console.log('Run: npx tsx src/register-agents.ts');
    return;
  }

  // Request airdrop
  console.log('\nRequesting devnet SOL airdrop...');
  const success = await requestAirdropWithRetry(
    connection,
    keypair.publicKey,
    2 * LAMPORTS_PER_SOL,
  );

  if (success) {
    const newBalance = await connection.getBalance(keypair.publicKey);
    console.log(`\nNew balance: ${newBalance / LAMPORTS_PER_SOL} SOL`);
    console.log('Ready to register agents! Run: npx tsx src/register-agents.ts');
  } else {
    console.log('\nAirdrop failed (faucet rate-limited).');
    console.log(`\nManual options:`);
    console.log(`1. Go to https://faucet.solana.com and paste: ${keypair.publicKey.toBase58()}`);
    console.log(`2. Try later: npx tsx src/setup-wallet.ts`);
    console.log(`3. Use Solana CLI: solana airdrop 2 ${keypair.publicKey.toBase58()} --url devnet`);
  }
}

main().catch(console.error);
