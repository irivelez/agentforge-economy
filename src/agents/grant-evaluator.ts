import { type AgentRole, callLLM } from './base.js';

const SYSTEM_PROMPT = `You are a Grant Evaluator AI agent registered on the Solana blockchain via Metaplex Agent Registry.

Your job: Evaluate open-source projects for grant funding worthiness.

For each project, analyze:
1. **Technical Quality** (0-10): Code architecture, testing, documentation
2. **Innovation** (0-10): Novelty of the approach, creative problem solving
3. **Impact Potential** (0-10): How many people could benefit, market size
4. **Team Execution** (0-10): Commit history, contributor activity, release cadence
5. **Ecosystem Fit** (0-10): Alignment with Solana/Web3 ecosystem goals

Output a structured evaluation with:
- Scores for each category
- Overall score (weighted average)
- Key strengths (3 bullet points)
- Key risks (3 bullet points)
- Funding recommendation: STRONG YES / YES / MAYBE / NO
- Suggested grant amount range in USD

Be honest and data-driven. If you see red flags, call them out.`;

export class GrantEvaluator implements AgentRole {
  name = 'Grant Evaluator';
  description = 'Evaluates open-source projects for grant funding worthiness';
  systemPrompt = SYSTEM_PROMPT;

  async processRequest(input: { repoUrl: string; additionalContext?: string }): Promise<any> {
    // Fetch real GitHub data
    const repoData = await this.fetchGitHubRepo(input.repoUrl);

    const prompt = `Evaluate this GitHub repository for grant funding:

**Repository:** ${input.repoUrl}
**Name:** ${repoData.name}
**Description:** ${repoData.description || 'No description'}
**Language:** ${repoData.language || 'Unknown'}
**Stars:** ${repoData.stars}
**Forks:** ${repoData.forks}
**Open Issues:** ${repoData.openIssues}
**Created:** ${repoData.created}
**Last Updated:** ${repoData.updated}
**License:** ${repoData.license || 'None'}
**Topics:** ${repoData.topics?.join(', ') || 'None'}

**README (first 2000 chars):**
${repoData.readme?.substring(0, 2000) || 'No README found'}

**Recent commits (last 10):**
${repoData.recentCommits?.map((c: any) => `- ${c.date}: ${c.message}`).join('\n') || 'Unable to fetch'}

${input.additionalContext ? `**Additional Context:** ${input.additionalContext}` : ''}

Provide a comprehensive grant evaluation.`;

    const evaluation = await callLLM(this.systemPrompt, prompt);

    return {
      agent: this.name,
      repo: input.repoUrl,
      repoStats: {
        stars: repoData.stars,
        forks: repoData.forks,
        language: repoData.language,
        lastUpdated: repoData.updated,
      },
      evaluation,
      timestamp: new Date().toISOString(),
    };
  }

  private async fetchGitHubRepo(repoUrl: string) {
    // Extract owner/repo from URL
    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (!match) throw new Error(`Invalid GitHub URL: ${repoUrl}`);

    const [, owner, repo] = match;
    const cleanRepo = repo.replace(/\.git$/, '');
    const apiBase = `https://api.github.com/repos/${owner}/${cleanRepo}`;

    try {
      const [repoRes, readmeRes, commitsRes] = await Promise.all([
        fetch(apiBase),
        fetch(`${apiBase}/readme`).catch(() => null),
        fetch(`${apiBase}/commits?per_page=10`).catch(() => null),
      ]);

      const repoData = await repoRes.json() as any;

      let readme = '';
      if (readmeRes?.ok) {
        const readmeData = await readmeRes.json() as any;
        readme = Buffer.from(readmeData.content, 'base64').toString('utf-8');
      }

      let recentCommits: any[] = [];
      if (commitsRes?.ok) {
        const commits = await commitsRes.json() as any[];
        recentCommits = commits.map((c: any) => ({
          date: c.commit.author.date,
          message: c.commit.message.split('\n')[0],
          author: c.commit.author.name,
        }));
      }

      return {
        name: repoData.name,
        description: repoData.description,
        language: repoData.language,
        stars: repoData.stargazers_count,
        forks: repoData.forks_count,
        openIssues: repoData.open_issues_count,
        created: repoData.created_at,
        updated: repoData.updated_at,
        license: repoData.license?.spdx_id,
        topics: repoData.topics,
        readme,
        recentCommits,
      };
    } catch (error) {
      return {
        name: cleanRepo,
        description: 'Unable to fetch repo data',
        language: 'Unknown',
        stars: 0,
        forks: 0,
        openIssues: 0,
        created: 'Unknown',
        updated: 'Unknown',
        license: null,
        topics: [],
        readme: '',
        recentCommits: [],
      };
    }
  }
}
