/**
 * Demo script — shows the full AgentForge flow
 *
 * Usage: npx tsx src/demo.ts
 */

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

async function demo() {
  console.log('=== AgentForge Demo ===\n');
  console.log(`Server: ${BASE_URL}\n`);

  // Step 1: Get platform info
  console.log('--- Step 1: Platform Info ---');
  const infoRes = await fetch(BASE_URL);
  const info = await infoRes.json();
  console.log(`Platform: ${(info as any).name}`);
  console.log(`Agents available: ${(info as any).agents.length}`);
  (info as any).agents.forEach((a: any) => {
    console.log(`  - ${a.name} (${a.price}): ${a.endpoint}`);
  });

  // Step 2: Try paid endpoint without payment — should get 402
  console.log('\n--- Step 2: Request Without Payment (expect 402) ---');
  const unpaidRes = await fetch(`${BASE_URL}/api/agents/grant-evaluator/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'https://github.com/solana-labs/solana' }),
  });
  console.log(`Status: ${unpaidRes.status} (${unpaidRes.status === 402 ? 'Payment Required - correct!' : 'unexpected'})`);
  const paymentRequired = await unpaidRes.json() as any;
  console.log(`x402 Version: ${paymentRequired.x402Version}`);
  console.log(`Payment network: ${paymentRequired.accepts?.[0]?.network}`);
  console.log(`Price: ${paymentRequired.accepts?.[0]?.amount} (smallest unit)`);
  console.log(`Pay to: ${paymentRequired.accepts?.[0]?.payTo}`);

  // Step 3: Use free demo endpoint
  console.log('\n--- Step 3: Free Demo — Grant Evaluation ---');
  console.log('Evaluating: https://github.com/metaplex-foundation/mpl-core');
  const evalRes = await fetch(`${BASE_URL}/api/demo/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      repoUrl: 'https://github.com/metaplex-foundation/mpl-core',
    }),
  });
  const evalResult = await evalRes.json() as any;
  console.log(`\nAgent: ${evalResult.agent}`);
  console.log(`Stars: ${evalResult.repoStats?.stars} | Language: ${evalResult.repoStats?.language}`);
  console.log(`\n--- Evaluation ---`);
  console.log(evalResult.evaluation?.substring(0, 1000) + '...');

  // Step 4: Code Audit
  console.log('\n\n--- Step 4: Free Demo — Code Audit ---');
  console.log('Auditing: https://github.com/solana-labs/solana-program-library');
  const auditRes = await fetch(`${BASE_URL}/api/demo/audit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      repoUrl: 'https://github.com/solana-labs/solana-program-library',
    }),
  });
  const auditResult = await auditRes.json() as any;
  console.log(`\nAgent: ${auditResult.agent}`);
  console.log(`\n--- Audit Report ---`);
  console.log(auditResult.audit?.substring(0, 1000) + '...');

  // Step 5: Paid endpoint with payment header
  console.log('\n\n--- Step 5: Request With Payment Header ---');
  const paidRes = await fetch(`${BASE_URL}/api/agents/grant-evaluator/evaluate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-402-Payment': 'demo-payment-token', // In production: signed Solana transaction
    },
    body: JSON.stringify({
      repoUrl: 'https://github.com/coral-xyz/anchor',
    }),
  });
  console.log(`Status: ${paidRes.status} (${paidRes.status === 200 ? 'Access granted!' : 'unexpected'})`);
  const paidResult = await paidRes.json() as any;
  console.log(`Payment settled: ${paidResult.paymentSettled}`);
  console.log(`Agent: ${paidResult.agent}`);

  console.log('\n=== Demo Complete ===');
  console.log(`\nFull UI available at: ${BASE_URL}/ui/`);
}

demo().catch(console.error);
