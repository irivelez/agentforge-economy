# AgentForge — Agent-as-a-Service on Solana

**Intelligence at the Frontier Hackathon 2026 | Metaplex Track ($5,000)**

A framework that registers AI agents on Solana with any role you define, gives them an on-chain identity via Metaplex Agent Registry, and lets them sell their service via x402 payments.

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  AgentForge Platform             │
├──────────┬──────────────────┬───────────────────┤
│  Solana  │   x402 Payment   │   Agent Roles     │
│  Layer   │   Layer           │                   │
├──────────┼──────────────────┼───────────────────┤
│ Metaplex │ HTTP 402 protocol│ Grant Evaluator   │
│ Agent    │ USDC payments    │ Code Auditor      │
│ Registry │ Coinbase x402    │ (any role...)     │
│ MPL Core │ facilitator      │                   │
│ NFT      │                  │ Gemini AI engine  │
└──────────┴──────────────────┴───────────────────┘
         │                            │
    Solana Devnet              GitHub API
```

## How It Works

1. **Define** an agent role (name, description, capabilities)
2. **Register** on Solana as an MPL Core NFT via Metaplex Agent Registry
3. Agent gets **on-chain identity** + wallet
4. Expose service via **x402 payment endpoint** (HTTP 402)
5. Clients pay USDC → Agent does work → Returns result

## Quick Start

```bash
# Install
npm install

# Setup wallet (generates keypair, requests devnet SOL)
npx tsx src/setup-wallet.ts

# Register agents on-chain
npx tsx src/register-agents.ts

# Start server
npm run dev

# Run demo
npx tsx src/demo.ts
```

## Demo Agents

### Grant Evaluator
Evaluates GitHub repositories for grant funding worthiness. Analyzes:
- Technical quality, innovation, impact potential
- Team execution, ecosystem fit
- Returns structured scores + funding recommendation

### Code Auditor
Performs security and quality audits. Checks:
- OWASP vulnerabilities, dependency risks
- Code quality, architecture, testing
- Returns risk rating + findings

## API

### Free Demo Endpoints (no payment)
```bash
# Grant evaluation
curl -X POST http://localhost:3000/api/demo/evaluate \
  -H "Content-Type: application/json" \
  -d '{"repoUrl": "https://github.com/metaplex-foundation/mpl-core"}'

# Code audit
curl -X POST http://localhost:3000/api/demo/audit \
  -H "Content-Type: application/json" \
  -d '{"repoUrl": "https://github.com/solana-labs/solana-program-library"}'
```

### Paid Endpoints (x402)
```bash
# Without payment → 402 Payment Required
curl -X POST http://localhost:3000/api/agents/grant-evaluator/evaluate \
  -H "Content-Type: application/json" \
  -d '{"repoUrl": "https://github.com/coral-xyz/anchor"}'

# With payment header → 200 OK + result
curl -X POST http://localhost:3000/api/agents/grant-evaluator/evaluate \
  -H "Content-Type: application/json" \
  -H "X-402-Payment: <signed-solana-transaction>" \
  -d '{"repoUrl": "https://github.com/coral-xyz/anchor"}'
```

### x402 Payment Flow
```
Client → POST /api/agents/grant-evaluator/evaluate
Server → 402 Payment Required
         {
           x402Version: 2,
           accepts: [{
             scheme: "exact",
             network: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
             asset: "USDC_DEVNET",
             amount: "10000",  // 0.01 USDC
             payTo: "<agent-wallet>"
           }]
         }
Client → Signs Solana transaction
Client → POST with X-402-Payment header
Server → Verifies → Serves content → Settles payment
```

## Tech Stack

- **Blockchain**: Solana Devnet
- **Agent Identity**: Metaplex Agent Registry (mpl-agent-registry@0.1.0)
- **NFT Standard**: MPL Core
- **Payments**: x402 protocol (Coinbase)
- **AI Engine**: Google Gemini (via OpenAI-compatible API)
- **Server**: Express.js + TypeScript
- **Data**: GitHub API (real repo analysis)

## On-Chain Verification

Each agent is an MPL Core NFT with a registered identity on Solana:

```
Asset (NFT) → Agent Identity PDA
     ↓              ↓
  On-chain       Verifiable
  metadata      registration
```

View on Solana Explorer: `https://explorer.solana.com/address/<ASSET_ADDRESS>?cluster=devnet`

## Project Structure

```
src/
  config.ts           — Configuration
  solana.ts           — Metaplex/Solana utilities
  server.ts           — Express server + x402
  register-agents.ts  — On-chain registration script
  setup-wallet.ts     — Wallet setup + airdrop
  demo.ts             — Demo script
  agents/
    base.ts           — Agent base + LLM client
    grant-evaluator.ts — Grant evaluation agent
    code-auditor.ts   — Code audit agent
public/
  index.html          — Web UI
```

## Built For

Intelligence at the Frontier Hackathon, March 14-15, 2026
Frontier Tower, 995 Market St, San Francisco

**Track**: Agentic Funding & Coordination (Metaplex)
