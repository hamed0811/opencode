# Local agent and model discovery

The Windows Companion performs a read-only inventory when it starts or when the user runs a scan.

## What it checks

- Coding-agent CLIs available in `PATH`: OpenCode, Claude Code, Codex CLI, Gemini CLI, Aider, Goose, Cline, Qwen Code, and Kimi CLI.
- Developer tools: Git, Node.js, Python, Docker, VS Code, and Cursor.
- Local model endpoints: Ollama (`127.0.0.1:11434`), LM Studio (`127.0.0.1:1234`), vLLM (`127.0.0.1:8000`), and OmniRoute (`127.0.0.1:20128`).
- OpenCode model catalog and provider-authentication names through `opencode models` and `opencode auth list --format json`.

## Security boundaries

- Discovery does not read API-key values, credential files, project files, or environment-variable values.
- The OpenCode auth command is reduced to provider names before data reaches the UI.
- Local HTTP checks target loopback addresses only. No cloud provider is contacted.
- Discovery does not log in, enable a provider, change a model, or send a prompt.
- A provider is shown as connected only when its local model endpoint responds. A saved OpenCode auth entry is shown separately from endpoint health.

## OpenCode execution on Windows

NPM installs commonly expose a `.cmd` shim. The runner resolves the executable with `where.exe`. When it finds a command shim, it invokes it through a constant PowerShell command and passes the prompt and model through environment variables. This avoids putting user text into a shell command string.

Provider environment variables are inherited by the OpenCode child process so existing OpenCode authentication continues to work. The app does not print those values.

## Validation

Run:

```powershell
npm run check
```

This checks JavaScript syntax for the Electron main process, preload bridge, discovery module, OpenCode runner, and browser scripts.
