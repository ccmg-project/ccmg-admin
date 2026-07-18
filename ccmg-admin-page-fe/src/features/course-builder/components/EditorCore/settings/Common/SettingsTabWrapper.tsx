import React from "react";
import { Tabs } from "antd";
import {
  Bolt,
  Database,
  FileText,
  Inbox,
  MousePointerClick,
  Palette,
  Settings,
} from "lucide-react";

interface SettingsTabWrapperProps {
  content?: React.ReactNode;
  style?: React.ReactNode;
  event?: React.ReactNode;
  effect?: React.ReactNode;
  data?: React.ReactNode;
  advanced?: React.ReactNode;
}

const TabContainer = ({ children }: { children: React.ReactNode }) => (
  <div className="custom-scrollbar h-full overflow-y-auto">{children}</div>
);

const EmptyState = ({ text }: { text: string }) => (
  <div className="flex h-full min-h-[200px] flex-col items-center justify-center text-gray-400 opacity-70">
    <Inbox size={44} strokeWidth={1} className="mb-2" />
    <span className="text-xs">{text}</span>
  </div>
);

export const SettingsTabWrapper: React.FC<SettingsTabWrapperProps> = ({
  content,
  style,
  event,
  effect,
  data,
  advanced,
}) => {
  const tabs = [
    {
      key: "content",
      icon: <FileText size={14} />,
      label: "Content",
      content,
      emptyText: "No content settings",
      alwaysVisible: true,
    },
    {
      key: "style",
      icon: <Palette size={14} />,
      label: "Design",
      content: style,
      emptyText: "No design settings",
      alwaysVisible: true,
    },
    {
      key: "event",
      icon: <MousePointerClick size={14} />,
      label: "Event",
      content: event,
      emptyText: "No event settings",
    },
    {
      key: "effect",
      icon: <Bolt size={14} />,
      label: "Effect",
      content: effect,
      emptyText: "No effect settings",
    },
    {
      key: "data",
      icon: <Database size={14} />,
      label: "Data",
      content: data,
      emptyText: "No data settings",
    },
    {
      key: "advanced",
      icon: <Settings size={14} />,
      label: "Advanced",
      content: advanced,
      emptyText: "No advanced settings",
      alwaysVisible: true,
    },
  ].filter((tab) => tab.alwaysVisible || tab.content);

  return (
    <div className="settings-tab-wrapper flex h-full flex-col bg-white">
      <Tabs
        defaultActiveKey="content"
        centered
        size="small"
        className="settings-tabs flex h-full flex-col"
        tabBarGutter={0}
        items={tabs.map((tab) => ({
          key: tab.key,
          label: (
            <span className="flex w-full items-center justify-center gap-1.5">
              {tab.icon}
              <span className="text-xs font-semibold">{tab.label}</span>
            </span>
          ),
          children: (
            <TabContainer>
              {tab.content || <EmptyState text={tab.emptyText} />}
            </TabContainer>
          ),
        }))}
      />
    </div>
  );
};
