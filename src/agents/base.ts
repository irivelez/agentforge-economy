import OpenAI from 'openai';
import { config } from '../config.js';

const llm = new OpenAI({
  apiKey: config.llm.apiKey,
  baseURL: config.llm.baseUrl,
});

export interface AgentRole {
  name: string;
  description: string;
  systemPrompt: string;
  processRequest(input: any): Promise<any>;
}

export async function callLLM(systemPrompt: string, userMessage: string): Promise<string> {
  const response = await llm.chat.completions.create({
    model: config.llm.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    max_tokens: 2000,
  });

  return response.choices[0]?.message?.content || 'No response generated.';
}
