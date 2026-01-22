import { History, Network, Sparkles } from "lucide-react";
import { useState } from "react";

import { ChatHistorySidebar } from "@/components/ChatHistorySidebar";
import { SchemaTree } from "@/components/SchemaTree";
import { cn } from "@/lib/utils";

interface WorkspaceTabsProps {
  className?: string;
}

type TabType = "chat-history" | "schema" | "insights";

export function WorkspaceTabs({ className }: WorkspaceTabsProps) {
  const [activeTab, setActiveTab] = useState<TabType>("chat-history");

  const tabs = [
    {
      id: "chat-history" as TabType,
      label: "Chat history",
      icon: History,
    },
    {
      id: "schema" as TabType,
      label: "Schema exploration",
      icon: Network,
    },
    {
      id: "insights" as TabType,
      label: "Insights",
      icon: Sparkles,
    },
  ];

  return (
    <div className={cn("flex h-full flex-col bg-card", className)}>
      {/* Tab Headers */}
      <div className="flex gap-1 border-b border-border px-2 pt-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          
          return (
            <button
              key={tab.id}
              className={cn(
                "relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
              type="button"
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {isActive && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "chat-history" && (
          <div className="h-full">
            <ChatHistorySidebar />
          </div>
        )}
        
        {activeTab === "schema" && (
          <div className="h-full overflow-auto bg-card">
            <SchemaTree />
          </div>
        )}
        
        {activeTab === "insights" && (
          <div className="flex h-full items-center justify-center p-6">
            <div className="text-center">
              <Sparkles className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <h3 className="mb-2 text-lg font-semibold">Database Insights</h3>
              <p className="text-sm text-muted-foreground">
                Coming soon: AI-powered insights about your database structure,
                performance recommendations, and more.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
