import React from "react";
import { Tabs } from "antd";
import { FileText, Inbox, Palette, Settings } from "lucide-react";

interface SettingsTabWrapperProps {
  content?: React.ReactNode;
  style?: React.ReactNode;
  advanced?: React.ReactNode;
}

const TabContainer = ({ children }: { children: React.ReactNode }) => (
  <div className="h-full overflow-y-auto custom-scrollbar">{children}</div>
);
const EmptyState = ({ text }: { text: string }) => (
  <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60 min-h-[200px]">
    <Inbox size={48} strokeWidth={1} className="mb-2" />
    <span className="text-xs">{text}</span>
  </div>
);
export const SettingsTabWrapper: React.FC<SettingsTabWrapperProps> = ({
  content,
  style,
  advanced,
}) => {
  return (
    <div className="settings-tab-wrapper h-full flex flex-col bg-white">
      <Tabs
        defaultActiveKey="content"
        centered
        size="small"
        className="settings-tabs h-full flex flex-col"
        tabBarGutter={0}
        items={[
          {
            key: "content",
            label: (
              <span className="flex items-center gap-1.5 justify-center w-full">
                <FileText size={14} />
                <span className="text-xs font-semibold">Content</span>
              </span>
            ),
            children: (
              <TabContainer>
                {content || <EmptyState text="Chưa có cài đặt nội dung" />}
              </TabContainer>
            ),
          },
          {
            key: "style",
            label: (
              <span className="flex items-center gap-1.5 justify-center w-full">
                <Palette size={14} />
                <span className="text-xs font-semibold">Style</span>
              </span>
            ),
            children: (
              <TabContainer>
                {style || <EmptyState text="Chưa có cài đặt kiểu dáng" />}
              </TabContainer>
            ),
          },
          {
            key: "advanced",
            label: (
              <span className="flex items-center gap-1.5 justify-center w-full">
                <Settings size={14} />
                {/* Trên màn hình nhỏ có thể viết tắt là 'Adv.' nếu cần */}
                <span className="text-xs font-semibold">Advanced</span>
              </span>
            ),
            children: (
              <TabContainer>
                {advanced || <EmptyState text="Chưa có cài đặt nâng cao" />}
              </TabContainer>
            ),
          },
        ]}
      />
    </div>
  );
};
