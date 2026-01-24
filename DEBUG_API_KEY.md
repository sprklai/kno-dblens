# API Key Persistence Debugging Guide

## IMPORTANT: Where to See Console Logs

**Frontend logs (JavaScript) appear in the Tauri app's DevTools, NOT in the terminal!**

### How to Open DevTools:

1. Run `pnpm tauri dev`
2. When the app window opens, **right-click anywhere in the app** → Select "Inspect Element" or "Inspect"
3. OR press `F12` or `Ctrl+Shift+I` (Linux/Windows) / `Cmd+Option+I` (Mac)
4. Go to the **Console** tab

Terminal logs show Rust backend only. JavaScript logs (including `[SecureStorage]` and `[LLMStore]`) are in DevTools.

---

## Testing Flow

### Step 1: Clear Old Vault (CRITICAL - only do once)

The encryption changed, so old vaults won't work. Run:

```bash
rm -rf ~/.local/share/dev.zapstudio.local-ts/secrets.hold
rm -rf ~/.local/share/dev.zapstudio.local-ts/salt.txt
```

### Step 2: Start App and Watch Logs

```bash
pnpm tauri dev
```

**In the DevTools Console, you should see:**

```
[SecureStorage] Starting eager initialization...
[SecureStorage] Initializing Stronghold at: /home/rakesh/.local/share/dev.zapstudio.local-ts/secrets.hold
[SecureStorage] Stronghold loaded successfully
[SecureStorage] Client created successfully
[SecureStorage] New client saved to vault
```

**Then during app initialization:**

```
[LLMStore] Starting initialization...
[LLMStore] Model from backend: <some model>
[LLMStore] Attempting to retrieve API key from Stronghold...
[LLMStore] API key not found or retrieval failed: Error: Key not found: api_key:vercel-ai-gateway
[LLMStore] Setting config with apiKey length: 0
[LLMStore] Initialization complete
```

This is normal for a fresh vault - no key exists yet.

### Step 3: Save an API Key

1. Open Settings Dialog in the app
2. In DevTools Console, look for:

   ```
   [SettingsDialog] Dialog opened. llmConfig: {api_key: "", model: "..."}
   [SettingsDialog] API key value: <empty>
   ```

3. Enter a test API key (e.g., `test-key-123`)
4. Click **Save**
5. Watch Console for:
   ```
   [SecureStorage] Setting secret: api_key:vercel-ai-gateway
   [SecureStorage] Record inserted: api_key:vercel-ai-gateway
   [SecureStorage] Metadata updated: api_key:vercel-ai-gateway
   [SecureStorage] Vault saved successfully after setting: api_key:vercel-ai-gateway
   ```

### Step 4: Verify Immediately (Before Restart)

Close and reopen Settings Dialog. In Console:

```
[SettingsDialog] Dialog opened. llmConfig: {api_key: "test-key-123", model: "..."}
[SettingsDialog] API key value: <12 chars>
```

The API key should show in the input field.

### Step 5: Verify After App Restart

1. Close the app completely (Ctrl+C in terminal)
2. Run `pnpm tauri dev` again
3. Open DevTools Console IMMEDIATELY
4. Look for:

   ```
   [SecureStorage] Starting eager initialization...
   [SecureStorage] Initializing Stronghold at: ...
   [SecureStorage] Stronghold loaded successfully
   [SecureStorage] Client loaded successfully  ← Should say "loaded", not "created"
   ```

5. Then:

   ```
   [LLMStore] Starting initialization...
   [LLMStore] Attempting to retrieve API key from Stronghold...
   [SecureStorage] Getting secret: api_key:vercel-ai-gateway
   [SecureStorage] Secret retrieved successfully: api_key:vercel-ai-gateway
   [LLMStore] API key retrieved successfully, length: 12
   [LLMStore] Setting config with apiKey length: 12
   ```

6. Open Settings Dialog:
   ```
   [SettingsDialog] Dialog opened. llmConfig: {api_key: "test-key-123", ...}
   [SettingsDialog] API key value: <12 chars>
   ```

**The API key should be visible in the input field!**

---

## Troubleshooting

### If you don't see `[SecureStorage]` logs at all:

- ✗ You're looking at the terminal (backend logs only)
- ✓ Open DevTools in the app window (F12)

### If you see "Client created successfully" on EVERY restart:

- The vault isn't persisting
- Check file permissions: `ls -la ~/.local/share/dev.zapstudio.local-ts/`
- Verify salt.txt and secrets.hold exist and are writable

### If you see "Key not found" on restart:

- The key wasn't saved correctly
- Check that you saw "Vault saved successfully" when saving
- Try saving again and check logs

### If the UI shows empty but logs show key retrieved:

- React state sync issue
- Check `[SettingsDialog] API key value:` log
- Check `llmConfig` object in the log

### Verify vault contents:

```bash
ls -lh ~/.local/share/dev.zapstudio.local-ts/secrets.hold
# Should show file size > 0 bytes
```

---

## What Changed

The fix aligns the implementation with your working reference:

1. **Backend (lib.rs)**: Changed from `Builder::new()` to `Builder::with_argon2(&salt_path)`
   - Creates persistent salt file for consistent encryption
   - Uses Argon2 password hashing (industry standard)

2. **Frontend (secure-storage.ts)**:
   - Added `await stronghold.save()` after creating new client
   - Added eager initialization on module import
   - Enhanced logging throughout

3. **Result**: Vault uses consistent encryption between app restarts
