import { useState } from "react";
import { Typography } from "antd";
import { ChevronRight } from "lucide-react";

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

  const toggleExpand = () => {
    const nextState = !isExpanded;
    setIsExpanded(nextState);
    localStorage.setItem(storageKey, JSON.stringify(nextState));
  };

  return (
    <div className="editor-settings-section mb-3 overflow-hidden rounded-md border border-gray-200 bg-white">
      <button
        type="button"
        onClick={toggleExpand}
        className="flex w-full cursor-pointer items-center justify-between border-b border-transparent bg-gray-50 px-3 py-2.5 transition-colors hover:bg-gray-100 data-[expanded=true]:border-gray-100"
        aria-expanded={isExpanded}
        data-expanded={isExpanded}
      >
        <div className="flex items-center gap-2.5">
          {icon && <span className="text-gray-500">{icon}</span>}
          <Text className="select-none text-sm font-semibold text-gray-700">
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
          <div className={`space-y-3 p-3 ${!isExpanded && "invisible"}`}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
