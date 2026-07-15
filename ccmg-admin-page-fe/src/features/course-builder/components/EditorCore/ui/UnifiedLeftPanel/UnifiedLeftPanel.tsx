import { useEditor } from "@craftjs/core";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { Button } from "antd";
import ComponentItems from "./ComponentItems";
import SettingsView from "./SettingsView";

interface UnifiedLeftPanelProps {
  initialCollapsed?: boolean;
  isMobile?: boolean; // Add isMobile prop
}

const UnifiedLeftPanel = ({
  initialCollapsed = false,
  isMobile = false,
}: UnifiedLeftPanelProps) => {
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed);

  const { selectedIds } = useEditor((state) => {
    const ids = Array.from(state.events.selected);
    return {
      selectedIds: ids,
    };
  });

  const hasSelection = selectedIds.length > 0;

  // Logic hiển thị Panel:
  // - Nếu là Mobile: Hiển thị dưới cùng màn hình (bottom-0)
  // - Nếu là Desktop: Trở lại dạng Flex thông thường (không trôi nổi) để ĐẨY khung Canvas sang phải.
  //   Việc này kết hợp với Auto-scale sẽ giúp Canvas tự động thu nhỏ lại vừa vặn không gian còn trống,
  //   tuyệt đối không bao giờ che khuất khung thiết kế của người dùng.
  const panelClass = isMobile
    ? `editor-panel fixed bottom-0 left-0 w-full bg-white dark:bg-[#0e1826] border-t border-gray-200 dark:border-gray-800 transition-all duration-300 shadow-[0_-4px_12px_rgba(0,0,0,0.1)] z-[9000] flex flex-col ${
        isCollapsed ? "h-10" : "h-[60vh] rounded-t-xl"
      }`
    : `editor-panel ${
        isCollapsed ? "w-12" : "w-[300px]"
      } bg-white dark:bg-[#0e1826] border-r border-gray-200 dark:border-gray-800 h-full flex flex-col transition-all duration-300 shadow-sm relative z-20 shrink-0`;

  return (
    <div className={panelClass}>
      {isCollapsed ? (
        /* Collapsed View */
        <div
          className={`flex justify-center items-center ${
            isMobile
              ? "h-full w-full cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800"
              : "p-2 border-b dark:border-gray-800 bg-gray-50 dark:bg-gray-800"
          }`}
          onClick={isMobile ? () => setIsCollapsed(false) : undefined}
        >
          {isMobile ? (
            <ChevronUp size={20} className="text-gray-500" />
          ) : (
            <Button
              type="text"
              size="small"
              icon={<ChevronRight size={16} />}
              onClick={() => setIsCollapsed(false)}
              title="Mở rộng"
              className="hover:bg-gray-200 dark:hover:bg-gray-700 dark:text-gray-300"
            />
          )}
        </div>
      ) : (
        /* Expanded View */
        <>
          <div className="p-3 border-b dark:border-gray-800 bg-gray-50 dark:bg-[#162338] flex justify-between items-center transition-colors">
            <div className="flex items-center gap-2">
              {!isMobile && (
                <Button
                  type="text"
                  size="small"
                  icon={<ChevronLeft size={16} />}
                  onClick={() => setIsCollapsed(true)}
                  title="Thu gọn"
                  className="hover:bg-gray-200 dark:hover:bg-gray-700 dark:text-gray-300"
                />
              )}
              {isMobile && (
                <Button
                  type="text"
                  size="small"
                  icon={<ChevronDown size={16} />}
                  onClick={() => setIsCollapsed(true)}
                  title="Thu gọn"
                  className="hover:bg-gray-200 dark:hover:bg-gray-700 dark:text-gray-300"
                />
              )}
              <span className="font-semibold text-sm text-gray-700 dark:text-gray-200">
                {hasSelection ? "Settings" : "Components"}
              </span>
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 overflow-hidden">
            {hasSelection ? <SettingsView /> : <ComponentItems />}
          </div>
        </>
      )}
    </div>
  );
};
export default UnifiedLeftPanel;
