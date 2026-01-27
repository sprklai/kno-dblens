# Passive Caching Implementation

## Summary

Updated all stores to implement **passive caching** - cache reads no longer trigger automatic background refreshes. Users must explicitly call refresh/generate methods to update cached data.

## Key Principle

- **Read operations**: Load from cache, display data (even if stale)
- **Write operations**: Only triggered by explicit user action
- **Stale data**: Show with visual indicator (`staleFlag`), don't auto-refresh

## Files Modified

### 1. `/src/stores/overview-store.ts`

**Changes:**
- `loadOverview()`: Removed background refresh call when cached data is found
- Now returns cached data immediately without calling `refreshOverview()` in background
- Users must explicitly click refresh button to update overview data

**Before:**
```typescript
if (cached) {
  set({ overview: cached.data, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
    return;
  }

  // Auto-refresh in background
  get().refreshOverview(workspaceId).catch(console.warn);
}
```

**After:**
```typescript
if (cached) {
  set({ overview: cached.data, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
  }

  // PASSIVE: Don't auto-refresh - let user explicitly call refreshOverview()
  return;
}
```

### 2. `/src/stores/schema-store.ts`

**Changes:**
- `loadSchema()`: Removed stale-while-revalidate pattern
- Removed `revalidateSchemaInBackground()` helper function entirely
- `staleFlag` is still set to indicate staleness, but doesn't trigger refresh
- Users must explicitly call `refreshSchema()` to update schema

**Before:**
```typescript
if (cached) {
  set({ schema: cached.schema, staleFlag: shouldRevalidate });

  if (!isOnline) {
    set({ isOffline: true });
    return;
  }

  // Revalidate in background if stale
  if (shouldRevalidate) {
    revalidateSchemaInBackground(workspaceId);
  }
  return;
}
```

**After:**
```typescript
if (cached) {
  set({ schema: cached.schema, staleFlag: shouldRevalidate });

  if (!isOnline) {
    set({ isOffline: true });
  }

  // PASSIVE: Don't auto-refresh - let user explicitly call refreshSchema()
  return;
}
```

### 3. `/src/stores/insights-store.ts`

**Changes:**
- `loadInsights()`: Removed background refresh when cached data is found
- No longer calls `refreshInsights()` automatically
- Users must explicitly generate/refresh insights

**Before:**
```typescript
if (cached) {
  set({ insights: cached.data.insights, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
    return;
  }

  // Auto-refresh in background
  get().refreshInsights(workspaceId).catch(console.warn);
}
```

**After:**
```typescript
if (cached) {
  set({ insights: cached.data.insights, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
  }

  // PASSIVE: Don't auto-refresh - let user explicitly call generateInsights()
  return;
}
```

### 4. `/src/stores/explanationStore.ts`

**Changes:**
- `explainTable()`: Removed background refresh when loading from persistent cache
- Returns cached explanation without attempting to regenerate
- Users must explicitly call `explainTable()` again to regenerate

**Before:**
```typescript
if (persistentCached) {
  set({ currentExplanation: persistentCached.data, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
    return;
  }
}

// Continue to fetch from backend...
```

**After:**
```typescript
if (persistentCached) {
  set({ currentExplanation: persistentCached.data, isLoading: false });

  if (!isOnline) {
    set({ isOffline: true });
  }

  // PASSIVE: Return cached data without auto-refreshing
  return;
}

// Continue to fetch from backend...
```

## UI Components to Update

To support passive caching, UI components should:

1. **Display stale indicator** when `staleFlag` is true
2. **Provide refresh button** to trigger explicit updates
3. **Show "Last updated" timestamp** using `lastFetchTime` or `cachedAt`
4. **Disable auto-refresh polling** if any exists

### Example UI Pattern:

```tsx
import { useSchemaStore } from "@/stores/schema-store";

export function SchemaPanel() {
  const { schema, staleFlag, cachedAt, loadSchema, refreshSchema } = useSchemaStore();

  useEffect(() => {
    loadSchema(workspaceId);
  }, [workspaceId]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h2>Schema</h2>

        {staleFlag && (
          <Badge variant="warning">Stale Data</Badge>
        )}

        <Button
          onClick={() => refreshSchema(workspaceId)}
          variant="outline"
          size="sm"
        >
          Refresh
        </Button>
      </div>

      {cachedAt && (
        <p className="text-sm text-muted-foreground">
          Last updated: {new Date(cachedAt).toLocaleString()}
        </p>
      )}

      {/* Schema display */}
    </div>
  );
}
```

## Benefits

1. **Predictable behavior**: Data doesn't change unexpectedly
2. **Better performance**: No background API calls
3. **User control**: Users decide when to refresh
4. **Offline-friendly**: Works seamlessly offline
5. **Cost-effective**: Reduces unnecessary AI API calls

## Testing Checklist

- [ ] Verify cached data loads instantly
- [ ] Verify stale indicator shows for old cache
- [ ] Verify refresh button updates data
- [ ] Verify offline mode works without errors
- [ ] Verify no background API calls (check Network tab)
- [ ] Verify user-generated content updates cache immediately

## Migration Notes

- Existing UI components that relied on auto-refresh should add explicit refresh buttons
- Consider adding "Auto-refresh" toggle if users want the old behavior
- Stale data warnings should be clear and actionable
