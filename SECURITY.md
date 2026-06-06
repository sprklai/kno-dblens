# Security Policy

## Supported Versions

| Version | Supported          |
|---------|--------------------|
| 0.1.x   | Yes                |
| < 0.1   | No                 |

## Reporting a Vulnerability

**Do not open a public issue for security vulnerabilities.**

Instead, please email **security@kno.app** (or use GitHub's private
vulnerability reporting under the **Security** tab) with:

1. A description of the vulnerability
2. Steps to reproduce
3. Potential impact assessment
4. Any suggested fixes (optional)

## Response Timeline

- **Acknowledgment**: Within 48 hours
- **Initial assessment**: Within 7 days
- **Fix timeline**: Within 90 days of confirmed report
- **Public disclosure**: After fix is released, coordinated with reporter

## What Qualifies as a Security Issue

- Authentication or authorization bypass in the Tauri IPC layer
- SQL injection or other injection attacks in a database provider
- Credential exposure (leakage from the OS keyring, key material in logs)
- Cross-site scripting (XSS) in the web frontend
- Local file system escape from a sandboxed read-only context
- Privilege escalation via the SSH tunnel
- Denial of service via crafted input (oversized schemas, malicious DDL)
- Bundler / updater integrity issues

## What Does NOT Qualify

- Bugs that do not have a security impact
- Feature requests
- Issues requiring physical access to the machine
- Vulnerabilities in third-party dependencies that are already patched
  upstream (please report those upstream and link the advisory here)

## Security Best Practices Built Into Kno

- **Local-first**: schema metadata, explanations, and annotations stay on
  your machine by default
- **OS keyring** for credentials — never plain text on disk
- **Read-only** by design for connected databases (no DDL/DML is ever sent)
- **No telemetry** — Kno does not phone home
- **Zeroize** for sensitive data in memory
- **SSH tunnel credentials** are loaded from the keyring on demand and
  deleted from the keyring when the workspace is removed
- **Tauri CSP** is locked down in `src-tauri/tauri.conf.json`
- **Vercel AI Gateway** keys are stored in the OS keyring (Stronghold) by
  default, not in plaintext config

If you find a way to bypass any of these, please report it.
