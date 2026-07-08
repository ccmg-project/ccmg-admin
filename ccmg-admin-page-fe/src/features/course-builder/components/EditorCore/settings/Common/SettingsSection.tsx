import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Typography } from "antd";

const { Text } = Typography;

interface SettingsSectionProps {
  title: string;
  icon?: React.ReactNode;
  defaultExpanded?: boolean;
  children: React.ReactNode;
  id?: string;
}

export const SettingsSection = ({
  title,
  icon,
  defaultExpanded = true,
  children,
  id,
}: SettingsSectionProps) => {
  const storageKey = `setting_expanded_${id || title.replace(/\s/g, "_")}`;
  const [isExpanded, setIsExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? JSON.parse(saved) : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  // Lưu state mỗi khi thay đổi
  const toggleExpand = () => {
    const newState = !isExpanded;
    setIsExpanded(newState);
    localStorage.setItem(storageKey, JSON.stringify(newState));
  };

  return (
    <div className="editor-settings-section mb-2 border border-gray-200 rounded-lg overflow-hidden bg-white shadow-sm transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={toggleExpand}
        className="w-full flex items-center justify-between p-3 bg-gray-50/80 hover:bg-gray-100 cursor-pointer transition-colors border-b border-transparent data-[expanded=true]:border-gray-100"
        aria-expanded={isExpanded}
        data-expanded={isExpanded}
      >
        <div className="flex items-center gap-2.5">
          {icon && <span className="text-gray-500">{icon}</span>}
          <Text className="text-sm font-semibold text-gray-700 select-none">
            {title}
          </Text>
        </div>

        <div
          className={`text-gray-400 transition-transform duration-200 ease-in-out ${
            isExpanded ? "rotate-90" : "rotate-0"
          }`}
        >
          <ChevronRight size={16} />
        </div>
      </button>

      <div
        className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
          isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className={`p-3 space-y-4 ${!isExpanded && "invisible"}`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
