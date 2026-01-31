/**
 * ERD Layout Settings Panel
 *
 * A dialog with tabbed settings for ERD layout, colors, and display options.
 */

import { RotateCcw } from "@/lib/icons";

import type { LayoutAlgorithm, LayoutDirection } from "@/lib/erd/types";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useContainerTerm, useReferenceTerm } from "@/hooks/use-terminology";
import { getAvailableLayoutEngines } from "@/lib/erd/layout-engine";
import {
  useERDSettingsStore,
  type EdgeColorMode,
  type EdgeType,
  type NodeColorMode,
} from "@/stores/erd-settings-store";

import { ERDColorPicker } from "./ERDColorPicker";

interface ERDLayoutSettingsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Slider component for spacing controls.
 */
function SpacingSlider({
  label,
  value,
  onChange,
  min = 10,
  max = 150,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-sm">{label}</Label>
        <span className="text-xs text-muted-foreground">{value}px</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
      />
    </div>
  );
}

export function ERDLayoutSettings({
  open,
  onOpenChange,
}: ERDLayoutSettingsProps) {
  const {
    layout,
    colors,
    display,
    setLayoutAlgorithm,
    setLayoutDirection,
    setLayoutSpacing,
    resetLayoutSpacing,
    setNodeColorMode,
    setNodeTableColor,
    setNodeViewColor,
    setNodeCustomColor,
    setEdgeColorMode,
    setEdgeExplicitColor,
    setEdgeInferredColor,
    setEdgeCustomColor,
    setRelationshipColor,
    setShowMinimap,
    setShowLegend,
    setAnimateEdges,
    setShowEdgeLabels,
    setEdgeType,
    resetColors,
    resetDisplay,
    resetAll,
  } = useERDSettingsStore();

  // Terminology hooks
  const containerTermSingular = useContainerTerm(false);
  const referenceTerm = useReferenceTerm();

  const layoutEngines = getAvailableLayoutEngines();

  // Layout algorithm options
  const algorithmOptions = layoutEngines.map((engine) => ({
    value: engine.name,
    label: engine.displayName,
  }));

  // Direction options
  const directionOptions: Array<{ value: LayoutDirection; label: string }> = [
    { value: "LR", label: "Left to Right" },
    { value: "TB", label: "Top to Bottom" },
    { value: "RL", label: "Right to Left" },
    { value: "BT", label: "Bottom to Top" },
  ];

  // Node color mode options
  const nodeColorModeOptions: Array<{ value: NodeColorMode; label: string }> = [
    { value: "default", label: "Default (Theme)" },
    { value: "by-table-type", label: `By ${containerTermSingular} Type` },
    { value: "by-schema", label: "By Schema" },
    { value: "custom", label: "Custom Color" },
  ];

  // Edge color mode options
  const edgeColorModeOptions: Array<{ value: EdgeColorMode; label: string }> = [
    { value: "default", label: "Default (Primary)" },
    { value: "by-explicit", label: "FK vs Inferred" },
    { value: "by-relationship", label: "By Relationship Type" },
    { value: "custom", label: "Custom Color" },
  ];

  // Edge type options
  const edgeTypeOptions: Array<{ value: EdgeType; label: string }> = [
    { value: "smoothstep", label: "Smooth Step (Orthogonal)" },
    { value: "default", label: "Bezier (Curved)" },
  ];

  // Check if current algorithm supports direction
  const currentEngine = layoutEngines.find((e) => e.name === layout.algorithm);
  const supportsDirection = currentEngine?.supportsDirection ?? true;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ERD Settings</DialogTitle>
          <DialogDescription>
            Customize the layout, colors, and display options for the ERD
            diagram.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="layout" className="mt-4">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="layout">Layout</TabsTrigger>
            <TabsTrigger value="colors">Colors</TabsTrigger>
            <TabsTrigger value="display">Display</TabsTrigger>
          </TabsList>

          {/* Layout Tab */}
          <TabsContent value="layout" className="space-y-6 pt-4">
            {/* Algorithm Selection */}
            <div className="space-y-2">
              <Label>Layout Algorithm</Label>
              <Select
                value={layout.algorithm}
                onValueChange={(value) =>
                  setLayoutAlgorithm(value as LayoutAlgorithm)
                }
                options={algorithmOptions}
              />
              <p className="text-xs text-muted-foreground">
                {currentEngine?.description}
              </p>
            </div>

            {/* Direction Selection */}
            {supportsDirection && (
              <div className="space-y-2">
                <Label>Direction</Label>
                <Select
                  value={layout.direction}
                  onValueChange={(value) =>
                    setLayoutDirection(value as LayoutDirection)
                  }
                  options={directionOptions}
                />
              </div>
            )}

            {/* Spacing Controls */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label>Spacing</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetLayoutSpacing}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset
                </Button>
              </div>

              <SpacingSlider
                label="Node Spacing"
                value={layout.spacing.nodeSpacing}
                onChange={(value) => setLayoutSpacing({ nodeSpacing: value })}
              />

              <SpacingSlider
                label="Rank Spacing"
                value={layout.spacing.rankSpacing}
                onChange={(value) => setLayoutSpacing({ rankSpacing: value })}
              />

              <SpacingSlider
                label="Margin X"
                value={layout.spacing.marginX}
                onChange={(value) => setLayoutSpacing({ marginX: value })}
                max={100}
              />

              <SpacingSlider
                label="Margin Y"
                value={layout.spacing.marginY}
                onChange={(value) => setLayoutSpacing({ marginY: value })}
                max={100}
              />
            </div>
          </TabsContent>

          {/* Colors Tab */}
          <TabsContent value="colors" className="space-y-6 pt-4">
            {/* Node Colors */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Node Colors</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetColors}
                  className="h-8 px-2 text-xs"
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Reset
                </Button>
              </div>

              <div className="space-y-2">
                <Label className="text-sm">Color Mode</Label>
                <Select
                  value={colors.nodeColorMode}
                  onValueChange={(value) =>
                    setNodeColorMode(value as NodeColorMode)
                  }
                  options={nodeColorModeOptions}
                />
              </div>

              {colors.nodeColorMode === "by-table-type" && (
                <div className="space-y-3 pl-2 border-l-2 border-muted">
                  <ERDColorPicker
                    label={`${containerTermSingular} Color`}
                    value={colors.nodeTableColor}
                    onChange={setNodeTableColor}
                  />
                  <ERDColorPicker
                    label="View Color"
                    value={colors.nodeViewColor}
                    onChange={setNodeViewColor}
                  />
                </div>
              )}

              {colors.nodeColorMode === "custom" && (
                <div className="pl-2 border-l-2 border-muted">
                  <ERDColorPicker
                    label="Custom Node Color"
                    value={colors.nodeCustomColor}
                    onChange={setNodeCustomColor}
                  />
                </div>
              )}
            </div>

            {/* Edge Colors */}
            <div className="space-y-4 pt-4 border-t border-border">
              <Label className="text-base font-semibold">Edge Colors</Label>

              <div className="space-y-2">
                <Label className="text-sm">Color Mode</Label>
                <Select
                  value={colors.edgeColorMode}
                  onValueChange={(value) =>
                    setEdgeColorMode(value as EdgeColorMode)
                  }
                  options={edgeColorModeOptions}
                />
              </div>

              {colors.edgeColorMode === "by-explicit" && (
                <div className="space-y-3 pl-2 border-l-2 border-muted">
                  <ERDColorPicker
                    label={`${referenceTerm} Color`}
                    value={colors.edgeExplicitColor}
                    onChange={setEdgeExplicitColor}
                  />
                  <ERDColorPicker
                    label="Inferred Color"
                    value={colors.edgeInferredColor}
                    onChange={setEdgeInferredColor}
                  />
                </div>
              )}

              {colors.edgeColorMode === "by-relationship" && (
                <div className="space-y-3 pl-2 border-l-2 border-muted">
                  <ERDColorPicker
                    label="One-to-One (1:1)"
                    value={colors.edgeOneToOneColor}
                    onChange={(c) => setRelationshipColor("oneToOne", c)}
                  />
                  <ERDColorPicker
                    label="One-to-Many (1:N)"
                    value={colors.edgeOneToManyColor}
                    onChange={(c) => setRelationshipColor("oneToMany", c)}
                  />
                  <ERDColorPicker
                    label="Many-to-One (N:1)"
                    value={colors.edgeManyToOneColor}
                    onChange={(c) => setRelationshipColor("manyToOne", c)}
                  />
                  <ERDColorPicker
                    label="Many-to-Many (N:N)"
                    value={colors.edgeManyToManyColor}
                    onChange={(c) => setRelationshipColor("manyToMany", c)}
                  />
                </div>
              )}

              {colors.edgeColorMode === "custom" && (
                <div className="pl-2 border-l-2 border-muted">
                  <ERDColorPicker
                    label="Custom Edge Color"
                    value={colors.edgeCustomColor}
                    onChange={setEdgeCustomColor}
                  />
                </div>
              )}
            </div>
          </TabsContent>

          {/* Display Tab */}
          <TabsContent value="display" className="space-y-6 pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">Display Options</Label>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetDisplay}
                className="h-8 px-2 text-xs"
              >
                <RotateCcw className="mr-1 h-3 w-3" />
                Reset
              </Button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Minimap</Label>
                  <p className="text-xs text-muted-foreground">
                    Display navigation minimap
                  </p>
                </div>
                <Switch
                  checked={display.showMinimap}
                  onCheckedChange={setShowMinimap}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Legend</Label>
                  <p className="text-xs text-muted-foreground">
                    Display relationship legend
                  </p>
                </div>
                <Switch
                  checked={display.showLegend}
                  onCheckedChange={setShowLegend}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Animate Edges</Label>
                  <p className="text-xs text-muted-foreground">
                    Animate inferred relationship edges
                  </p>
                </div>
                <Switch
                  checked={display.animateEdges}
                  onCheckedChange={setAnimateEdges}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Edge Labels</Label>
                  <p className="text-xs text-muted-foreground">
                    Display relationship labels on edges
                  </p>
                </div>
                <Switch
                  checked={display.showEdgeLabels}
                  onCheckedChange={setShowEdgeLabels}
                />
              </div>
            </div>

            {/* Edge Type Selection */}
            <div className="space-y-2 pt-4 border-t border-border">
              <Label>Edge Style</Label>
              <Select
                value={display.edgeType}
                onValueChange={(value) => setEdgeType(value as EdgeType)}
                options={edgeTypeOptions}
              />
              <p className="text-xs text-muted-foreground">
                {display.edgeType === "smoothstep"
                  ? "Orthogonal connections with rounded corners"
                  : "Smooth curved bezier connections"}
              </p>
            </div>

            {/* Reset All Button */}
            <div className="pt-4 border-t border-border">
              <Button variant="outline" onClick={resetAll} className="w-full">
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset All Settings
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
