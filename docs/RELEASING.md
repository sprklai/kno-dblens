# Releasing Kno

This guide covers the release process for Kno, including version management, code signing, and GitHub Actions automation.

## Quick Start

```bash
# Check current version status
./scripts/release.sh status

# Create a patch release (0.0.1 → 0.0.2)
./scripts/release.sh patch

# Create a minor release (0.0.2 → 0.1.0)
./scripts/release.sh minor

# Create a major release (0.1.0 → 1.0.0)
./scripts/release.sh major
```

## How It Works

1. **Version Sync**: The script updates version in all three files:
   - `package.json` (frontend)
   - `src-tauri/Cargo.toml` (Rust backend)
   - `src-tauri/tauri.conf.json` (Tauri app bundle)

2. **Changelog**: Automatically includes all commits since the last tag

3. **Git Operations**: Creates a release commit and tag (`app-v0.0.2`)

4. **CI Trigger**: Pushes to `release` branch, triggering GitHub Actions

5. **Build**: GitHub Actions builds for all platforms:
   - macOS (universal binary - ARM64 + Intel)
   - Windows (x64)
   - Linux (x64)

6. **Release**: Creates a draft GitHub release with all artifacts

## Release Artifacts

| Platform | Files |
|----------|-------|
| macOS | `Kno_x.x.x_universal.dmg` (signed & notarized if configured) |
| Windows | `Kno_x.x.x_x64-setup.exe`, `Kno_x.x.x_x64_en-US.msi` |
| Linux | `kno_x.x.x_amd64.deb`, `kno_x.x.x_amd64.AppImage` |

## Release Commands Reference

| Command | Description | Example |
|---------|-------------|---------|
| `patch` | Bug fix release | `0.0.1` → `0.0.2` |
| `minor` | New feature release | `0.0.2` → `0.1.0` |
| `major` | Breaking changes | `0.1.0` → `1.0.0` |
| `set <version>` | Set specific version | `set 1.2.3` |
| `sync` | Sync all files to package.json version | - |
| `status` | Show version status | - |

## Semantic Versioning

We follow [SemVer](https://semver.org/):

- **MAJOR**: Incompatible API changes
- **MINOR**: New functionality (backward-compatible)
- **PATCH**: Bug fixes (backward-compatible)

## Troubleshooting

### Build Fails on macOS

Ensure code signing secrets are configured. See [Code Signing Setup](#code-signing-setup).

### Version Mismatch

```bash
./scripts/release.sh status  # Check current versions
./scripts/release.sh sync    # Sync to package.json version
```

### Workflow Not Triggered

The workflow triggers on push to `release` branch. If you're on a different branch:

```bash
git push origin main:release
```

---

## Code Signing Setup

> **Note for maintainers**: Detailed step-by-step setup for the original
> maintainer's Apple Developer account is kept locally in
> `no_commit/apple-signing-setup.md` (gitignored). The general-purpose
> instructions below apply to any maintainer or fork.

### macOS (Required for Distribution)

macOS apps must be signed and notarized to avoid Gatekeeper warnings.

#### Prerequisites

- Apple Developer Program membership
- Developer ID Application certificate (any team — update `signingIdentity` in
  `src-tauri/tauri.conf.json` to your own)

#### Configure `tauri.conf.json`

The `bundle.macOS` and `bundle.iOS` sections of `src-tauri/tauri.conf.json`
ship with the original maintainer's signing identity. **If you fork or take
over maintenance, replace these with your own values**:

```json
"macOS": {
  "signingIdentity": "Developer ID Application: <YOUR NAME> (<YOUR TEAM ID>)",
  "entitlements": "./entitlements.plist",
  "minimumSystemVersion": "11.0",
  "providerShortName": "<YOUR TEAM ID>",
  "hardenedRuntime": true
}
```

```json
"iOS": {
  "developmentTeam": "<YOUR TEAM ID>",
  "minimumSystemVersion": "13.0"
}
```

#### Export Certificate from Keychain

1. Open **Keychain Access** on macOS
2. Search for "Developer ID Application"
3. Right-click the certificate → **Export**
4. Save as `.p12` file (set a password when prompted)
5. Convert to base64:
   ```bash
   base64 -i DeveloperIDApplication.p12 | pbcopy
   ```

#### Create App-Specific Password

1. Go to [appleid.apple.com](https://appleid.apple.com)
2. Sign in → **Sign-In and Security** → **App-Specific Passwords**
3. Click **+** to generate a new password
4. Name it "GitHub Actions - Kno"
5. Copy the generated password

#### Configure GitHub Secrets

Navigate to: **Repository Settings → Secrets and variables → Actions → New repository secret**

| Secret | Value |
|--------|-------|
| `APPLE_CERTIFICATE` | Base64-encoded .p12 file (from step 5 above) |
| `APPLE_CERTIFICATE_PASSWORD` | Password you set when exporting the .p12 |
| `APPLE_SIGNING_IDENTITY` | Your `Developer ID Application: <NAME> (<TEAM>)` string |
| `APPLE_ID` | Your Apple ID email address |
| `APPLE_PASSWORD` | App-specific password (from above) |
| `APPLE_TEAM_ID` | Your Apple Developer Team ID |

### Windows (Optional)

Windows code signing reduces SmartScreen warnings. Without it, users see a warning but can proceed.

To add Windows signing, you'll need:
- Code signing certificate from a CA (DigiCert, Sectigo, etc.)
- EV certificate recommended for immediate SmartScreen trust

---

## GitHub Actions Workflow

The workflow is defined in `.github/workflows/publish.yml`:

```
Push to release branch
        │
        ▼
┌───────────────────┐
│  Build Matrix     │
│  ├─ macOS         │
│  ├─ Windows       │
│  └─ Linux         │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  Code Signing     │
│  (macOS only)     │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  Notarization     │
│  (macOS only)     │
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  Create Release   │
│  (Draft)          │
└───────────────────┘
```

### Manual Trigger

You can also trigger builds manually:
1. Go to **Actions** → **publish**
2. Click **Run workflow**
3. Select branch and click **Run workflow**

---

## Version Files

Versions must be synchronized across three files:

| File | Location | Purpose |
|------|----------|---------|
| `package.json` | Root | npm/pnpm, frontend version |
| `Cargo.toml` | `src-tauri/` | Rust crate version |
| `tauri.conf.json` | `src-tauri/` | App bundle version (shown in About dialog) |

The `tauri-action` uses the version from `tauri.conf.json` for release naming.
