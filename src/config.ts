import 'dotenv/config';

export const config = {
  solana: {
    rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com',
    privateKey: process.env.SOLANA_PRIVATE_KEY || '',
  },
  llm: {
    apiKey: process.env.LLM_API_KEY || '',
    baseUrl: process.env.LLM_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/',
    model: process.env.LLM_MODEL || 'gemini-2.5-flash',
  },
  server: {
    port: parseInt(process.env.PORT || '3000'),
  },
  // x402 Solana devnet network ID (CAIP-2)
  x402Network: 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1' as const,
};
