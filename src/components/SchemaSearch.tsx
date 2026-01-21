import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSchemaStore } from "@/stores/schema-store";

export function SchemaSearch() {
    const { searchQuery, setSearchQuery } = useSchemaStore();
    const [localQuery, setLocalQuery] = useState(searchQuery);

    // Debounce search query
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearchQuery(localQuery);
        }, 300);

        return () => clearTimeout(timer);
    }, [localQuery, setSearchQuery]);

    const handleClear = () => {
        setLocalQuery("");
        setSearchQuery("");
    };

    return (
        <div className="relative flex items-center gap-2 p-2">
            <div className="relative flex-1">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                    className="pl-8 pr-8"
                    placeholder="Search tables, columns..."
                    type="text"
                    value={localQuery}
                    onChange={(e) => setLocalQuery(e.target.value)}
                />
                {localQuery && (
                    <Button
                        className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2"
                        size="icon"
                        variant="ghost"
                        onClick={handleClear}
                    >
                        <X className="h-3 w-3" />
                    </Button>
                )}
            </div>
        </div>
    );
}
