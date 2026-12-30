# Releasing GetFound

The repository currently ships a committed `dist/` and every install path points at the GitHub tarball (`https://github.com/adhyAI/GetFound/tarball/main`). That is a stopgap until the package is on npm. Do the steps in this order; each one is safe to stop after.

1. **Green locally.** `pnpm i && npx tsc --noEmit && pnpm test && pnpm build`. Run `pnpm test:live` (or `getfound doctor --engines`) against a signed-in profile and paste the matrix into the release notes. `claude plugin validate plugin` and `claude plugin validate .` must pass.
2. **Versions.** `package.json`, `plugin/.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` carry the same version; `src/cli.ts` and `src/mcp-server.ts` print it. Tag `vX.Y.Z`.
3. **Publish to npm** (`npm publish`, package name `getfound`; if the name is taken, use the scoped name and update every reference below).
4. **Switch the plugin's MCP command** in `plugin/.claude-plugin/plugin.json` from `npx -y -p <tarball> getfound-mcp` to `npx -y getfound getfound-mcp` (or the scoped name). Bump the plugin version and validate again.
5. **Switch the docs**: README quickstart and "Four ways to run it", `CLAUDE.md` step 1, `plugin/skills/aeo-setup/SKILL.md` and `.claude/skills/aeo-setup/SKILL.md` step 1, and the Claude Desktop snippet, from the tarball URL to `npm i -g getfound` / `npx -y getfound`.
6. **Verify on a clean machine** (or a fresh user profile): `npm i -g getfound`, `getfound start https://<some-site>`, `/plugin marketplace add adhyAI/GetFound`, `/plugin install getfound`, `/aeo` and `/gtm` respond, MCP tools list.
7. **Only then** remove `dist/` from the repository (`git rm -r --cached dist && echo dist/ >> .gitignore`) and commit. Until step 6 passes, installs from GitHub still need the committed build.

Rollback at any step is a `git revert` of that step's commit; database migrations are additive, so older code reads newer databases.
