# Quasimodo

Quasimodo is a browser editor for live camera filters and a JavaScript ESM engine for WebRTC apps. Keep changes focused on the requested behavior.

## Code and tests

- Organize code under `src/features/` and mirror the relevant paths under `test/features/`. Keep app composition in `src/app/`.
- Keep the camera engine independent of React. The editor and integration examples use the public `quasimodo` entry point. Preserve Git-based installation with pnpm and compatibility with exported v1 JSON presets.
- Prefer CLI tooling for scaffolding and copying existing files. Preserve provenance and license notices when reusing external code or assets.
- Run `pnpm test` and `pnpm build` for code changes. Run `pnpm test:browser` for changes to the editor, rendering, or WebRTC. Report the browser builds tested, including any checks run in installed Safari, Firefox, or Chrome.

## Documentation

- Keep `README.md` focused on running the studio, editing and exporting presets, and embedding the engine.
- Retain the template’s community files and their README links. Keep template wording where it still applies and update project-specific placeholders and commands.
- Treat the VS Code file exclusions as an editor preference. The six community files listed in `.vscode/settings.json` remain part of the repository.
