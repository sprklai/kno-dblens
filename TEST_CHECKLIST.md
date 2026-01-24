# API Key Persistence Test Checklist

## CRITICAL: Before Testing

**Delete old vault files** (only needed ONCE):

```bash
rm -rf ~/.local/share/dev.zapstudio.local-ts/secrets.hold
rm -rf ~/.local/share/dev.zapstudio.local-ts/salt.txt
```

## Test Procedure

### Step 1: Start App and Check Console

```bash
pnpm tauri dev
```

**Open DevTools (F12) in the app window IMMEDIATELY**

Go to the **Console** tab. You should see these logs in order:

#### Expected Logs on Startup:

```
[SecureStorage] Module loaded. window type: object
=== [SecureStorage] STARTING EAGER INITIALIZATION ===
[SecureStorage] Initializing Stronghold at: /home/rakesh/.local/share/dev.zapstudio.local-ts/secrets.hold
[SecureStorage] Stronghold loaded successfully
[SecureStorage] Client created successfully
[SecureStorage] New client saved to vault
=== [SecureStorage] EAGER INITIALIZATION COMPLETED ✓ ===

=== [StoreInitializer] Starting initialization ===
[StoreInitializer] Initializing settings...
[StoreInitializer] Settings initialized ✓
[StoreInitializer] Initializing theme...
[StoreInitializer] Theme initialized ✓
[StoreInitializer] Initializing LLM store...

[LLMStore] Starting initialization...
[LLMStore] Model from backend: <some-model-name>
[LLMStore] Attempting to retrieve API key from Stronghold...
[SecureStorage] Getting secret: api_key:vercel-ai-gateway
[SecureStorage] Failed to get secret api_key:vercel-ai-gateway: Error: Key not found...
[LLMStore] API key not found or retrieval failed: Error: Key not found...
[LLMStore] Setting config with apiKey length: 0
[LLMStore] About to call set() with config: {api_key: "", model: "..."}
[LLMStore] State after set(): {config: {api_key: "", model: "..."}, isLoading: false}
[LLMStore] Initialization complete

[StoreInitializer] LLM store initialized ✓
[StoreInitializer] All stores initialized successfully ✓
[StoreInitializer] Splash screen closed
```

**✓ If you see ALL these logs, the initialization is working correctly**

**✗ If you DON'T see these logs:**

- You're looking at the terminal instead of DevTools in the app window
- Open the app, press F12, go to Console tab
- Look for logs starting with `[SecureStorage]` and `[StoreInitializer]`

---

### Step 2: Open Settings Dialog

Click the settings button in your app.

#### Expected Logs:

```
[SettingsDialog] Dialog opened
[SettingsDialog] isLoading: false
[SettingsDialog] llmConfig: {api_key: "", model: "..."}
[SettingsDialog] API key value: <empty>
```

**✓ If you see `llmConfig: {api_key: "", model: "..."}` - the store is properly initialized**

**✗ If you see `llmConfig: null`:**

- The store didn't initialize
- Check Step 1 logs - did you see `[LLMStore] Initialization complete`?
- If not, there's an error during initialization

---

### Step 3: Save an API Key

1. Enter a test API key: `test-key-abc123`
2. Click **Save** button

#### Expected Logs:

```
[SecureStorage] Setting secret: api_key:vercel-ai-gateway
[SecureStorage] Record inserted: api_key:vercel-ai-gateway
[SecureStorage] Metadata updated: api_key:vercel-ai-gateway
[SecureStorage] Vault saved successfully after setting: api_key:vercel-ai-gateway
```

You should also see a toast notification: "API key saved successfully"

**✓ If you see "Vault saved successfully" - the key was saved to disk**

**✗ If you don't see "Vault saved successfully":**

- The save failed
- Check console for errors in red
- Verify vault directory exists: `ls -la ~/.local/share/dev.zapstudio.local-ts/`

---

### Step 4: Verify Before Restart

Close the Settings Dialog and reopen it (don't restart the app yet).

#### Expected Logs:

```
[SettingsDialog] Dialog opened
[SettingsDialog] isLoading: false
[SettingsDialog] llmConfig: {api_key: "test-key-abc123", model: "..."}
[SettingsDialog] API key value: <14 chars>
```

**✓ The API key should be visible in the input field**

---

### Step 5: Restart App (CRITICAL TEST)

1. Close the app completely (Ctrl+C in terminal)
2. Start it again: `pnpm tauri dev`
3. Open DevTools (F12) IMMEDIATELY

#### Expected Logs on Second Startup:

```
[SecureStorage] Module loaded. window type: object
=== [SecureStorage] STARTING EAGER INITIALIZATION ===
[SecureStorage] Initializing Stronghold at: /home/rakesh/.local/share/dev.zapstudio.local-ts/secrets.hold
[SecureStorage] Stronghold loaded successfully
[SecureStorage] Client loaded successfully  ← IMPORTANT: Should say "loaded", not "created"
=== [SecureStorage] EAGER INITIALIZATION COMPLETED ✓ ===

=== [StoreInitializer] Starting initialization ===
...
[LLMStore] Starting initialization...
[LLMStore] Model from backend: <model>
[LLMStore] Attempting to retrieve API key from Stronghold...
[SecureStorage] Getting secret: api_key:vercel-ai-gateway
[SecureStorage] Secret retrieved successfully: api_key:vercel-ai-gateway  ← KEY RETRIEVED!
[LLMStore] API key retrieved successfully, length: 14
[LLMStore] Setting config with apiKey length: 14
[LLMStore] About to call set() with config: {api_key: "test-key-abc123", model: "..."}
[LLMStore] State after set(): {config: {api_key: "test-key-abc123", ...}, isLoading: false}
[LLMStore] Initialization complete
```

**✓ KEY SUCCESS INDICATORS:**

- `[SecureStorage] Client loaded successfully` (not "created")
- `[SecureStorage] Secret retrieved successfully`
- `[LLMStore] API key retrieved successfully, length: 14`

4. Open Settings Dialog

#### Expected Logs:

```
[SettingsDialog] Dialog opened
[SettingsDialog] isLoading: false
[SettingsDialog] llmConfig: {api_key: "test-key-abc123", model: "..."}
[SettingsDialog] API key value: <14 chars>
```

**✓ THE API KEY SHOULD BE VISIBLE IN THE INPUT FIELD!**

---

## Troubleshooting

### Issue: `llmConfig: null` in Settings Dialog

**Cause**: Store didn't initialize

**Fix**:

1. Check if you see `[LLMStore] Initialization complete` in console
2. If not, look for errors in red during initialization
3. Verify `[StoreInitializer] LLM store initialized ✓` appears

### Issue: "Client created successfully" on EVERY restart

**Cause**: Vault not persisting

**Check**:

```bash
ls -lh ~/.local/share/dev.zapstudio.local-ts/secrets.hold
```

- If file doesn't exist or is 0 bytes, the vault isn't being saved
- Verify you see "Vault saved successfully" logs when saving keys

### Issue: "Key not found" on restart

**Cause**: Key wasn't saved properly

**Fix**:

1. Save the key again
2. Check for "Vault saved successfully" log
3. Verify file was updated: `ls -lh ~/.local/share/dev.zapstudio.local-ts/secrets.hold`
4. Check file modification time changed

### Issue: No console logs at all

**Cause**: Looking at wrong console

**Fix**:

- Terminal shows Rust logs only
- F12 in app window shows JavaScript logs
- Make sure DevTools Console tab is open

---

## What Success Looks Like

After restart, you should see:

1. ✓ Vault file exists and has size > 0
2. ✓ Console shows "Client loaded successfully" (not created)
3. ✓ Console shows "Secret retrieved successfully"
4. ✓ Settings Dialog shows the API key in the input field
5. ✓ `llmConfig` in console shows the correct API key value

If ALL of these are true, **persistence is working correctly!**
