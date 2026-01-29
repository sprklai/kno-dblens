import { Brain } from "lucide-react";
import { useEffect } from "react";

import {
  ModelSelectorDialog,
  ModelSelectorContent,
  ModelSelector,
  ModelSelectorInput,
  ModelSelectorList,
  ModelSelectorGroup,
  ModelSelectorItem,
  ModelSelectorEmpty,
  ModelSelectorLogo,
  ModelSelectorName,
} from "@/components/ai-elements/model-selector";
import { Button } from "@/components/ui/button";
import { useLLMStore } from "@/stores/llm";

interface AIModelQuickAccessProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId?: string;
}

export function AIModelQuickAccess({
  open,
  onOpenChange,
  workspaceId,
}: AIModelQuickAccessProps) {
  const {
    providersWithModels,
    config,
    saveProviderConfig,
    loadProvidersAndModels,
  } = useLLMStore();

  // Load providers on mount if not already loaded
  useEffect(() => {
    if (providersWithModels.length === 0) {
      loadProvidersAndModels();
    }
  }, [providersWithModels.length, loadProvidersAndModels]);

  const handleModelSelect = async (providerId: string, modelId: string) => {
    await saveProviderConfig(providerId, modelId, workspaceId);
    onOpenChange(false);
  };

  const selectedProviderId = config?.providerId ?? "";
  const selectedModelId = config?.modelId ?? "";

  return (
    <ModelSelectorDialog open={open} onOpenChange={onOpenChange}>
      <ModelSelectorContent>
        <ModelSelector>
          <ModelSelectorInput placeholder="Search models..." />
          <ModelSelectorList>
            {providersWithModels.length > 0 ? (
              providersWithModels.map((provider) => (
                <ModelSelectorGroup key={provider.id} heading={provider.name}>
                  {provider.models.map((model) => {
                    const isSelected =
                      selectedProviderId === provider.id &&
                      selectedModelId === model.modelId;

                    return (
                      <ModelSelectorItem
                        key={model.modelId}
                        value={model.modelId}
                        onSelect={() =>
                          handleModelSelect(provider.id, model.modelId)
                        }
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <ModelSelectorLogo provider={provider.id as any} />
                          <ModelSelectorName className="truncate">
                            {model.displayName}
                          </ModelSelectorName>
                        </div>
                        {isSelected && (
                          <span className="ml-auto text-xs text-muted-foreground shrink-0">
                            ✓
                          </span>
                        )}
                      </ModelSelectorItem>
                    );
                  })}
                </ModelSelectorGroup>
              ))
            ) : (
              <ModelSelectorEmpty>No models found</ModelSelectorEmpty>
            )}
          </ModelSelectorList>
        </ModelSelector>
      </ModelSelectorContent>
    </ModelSelectorDialog>
  );
}

export function AIModelQuickAccessTrigger({
  onClick,
  showLabel = false,
}: {
  onClick: () => void;
  showLabel?: boolean;
}) {
  const { providersWithModels, config } = useLLMStore();

  const currentModel = providersWithModels
    .flatMap((p) => p.models)
    .find((m) => m.modelId === config?.modelId);

  const noModelSelected = !currentModel;

  return (
    <Button
      variant="ghost"
      size={showLabel ? "default" : "icon"}
      onClick={onClick}
      title={`AI Model: ${currentModel?.displayName || "None"}`}
      className={showLabel ? "gap-2 px-3" : ""}
    >
      {showLabel && (
        <span className="truncate text-sm">
          {currentModel?.displayName || "No model"}
        </span>
      )}
      {noModelSelected ? (
        <div className="relative">
          <div className="absolute inset-0 animate-ping rounded-full bg-red-500 opacity-75" />
          <Brain className="relative h-4 w-4 shrink-0 text-red-500" />
        </div>
      ) : (
        <Brain className="h-4 w-4 shrink-0" />
      )}
    </Button>
  );
}
