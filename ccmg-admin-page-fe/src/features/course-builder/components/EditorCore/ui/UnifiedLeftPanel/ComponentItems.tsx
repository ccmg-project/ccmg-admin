import React, { useCallback, useMemo, useState } from "react";
import { Element, useEditor } from "@craftjs/core";
import { Popover } from "antd";
import {
  Box,
  ChevronDown,
  Circle,
  GalleryVerticalEnd,
  Heading,
  Image as ImageIcon,
  LayoutTemplate,
  List,
  MousePointer2,
  Plus,
  Search,
  Shapes,
  Square,
  Star,
  Table as TableIcon,
  Type,
  Video,
} from "lucide-react";

import {
  Button,
  Container,
  Icon as IconComp,
  Image as ImageComp,
  Modal,
  Section,
  Shape,
  Table as TableComp,
  Text,
  Title,
  Video as VideoComp,
} from "../../components";
import { ALL_TEMPLATES } from "../templates";

interface TemplateItem {
  name: string;
  component: React.ReactNode;
  thumbnail?: React.ReactNode;
}

interface TemplateGroup {
  category: string;
  items: TemplateItem[];
}

interface ComponentItem {
  key: string;
  label: string;
  icon: React.ElementType;
  component?: React.ReactElement;
  onClick?: () => void;
  templateGroups?: TemplateGroup[];
}

interface ComponentGroup {
  key: string;
  label: string;
  icon: React.ElementType;
  items: ComponentItem[];
}

const GlobalPopoverStyles = (
  <style>{`
    [data-theme="dark"] {
      --thumbnail-bg: #111b2e !important;
      --thumbnail-text: #e2e8f0 !important;
      --thumbnail-border: #1e3a5f !important;
      --thumbnail-muted: #94a3b8 !important;
    }
    [data-theme="dark"] .editor-template-popover .ant-popover-inner {
      background-color: #111b2e !important;
      border-color: #1e3a5f !important;
    }
    [data-theme="dark"] .editor-template-popover .editor-template-container {
      background-color: #111b2e !important;
    }
    [data-theme="dark"] .editor-template-popover .editor-template-card {
      background-color: #0e1826 !important;
      border-color: #1e3a5f !important;
    }
    [data-theme="dark"] .editor-template-popover .editor-template-preview {
      background-color: #111b2e !important;
    }
  `}</style>
);

const TemplatePopover = ({
  label,
  groups,
  children,
}: {
  label: string;
  groups: TemplateGroup[];
  children: React.ReactNode;
}) => {
  const { connectors } = useEditor();

  const content = (
    <div className="editor-template-container max-h-[520px] w-[360px] max-w-[90vw] overflow-y-auto rounded-md bg-white shadow-lg transition-colors dark:bg-[#111b2e]">
      {GlobalPopoverStyles}
      <div className="sticky top-0 z-10 border-b bg-white px-4 py-3 text-sm font-semibold text-gray-900 transition-colors dark:border-gray-700 dark:bg-[#162338] dark:text-gray-100">
        {label} templates
      </div>
      {groups.map((group) => (
        <div key={group.category} className="pb-3">
          <div className="editor-template-group-header bg-gray-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-gray-500 transition-colors dark:bg-[#162338] dark:text-slate-400">
            {group.category}
          </div>
          <div className="grid grid-cols-2 gap-2 px-3 pt-2">
            {group.items.map((template) => (
              <div
                key={template.name}
                ref={(ref) => {
                  if (ref) {
                    connectors.create(ref, template.component as React.ReactElement);
                  }
                }}
                className="editor-template-card group cursor-grab rounded-md border bg-white p-2 transition-all hover:border-blue-500 hover:shadow-md active:cursor-grabbing dark:border-[#1e3a5f] dark:bg-[#0e1826]"
              >
                <div className="editor-template-preview mb-2 flex h-16 items-center justify-center overflow-hidden rounded bg-gray-50/70 transition-colors dark:bg-[#111b2e]">
                  <div className="pointer-events-none flex h-full w-full origin-center scale-90 items-center justify-center px-1 text-center">
                    {template.thumbnail}
                  </div>
                </div>
                <div className="truncate px-1 text-center text-[11px] font-medium text-gray-600 transition-colors group-hover:text-blue-600 dark:text-gray-300 dark:group-hover:text-blue-400">
                  {template.name}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <Popover
      arrow={false}
      content={content}
      mouseEnterDelay={0.15}
      overlayClassName="editor-template-popover"
      overlayStyle={{ zIndex: 9999 }}
      placement="rightTop"
      trigger="hover"
    >
      {children}
    </Popover>
  );
};

const ComponentListItem = ({ item }: { item: ComponentItem }) => {
  const { connectors } = useEditor();
  const Icon = item.icon;

  const content = (
    <button
      ref={(ref) => {
        if (ref && item.component) {
          connectors.create(ref, item.component);
        }
      }}
      type="button"
      className="editor-component-popup-item"
      onClick={item.onClick}
    >
      <Icon size={18} />
      <span>{item.label}</span>
    </button>
  );

  if (item.templateGroups?.length) {
    return (
      <TemplatePopover label={item.label} groups={item.templateGroups}>
        {content}
      </TemplatePopover>
    );
  }

  return content;
};

const ComponentItems = () => {
  const { actions, query } = useEditor();
  const [activeGroupKey, setActiveGroupKey] = useState("basic");
  const [searchTerm, setSearchTerm] = useState("");

  const handleAddSection = useCallback(() => {
    const sectionNode = query.createNode(
      <Element
        is={Section}
        canvas
        padding={40}
        height={400}
        background="#ffffff"
      />,
    );

    if (sectionNode) {
      actions.add(sectionNode, "ROOT");
    }
  }, [actions, query]);

  const componentGroups = useMemo<ComponentGroup[]>(
    () => [
      {
        key: "layout",
        label: "Layout",
        icon: LayoutTemplate,
        items: [
          { key: "section", label: "Section", icon: LayoutTemplate, onClick: handleAddSection },
          {
            key: "container",
            label: "Container",
            icon: Box,
            component: (
              <Element
                is={Container}
                canvas
                style={{
                  default: {
                    padding: 20,
                    width: "100%",
                    height: "150px",
                    display: "block",
                    backgroundColor: "#f5f5f5",
                    borderStyle: "dashed",
                    borderWidth: 1,
                    borderColor: "#ccc",
                  },
                }}
              />
            ),
            templateGroups: ALL_TEMPLATES.containers,
          },
        ],
      },
      {
        key: "basic",
        label: "Basic",
        icon: GalleryVerticalEnd,
        items: [
          {
            key: "heading",
            label: "Heading",
            icon: Heading,
            component: <Title content={{ text: "Tiêu đề" }} isNew />,
            templateGroups: ALL_TEMPLATES.titles,
          },
          {
            key: "text",
            label: "Text",
            icon: Type,
            component: <Text content={{ text: "Văn bản" }} isNew />,
            templateGroups: ALL_TEMPLATES.texts,
          },
          {
            key: "button",
            label: "Button",
            icon: MousePointer2,
            component: <Button content={{ text: "Nút bấm" }} isNew />,
            templateGroups: ALL_TEMPLATES.buttons,
          },
          {
            key: "image",
            label: "Image",
            icon: ImageIcon,
            component: <ImageComp content={{ src: "" }} isNew />,
            templateGroups: ALL_TEMPLATES.images,
          },
          {
            key: "video",
            label: "Video",
            icon: Video,
            component: <VideoComp isNew />,
            templateGroups: ALL_TEMPLATES.videos,
          },
          {
            key: "shape",
            label: "Shape",
            icon: Circle,
            component: <Shape isNew />,
            templateGroups: ALL_TEMPLATES.shapes,
          },
          {
            key: "icon",
            label: "Icon",
            icon: Star,
            component: <IconComp isNew />,
            templateGroups: ALL_TEMPLATES.icons,
          },
        ],
      },
      {
        key: "advanced",
        label: "Advanced",
        icon: Shapes,
        items: [
          {
            key: "table",
            label: "Table",
            icon: TableIcon,
            component: <TableComp />,
            templateGroups: ALL_TEMPLATES.tables,
          },
          {
            key: "modal",
            label: "Modal",
            icon: Square,
            component: (
              <Element is={Modal} canvas>
                <Element
                  is={Container}
                  canvas
                  custom={{ displayName: "Modal Body" }}
                  layout={{ width: "100%" }}
                  style={{ default: { padding: 24 } }}
                >
                  <Element
                    is={Text}
                    content={{ text: "Nhập nội dung thông báo..." }}
                    style={{ default: { position: "relative" } }}
                  />
                </Element>
                <Element
                  is={Container}
                  canvas
                  custom={{ displayName: "Modal Footer" }}
                  layout={{ width: "100%", height: "auto" }}
                  style={{
                    default: {
                      padding: 0,
                      backgroundColor: "#fafafa",
                      display: "flex",
                      justifyContent: "flex-end",
                      alignItems: "center",
                      gap: "10px",
                    },
                  }}
                >
                  <Element
                    is={Button}
                    canvas
                    content={{ text: "Hủy" }}
                    style={{
                      default: {
                        variant: "outline",
                        backgroundColor: "#fff",
                        color: "#333",
                        borderRadius: { tl: 4, tr: 4, bl: 4, br: 4 },
                        textAlign: "center",
                        verticalAlign: "center",
                      },
                    }}
                  />
                  <Element is={Button} content={{ text: "Đồng ý" }} canvas />
                </Element>
              </Element>
            ),
            templateGroups: ALL_TEMPLATES.modals,
          },
        ],
      },
    ],
    [handleAddSection],
  );

  const activeGroup =
    componentGroups.find((group) => group.key === activeGroupKey) ||
    componentGroups[0];
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const visibleItems = normalizedSearch
    ? componentGroups.flatMap((group) =>
        group.items.filter((item) =>
          item.label.toLowerCase().includes(normalizedSearch),
        ),
      )
    : activeGroup.items;

  return (
    <div className="editor-component-shelf">
      <div className="editor-component-rail" aria-label="Editor components">
        <button className="editor-component-grip" type="button" aria-label="Move toolbar">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </button>
        <div className="editor-component-rail-divider" />
        {componentGroups.map((group) => {
          const Icon = group.icon;
          const isActive = group.key === activeGroupKey;

          return (
            <button
              key={group.key}
              type="button"
              className={`editor-component-rail-button ${
                isActive ? "editor-component-rail-button--active" : ""
              }`}
              title={group.label}
              onClick={() => setActiveGroupKey(group.key)}
            >
              <Icon size={19} />
            </button>
          );
        })}
        <button
          type="button"
          className="editor-component-rail-button editor-component-rail-button--accent"
          title="More widgets"
          onClick={() => setActiveGroupKey("advanced")}
        >
          <Plus size={19} />
        </button>
      </div>

      <div className="editor-component-popup">
        <div className="editor-component-popup-header">
          <div>
            <div className="editor-component-popup-title">
              {normalizedSearch ? "Search results" : activeGroup.label}
            </div>
            <div className="editor-component-popup-subtitle">
              Drag widgets into the canvas
            </div>
          </div>
          <ChevronDown size={16} className="text-gray-400" />
        </div>

        <label className="editor-component-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search widget..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
        </label>

        <div className="editor-component-popup-grid">
          {visibleItems.map((item) => (
            <ComponentListItem key={item.key} item={item} />
          ))}
        </div>

        {visibleItems.length === 0 && (
          <div className="editor-component-empty">
            <List size={22} />
            <span>No widgets found.</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ComponentItems;
