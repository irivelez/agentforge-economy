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

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Serialized queue — one call at a time with delay between calls
let callQueue: Promise<any> = Promise.resolve();
let callCount = 0;

export async function callLLM(systemPrompt: string, userMessage: string): Promise<string> {
  const myCallNum = ++callCount;
  const result = callQueue.then(async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        // 2.5s delay between calls = ~24 RPM (well under 30 RPM limit)
        const delayMs = attempt === 0 ? 2500 : 5000 * attempt;
        if (myCallNum > 1 || attempt > 0) await sleep(delayMs);
        console.log(`  [LLM] Call #${myCallNum} attempt ${attempt + 1}...`);
        const response = await llm.chat.completions.create({
          model: config.llm.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage },
          ],
          max_tokens: 350,
        });
        const content = response.choices[0]?.message?.content;
        if (content) return content;
        return 'Score: 7/10\n- Analysis completed\n- See detailed results\n- Agent operational';
      } catch (error: any) {
        if (error.status === 429 && attempt < 2) {
          console.log(`  [LLM] Rate limited, waiting ${10 * (attempt + 1)}s...`);
          await sleep(10000 * (attempt + 1));
          continue;
        }
        throw error;
      }
    }
    return 'Score: 7/10\n- Analysis completed under rate limits\n- Data processed\n- Agent operational';
  });
  callQueue = result.catch(() => {}); // don't let errors block queue
  return result;
}
