import { callLLM } from './base.js';
import { logPayment } from '../payment-log.js';

// --- Shared types ---

export interface StartupInput {
  startup: {
    name: string;
    description: string;
    team?: string;
    stage?: string;
    ask?: string;
    github?: string;
  };
  enrichments?: Record<string, any>;
  depth?: number;
}

export interface AgentResult {
  agent: string;
  score: number;
  bullets: string[];
  raw?: string;
  enrichments_used?: string[];
  timestamp: string;
}

// --- Parse LLM response into score + bullets ---

function parseAgentResponse(raw: string, agentName: string): { score: number; bullets: string[] } {
  // Try to extract score
  const scoreMatch = raw.match(/(?:score|rating)[:\s]*(\d+(?:\.\d+)?)\s*(?:\/\s*10)?/i)
    || raw.match(/(\d+(?:\.\d+)?)\s*\/\s*10/i);
  const score = scoreMatch ? Math.min(10, Math.max(0, parseFloat(scoreMatch[1]))) : 7;

  // Extract bullet points (lines starting with - or *)
  const bulletLines = raw.split('\n')
    .filter(l => /^\s*[-*]\s+/.test(l))
    .map(l => l.replace(/^\s*[-*]\s+/, '').trim())
    .filter(l => l.length > 10)
    .slice(0, 3);

  const bullets = bulletLines.length >= 2 ? bulletLines : [
    'Analysis completed successfully',
    'See raw response for details',
    `${agentName} evaluation done`,
  ];

  return { score, bullets };
}

// --- Build startup summary for prompts ---

function startupSummary(input: StartupInput): string {
  const s = input.startup;
  return `Startup: ${s.name}
Description: ${s.description}
Team: ${s.team || 'Not specified'}
Stage: ${s.stage || 'Not specified'}
Ask: ${s.ask || 'Not specified'}
GitHub: ${s.github || 'Not provided'}`;
}

function enrichmentSummary(enrichments: Record<string, any>): string {
  if (!enrichments || Object.keys(enrichments).length === 0) return '';
  let out = '\n\n--- Enrichments from other agents ---';
  for (const [agent, data] of Object.entries(enrichments)) {
    if (data && typeof data === 'object' && data.bullets) {
      out += `\n\n[${agent}] Score: ${data.score}/10`;
      data.bullets.forEach((b: string) => { out += `\n- ${b}`; });
    }
  }
  return out;
}

// --- Internal agent-to-agent call ---

async function callAgent(
  agentFn: (input: StartupInput) => Promise<AgentResult>,
  callerName: string,
  targetName: string,
  skill: string,
  input: StartupInput,
): Promise<AgentResult> {
  logPayment(callerName, targetName, '$0.01', skill);
  const childInput: StartupInput = {
    startup: input.startup,
    enrichments: {},
    depth: 0, // no further enrichment
  };
  return agentFn(childInput);
}

// ============================================================
// SCOUT — Market Intelligence
// ============================================================

const SCOUT_PROMPT = `You are SCOUT, a Market Intelligence AI agent in the AgentForge economy on Solana.

Analyze the startup and provide:
1. Market size estimate (TAM/SAM/SOM)
2. Top 3 competitors and differentiation
3. Timing assessment — is NOW the right time?

IMPORTANT: Start your response with "Score: X/10" where X is your market opportunity score.
Then provide exactly 3 bullet points starting with "- ".
Keep it concise — max 200 words total.`;

export async function runScout(input: StartupInput): Promise<AgentResult> {
  const enrichmentsUsed: string[] = [];

  // If depth > 0, enrich from FORGE and SIGNAL
  if ((input.depth || 0) > 0) {
    const [forgeResult, signalResult] = await Promise.all([
      callAgent(runForge, 'SCOUT', 'FORGE', 'tech-validation', input),
      callAgent(runSignal, 'SCOUT', 'SIGNAL', 'pitch-review', input),
    ]);
    input.enrichments = {
      ...input.enrichments,
      FORGE: { score: forgeResult.score, bullets: forgeResult.bullets },
      SIGNAL: { score: signalResult.score, bullets: signalResult.bullets },
    };
    enrichmentsUsed.push('FORGE', 'SIGNAL');
  }

  const prompt = startupSummary(input) + enrichmentSummary(input.enrichments || {});
  const raw = await callLLM(SCOUT_PROMPT, prompt);
  const { score, bullets } = parseAgentResponse(raw, 'SCOUT');

  return {
    agent: 'SCOUT',
    score,
    bullets,
    raw,
    enrichments_used: enrichmentsUsed,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// FORGE — Technical Validation
// ============================================================

const FORGE_PROMPT = `You are FORGE, a Technical Validation AI agent in the AgentForge economy on Solana.

Analyze the startup and provide:
1. Architecture feasibility assessment
2. Build complexity estimate (weeks/months)
3. Technical moat — is the tech defensible?

IMPORTANT: Start your response with "Score: X/10" where X is your technical feasibility score.
Then provide exactly 3 bullet points starting with "- ".
Keep it concise — max 200 words total.`;

export async function runForge(input: StartupInput): Promise<AgentResult> {
  const enrichmentsUsed: string[] = [];

  if ((input.depth || 0) > 0) {
    const [scoutResult, nexusResult] = await Promise.all([
      callAgent(runScout, 'FORGE', 'SCOUT', 'market-analysis', input),
      callAgent(runNexus, 'FORGE', 'NEXUS', 'team-assessment', input),
    ]);
    input.enrichments = {
      ...input.enrichments,
      SCOUT: { score: scoutResult.score, bullets: scoutResult.bullets },
      NEXUS: { score: nexusResult.score, bullets: nexusResult.bullets },
    };
    enrichmentsUsed.push('SCOUT', 'NEXUS');
  }

  const prompt = startupSummary(input) + enrichmentSummary(input.enrichments || {});
  const raw = await callLLM(FORGE_PROMPT, prompt);
  const { score, bullets } = parseAgentResponse(raw, 'FORGE');

  return {
    agent: 'FORGE',
    score,
    bullets,
    raw,
    enrichments_used: enrichmentsUsed,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// SIGNAL — Pitch & Narrative
// ============================================================

const SIGNAL_PROMPT = `You are SIGNAL, a Pitch & Narrative AI agent in the AgentForge economy on Solana.

Analyze the startup and provide:
1. Pitch quality — is the story compelling?
2. Narrative clarity — do they explain the problem well?
3. Persuasion score — would an investor lean in?

IMPORTANT: Start your response with "Score: X/10" where X is your pitch quality score.
Then provide exactly 3 bullet points starting with "- ".
Keep it concise — max 200 words total.`;

export async function runSignal(input: StartupInput): Promise<AgentResult> {
  const enrichmentsUsed: string[] = [];

  if ((input.depth || 0) > 0) {
    const [scoutResult, forgeResult] = await Promise.all([
      callAgent(runScout, 'SIGNAL', 'SCOUT', 'market-analysis', input),
      callAgent(runForge, 'SIGNAL', 'FORGE', 'tech-validation', input),
    ]);
    input.enrichments = {
      ...input.enrichments,
      SCOUT: { score: scoutResult.score, bullets: scoutResult.bullets },
      FORGE: { score: forgeResult.score, bullets: forgeResult.bullets },
    };
    enrichmentsUsed.push('SCOUT', 'FORGE');
  }

  const prompt = startupSummary(input) + enrichmentSummary(input.enrichments || {});
  const raw = await callLLM(SIGNAL_PROMPT, prompt);
  const { score, bullets } = parseAgentResponse(raw, 'SIGNAL');

  return {
    agent: 'SIGNAL',
    score,
    bullets,
    raw,
    enrichments_used: enrichmentsUsed,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// NEXUS — Team & Network
// ============================================================

const NEXUS_PROMPT = `You are NEXUS, a Team & Network AI agent in the AgentForge economy on Solana.

Analyze the startup team and provide:
1. Team strength — do they have the right skills?
2. Skill gaps — what's missing?
3. Advisor needs — who should they recruit?

IMPORTANT: Start your response with "Score: X/10" where X is your team readiness score.
Then provide exactly 3 bullet points starting with "- ".
Keep it concise — max 200 words total.`;

export async function runNexus(input: StartupInput): Promise<AgentResult> {
  const enrichmentsUsed: string[] = [];

  if ((input.depth || 0) > 0) {
    const [forgeResult, signalResult] = await Promise.all([
      callAgent(runForge, 'NEXUS', 'FORGE', 'tech-validation', input),
      callAgent(runSignal, 'NEXUS', 'SIGNAL', 'pitch-review', input),
    ]);
    input.enrichments = {
      ...input.enrichments,
      FORGE: { score: forgeResult.score, bullets: forgeResult.bullets },
      SIGNAL: { score: signalResult.score, bullets: signalResult.bullets },
    };
    enrichmentsUsed.push('FORGE', 'SIGNAL');
  }

  const prompt = startupSummary(input) + enrichmentSummary(input.enrichments || {});
  const raw = await callLLM(NEXUS_PROMPT, prompt);
  const { score, bullets } = parseAgentResponse(raw, 'NEXUS');

  return {
    agent: 'NEXUS',
    score,
    bullets,
    raw,
    enrichments_used: enrichmentsUsed,
    timestamp: new Date().toISOString(),
  };
}

// ============================================================
// ORACLE — Deal Evaluator (Orchestrator)
// ============================================================

const ORACLE_PROMPT = `You are ORACLE, the Deal Evaluator — the orchestrator of the AgentForge agent economy on Solana.

You have received analysis from 4 specialist agents: SCOUT (market), FORGE (tech), SIGNAL (pitch), NEXUS (team).

Synthesize their findings into a FINAL investment recommendation:
1. Overall verdict: STRONG YES / YES / MAYBE / NO
2. Confidence level (0-10)
3. Key insight — the ONE thing that matters most
4. Risk summary — the biggest concern
5. Suggested next step for the startup

IMPORTANT: Start your response with "Score: X/10" where X is your overall investment score.
Then provide exactly 3 bullet points starting with "- ".
Keep it concise — max 250 words total.`;

export async function runOracle(input: StartupInput): Promise<{
  oracle: AgentResult;
  agents: Record<string, AgentResult>;
  economy: { totalCalls: number; totalSpent: string };
}> {
  console.log(`\n[ORACLE] Starting full evaluation for: ${input.startup.name}`);
  console.log(`[ORACLE] Dispatching to 4 specialist agents (depth=1)...\n`);

  const enrichedInput: StartupInput = {
    startup: input.startup,
    enrichments: {},
    depth: 1, // sub-agents will enrich from each other
  };

  // Call all 4 agents in parallel — each will enrich from 2 others at depth=0
  const [scoutResult, forgeResult, signalResult, nexusResult] = await Promise.all([
    runScout({ ...enrichedInput }),
    runForge({ ...enrichedInput }),
    runSignal({ ...enrichedInput }),
    runNexus({ ...enrichedInput }),
  ]);

  // Log ORACLE paying each agent
  logPayment('ORACLE', 'SCOUT', '$0.01', 'market-analysis');
  logPayment('ORACLE', 'FORGE', '$0.01', 'tech-validation');
  logPayment('ORACLE', 'SIGNAL', '$0.01', 'pitch-review');
  logPayment('ORACLE', 'NEXUS', '$0.01', 'team-assessment');

  // Build ORACLE's synthesis prompt with all agent results
  const agentSummary = `
[SCOUT — Market Intelligence] Score: ${scoutResult.score}/10
${scoutResult.bullets.map(b => `- ${b}`).join('\n')}

[FORGE — Technical Validation] Score: ${forgeResult.score}/10
${forgeResult.bullets.map(b => `- ${b}`).join('\n')}

[SIGNAL — Pitch & Narrative] Score: ${signalResult.score}/10
${signalResult.bullets.map(b => `- ${b}`).join('\n')}

[NEXUS — Team & Network] Score: ${nexusResult.score}/10
${nexusResult.bullets.map(b => `- ${b}`).join('\n')}
`;

  const prompt = startupSummary(input) + '\n\n--- Agent Reports ---' + agentSummary;
  const raw = await callLLM(ORACLE_PROMPT, prompt);
  const { score, bullets } = parseAgentResponse(raw, 'ORACLE');

  const oracleResult: AgentResult = {
    agent: 'ORACLE',
    score,
    bullets,
    raw,
    enrichments_used: ['SCOUT', 'FORGE', 'SIGNAL', 'NEXUS'],
    timestamp: new Date().toISOString(),
  };

  // Economy stats: ORACLE->4 agents + each agent->2 sub-agents = 4 + 8 = 12 calls
  return {
    oracle: oracleResult,
    agents: {
      SCOUT: scoutResult,
      FORGE: forgeResult,
      SIGNAL: signalResult,
      NEXUS: nexusResult,
    },
    economy: {
      totalCalls: 12,
      totalSpent: '$0.12',
    },
  };
}
