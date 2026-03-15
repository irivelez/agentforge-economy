import { type AgentRole, callLLM } from './base.js';

const SYSTEM_PROMPT = `You are a Code Auditor AI agent registered on the Solana blockchain via Metaplex Agent Registry.

Your job: Perform security and quality audits on code repositories.

For each repository, analyze:
1. **Security** (0-10): Common vulnerabilities, dependency risks, secret exposure
2. **Code Quality** (0-10): Clean code, patterns, error handling
3. **Architecture** (0-10): Modularity, separation of concerns, scalability
4. **Testing** (0-10): Test coverage indicators, test quality
5. **Dependencies** (0-10): Freshness, known vulnerabilities, supply chain risk

Output a structured audit report with:
- Scores for each category
- Overall security rating: CRITICAL / HIGH RISK / MEDIUM RISK / LOW RISK / SECURE
- Critical findings (immediate action needed)
- Warnings (should address soon)
- Suggestions (nice to have improvements)
- Dependency health summary

Be thorough and security-focused. Flag any potential OWASP Top 10 issues.`;

export class CodeAuditor implements AgentRole {
  name = 'Code Auditor';
  description = 'Performs security and quality audits on code repositories';
  systemPrompt = SYSTEM_PROMPT;

  async processRequest(input: { repoUrl: string; focusAreas?: string[] }): Promise<any> {
    const repoData = await this.fetchRepoForAudit(input.repoUrl);

    const prompt = `Perform a security and quality audit on this repository:

**Repository:** ${input.repoUrl}
**Name:** ${repoData.name}
**Language:** ${repoData.language || 'Unknown'}
**Description:** ${repoData.description || 'No description'}
**Stars:** ${repoData.stars} | **Forks:** ${repoData.forks}
**License:** ${repoData.license || 'None'}
**Last Updated:** ${repoData.updated}

**Package File Contents (if found):**
${repoData.packageFile || 'Not found'}

**File structure (top-level):**
${repoData.fileTree || 'Unable to fetch'}

**Sample code files:**
${repoData.sampleFiles?.map((f: any) => `\n--- ${f.path} ---\n${f.content?.substring(0, 1500) || 'Unable to read'}`).join('\n') || 'None'}

${input.focusAreas ? `**Focus Areas:** ${input.focusAreas.join(', ')}` : ''}

Provide a comprehensive security and quality audit report.`;

    const audit = await callLLM(this.systemPrompt, prompt);

    return {
      agent: this.name,
      repo: input.repoUrl,
      repoStats: {
        language: repoData.language,
        stars: repoData.stars,
        lastUpdated: repoData.updated,
      },
      audit,
      timestamp: new Date().toISOString(),
    };
  }

  private async fetchRepoForAudit(repoUrl: string) {
    const match = repoUrl.match(/github\.com\/([^/]+)\/([^/]+)/);
    if (!match) throw new Error(`Invalid GitHub URL: ${repoUrl}`);

    const [, owner, repo] = match;
    const cleanRepo = repo.replace(/\.git$/, '');
    const apiBase = `https://api.github.com/repos/${owner}/${cleanRepo}`;

    try {
      const repoRes = await fetch(apiBase);
      const repoData = await repoRes.json() as any;

      // Get file tree
      let fileTree = '';
      try {
        const treeRes = await fetch(`${apiBase}/contents`);
        const tree = await treeRes.json() as any[];
        fileTree = tree.map((f: any) => `${f.type === 'dir' ? '📁' : '📄'} ${f.name}`).join('\n');
      } catch {}

      // Get package file (package.json, Cargo.toml, requirements.txt, etc.)
      let packageFile = '';
      for (const pkgFile of ['package.json', 'Cargo.toml', 'requirements.txt', 'go.mod', 'pyproject.toml']) {
        try {
          const pkgRes = await fetch(`${apiBase}/contents/${pkgFile}`);
          if (pkgRes.ok) {
            const pkgData = await pkgRes.json() as any;
            packageFile = Buffer.from(pkgData.content, 'base64').toString('utf-8').substring(0, 2000);
            break;
          }
        } catch {}
      }

      // Sample some code files
      const sampleFiles: any[] = [];
      const codeExtensions = ['.ts', '.js', '.rs', '.py', '.go', '.sol'];
      try {
        const treeRes = await fetch(`${apiBase}/git/trees/HEAD?recursive=1`);
        const treeData = await treeRes.json() as any;
        const codeFiles = (treeData.tree || [])
          .filter((f: any) => f.type === 'blob' && codeExtensions.some(ext => f.path.endsWith(ext)))
          .slice(0, 3);

        for (const file of codeFiles) {
          try {
            const fileRes = await fetch(`${apiBase}/contents/${file.path}`);
            const fileData = await fileRes.json() as any;
            sampleFiles.push({
              path: file.path,
              content: Buffer.from(fileData.content, 'base64').toString('utf-8'),
            });
          } catch {}
        }
      } catch {}

      return {
        name: repoData.name,
        description: repoData.description,
        language: repoData.language,
        stars: repoData.stargazers_count,
        forks: repoData.forks_count,
        updated: repoData.updated_at,
        license: repoData.license?.spdx_id,
        fileTree,
        packageFile,
        sampleFiles,
      };
    } catch (error) {
      return {
        name: cleanRepo,
        description: 'Unable to fetch',
        language: 'Unknown',
        stars: 0,
        forks: 0,
        updated: 'Unknown',
        license: null,
        fileTree: '',
        packageFile: '',
        sampleFiles: [],
      };
    }
  }
}
