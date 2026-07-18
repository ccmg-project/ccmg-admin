import { useEditor } from "@craftjs/core";
import { Button } from "antd";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

import ComponentItems from "./ComponentItems";
import SettingsView from "./SettingsView";

interface UnifiedLeftPanelProps {
  initialCollapsed?: boolean;
  isMobile?: boolean;
}

const UnifiedLeftPanel = ({
  initialCollapsed = false,
  isMobile = false,
}: UnifiedLeftPanelProps) => {
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed);

  const { selectedIds } = useEditor((state) => ({
    selectedIds: Array.from(state.events.selected),
  }));

  const hasSelection = selectedIds.length > 0;

  if (!isMobile) {
    return (
      <div className="editor-floating-panels">
        {hasSelection ? (
          <aside className="editor-floating-settings-panel">
            <SettingsView />
          </aside>
        ) : (
          <ComponentItems />
        )}
      </div>
    );
  }

  const panelClass = `editor-panel fixed bottom-0 left-0 w-full bg-white dark:bg-[#0e1826] border-t border-gray-200 dark:border-gray-800 transition-all duration-300 shadow-[0_-4px_12px_rgba(0,0,0,0.1)] z-[9000] flex flex-col ${
    isCollapsed ? "h-10" : "h-[60vh] rounded-t-xl"
  }`;

  return (
    <div className={panelClass}>
      {isCollapsed ? (
        <button
          type="button"
          className="flex h-full w-full cursor-pointer items-center justify-center hover:bg-gray-50 dark:hover:bg-gray-800"
          onClick={() => setIsCollapsed(false)}
        >
          <ChevronUp size={20} className="text-gray-500" />
        </button>
      ) : (
        <>
          <div className="flex items-center justify-between border-b bg-gray-50 p-3 transition-colors dark:border-gray-800 dark:bg-[#162338]">
            <div className="flex items-center gap-2">
              <Button
                type="text"
                size="small"
                icon={<ChevronDown size={16} />}
                onClick={() => setIsCollapsed(true)}
                title="Collapse"
                className="hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-gray-700"
              />
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                {hasSelection ? "Settings" : "Components"}
              </span>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {hasSelection ? <SettingsView /> : <ComponentItems />}
          </div>
        </>
      )}
    </div>
  );
};

export default UnifiedLeftPanel;
