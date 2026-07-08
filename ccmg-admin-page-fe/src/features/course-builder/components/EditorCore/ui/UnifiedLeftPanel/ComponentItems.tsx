import React, { useEffect, useState } from "react";
import { Element, useEditor } from "@craftjs/core";
import { Popover, Grid } from "antd";
import {
  LayoutTemplate,
  Type,
  Video,
  MousePointer2,
  Image as ImageIcon,
  Heading,
  Star,
  Circle,
  Square,
  Table as TableIcon,
  Box,
  Search,
  ChevronDown,
} from "lucide-react";

import {
  Button,
  Text,
  Image as ImageComp,
  Icon as IconComp,
  Section,
  Title,
  Video as VideoComp,
  Shape,
  Modal,
  Container,
  Table as TableComp,
} from "../../components";

import { ALL_TEMPLATES } from "../templates";

const { useBreakpoint } = Grid;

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

interface ComponentItemProps {
  icon: React.ElementType;
  label: string;
  component?: React.ReactElement;
  templates?: Array<{
    name: string;
    component: React.ReactElement;
    thumbnail?: string;
  }>;
  templateGroups?: Array<{
    category: string;
    items: Array<{
      name: string;
      component: React.ReactElement;
      thumbnail?: string;
    }>;
  }>;
  onClick?: () => void;
}

const ComponentCard = ({
  icon: Icon,
  label,
  component,
  templateGroups,
  onClick,
}: ComponentItemProps) => {
  const { connectors } = useEditor();

  const screen = useBreakpoint();

  const isMobile = !screen.md;

  const cardContent = (
    <div
      ref={(ref) => {
        if (ref && component) {
          connectors.create(ref, component);
        }
      }}
      onClick={onClick}
      className="group flex flex-col items-center justify-center aspect-square bg-white dark:bg-[#162338] border border-gray-200 dark:border-gray-700 rounded-md shadow-sm cursor-grab active:cursor-grabbing transition-all duration-200 ease-in-out hover:border-blue-500 dark:hover:border-blue-400 hover:shadow-md hover:-translate-y-0.5"
    >
      <div className="mb-2 p-2 bg-gray-50 dark:bg-gray-800 rounded-full group-hover:bg-blue-50 dark:group-hover:bg-blue-900/30 transition-colors">
        <Icon
          size={20}
          className="text-gray-600 dark:text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
        />
      </div>
      <span className="text-[11px] font-medium text-gray-600 dark:text-gray-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 text-center leading-tight px-1 transition-colors">
        {label}
      </span>
    </div>
  );

  // render template groups
  if (templateGroups && templateGroups.length > 0) {
    const popoverContent = (
      <div className="editor-template-container w-full sm:w-72 max-w-[90vw] max-h-[400px] sm:max-h-[500px] overflow-y-scroll bg-white dark:bg-[#111b2e] transition-colors rounded-md shadow-lg">
        {GlobalPopoverStyles}
        <div className="text-xs font-semibold text-gray-700 dark:text-gray-200 mb-2 px-3 py-2 bg-gray-50 dark:bg-[#162338] sticky top-0 border-b dark:border-gray-700 z-10 transition-colors">
          {label} Templates
        </div>
        {templateGroups.map((group, groupIdx) => (
          <div key={groupIdx} className="mb-2">
            <div className="editor-template-group-header text-[11px] font-bold text-gray-500 uppercase tracking-wide px-3 py-1.5 bg-gray-100 dark:bg-[#162338] dark:text-slate-400 transition-colors">
              {group.category}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-2">
              {group.items.map((template, idx) => (
                <div
                  key={idx}
                  ref={(ref) => {
                    if (ref) connectors.create(ref, template.component);
                  }}
                  className="editor-template-card group/item border rounded-md p-2 hover:border-blue-500 hover:shadow-md cursor-grab active:cursor-grabbing transition-all bg-white dark:bg-[#0e1826] dark:border-[#1e3a5f] relative"
                >
                  {/* --- PHẦN THAY ĐỔI QUAN TRỌNG: LIVE PREVIEW --- */}
                  <div className="editor-template-preview w-full h-16 mb-2 flex items-center justify-center bg-gray-50/50 dark:bg-[#111b2e] rounded overflow-hidden relative transition-colors">
                    <div className="w-full h-full flex items-center justify-center pointer-events-none px-1">
                      {/* Scale nhỏ lại chút nếu content quá to */}
                      <div className="origin-center transform scale-90 w-full text-center">
                        {template.thumbnail}
                      </div>
                    </div>
                  </div>
                  {/* ----------------------------------------------- */}
                  <div className="text-[10px] font-medium text-gray-600 dark:text-gray-300 group-hover/item:text-blue-600 dark:group-hover/item:text-blue-400 text-center truncate px-1 transition-colors">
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
        content={popoverContent}
        arrow={false}
        trigger="hover"
        placement={isMobile ? "bottom" : "right"}
        mouseEnterDelay={0.3}
        overlayClassName="editor-template-popover"
        overlayStyle={{
          zIndex: 9999,
          width: isMobile ? "90vw" : "auto",
        }}
        getPopupContainer={(trigger) =>
          isMobile ? trigger.parentElement || document.body : document.body
        }
      >
        {cardContent}
      </Popover>
    );
  }

  return cardContent;
};

interface CategorySectionProps {
  title: string;
  children: React.ReactNode;
  initOpen?: boolean;
  forceOpen?: boolean;
}

// --- CATEGORY COMPONENT ---
const CategorySection = ({
  title,
  children,
  initOpen = true,
  forceOpen = false,
}: CategorySectionProps) => {
  const [isOpen, setIsOpen] = useState(initOpen);

  // logic open khi search
  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
    }
  }, [forceOpen]);
  return (
    <div className="mb-2">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between py-2 px-1 group focus:outline-none select-none"
      >
        <div className="flex items-center flex-1">
          <span className="text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-wider group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {title}
          </span>
          <div className="ml-3 h-px bg-gray-200 dark:bg-gray-700 flex-grow group-hover:bg-blue-100 dark:group-hover:bg-blue-900/50 transition-colors"></div>
        </div>

        {/* Icon mũi tên xoay */}
        <ChevronDown
          size={14}
          className={`text-gray-400 ml-2 transition-transform duration-300 ease-in-out ${
            isOpen ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      <div
        className={`grid grid-cols-4 md:grid-cols-3 pt-2 gap-3 overflow-hidden transition-all duration-300 ease-in-out origin-top ${
          isOpen ? "max-h-[1000px] opacity-100 mb-4" : "max-h-0 opacity-0 mb-0"
        }`}
      >
        {children}
      </div>
    </div>
  );
};

const ComponentItems = () => {
  const { actions, query } = useEditor();
  const [searchTerm, setSearchTerm] = useState("");

  // kiểm tra xem có đang search
  const isSearching = searchTerm.length > 0;

  const handleAddSection = () => {
    const sectionNode = query.createNode(
      <Element
        is={Section}
        canvas
        padding={40}
        height={400}
        background="#ffffff"
      />,
    );
    if (sectionNode) actions.add(sectionNode, "ROOT");
  };

  // --- DATAS ---
  const layoutItems = [
    { label: "Section", icon: LayoutTemplate, onClick: handleAddSection },
    {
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
    // {
    //   label: "Row (Flex)",
    //   icon: Columns,
    //   component: (
    //     <Element
    //       is={Container}
    //       canvas
    //       style={{
    //         default: {
    //           padding: 20,
    //           width: "100%",
    //           minHeight: "100px",
    //           display: "flex",
    //           flexDirection: "row",
    //           gap: 20,
    //           alignItems: "center",
    //           justifyContent: "flex-start",
    //           borderStyle: "dashed",
    //           borderWidth: 1,
    //           borderColor: "#ccc",
    //         },
    //       }}
    //     />
    //   ),
    // },
    // {
    //   label: "Col (Flex)",
    //   icon: Rows,
    //   component: (
    //     <Element
    //       is={Container}
    //       canvas
    //       style={{
    //         default: {
    //           padding: 20,
    //           width: "100%",
    //           minHeight: "100px",
    //           display: "flex",
    //           flexDirection: "column",
    //           gap: 20,
    //           alignItems: "flex-start",
    //           justifyContent: "flex-start",
    //           borderStyle: "dashed",
    //           borderWidth: 1,
    //           borderColor: "#ccc",
    //         },
    //       }}
    //     />
    //   ),
    // },
    // {
    //   label: "Grid",
    //   icon: LayoutGrid,
    //   component: (
    //     <Element
    //       is={Container}
    //       canvas
    //       style={{
    //         default: {
    //           padding: 20,
    //           width: "100%",
    //           minHeight: "150px",
    //           display: "grid",
    //           gridTemplateColumns: "repeat(2, 1fr)",
    //           gap: 20,
    //           borderStyle: "dashed",
    //           borderWidth: 1,
    //           borderColor: "#ccc",
    //         },
    //       }}
    //     />
    //   ),
    // },
  ];

  const basicItems = [
    {
      label: "Heading",
      icon: Heading,
      component: <Title content={{ text: "Tiêu đề" }} isNew={true} />,
      templateGroups: ALL_TEMPLATES.titles,
    },
    {
      label: "Text Editor",
      icon: Type,
      component: <Text content={{ text: "Văn bản" }} isNew={true} />,
      templateGroups: ALL_TEMPLATES.texts,
    },
    {
      label: "Button",
      icon: MousePointer2,
      component: <Button content={{ text: "Nút bấm" }} isNew={true} />,
      templateGroups: ALL_TEMPLATES.buttons,
    },
    {
      label: "Image",
      icon: ImageIcon,
      component: <ImageComp content={{ src: "" }} isNew={true} />,
      templateGroups: ALL_TEMPLATES.images,
    },
    {
      label: "Video",
      icon: Video,
      component: <VideoComp isNew={true} />,
      templateGroups: ALL_TEMPLATES.videos,
    },
    {
      label: "Shape",
      icon: Circle,
      component: <Shape isNew={true} />,
      templateGroups: ALL_TEMPLATES.shapes,
    },
    {
      label: "Icon",
      icon: Star,
      component: <IconComp isNew={true} />,
      templateGroups: ALL_TEMPLATES.icons,
    },
  ];

  const advancedItems = [
    {
      label: "Table",
      icon: TableIcon,
      component: <TableComp />,
      templateGroups: ALL_TEMPLATES.tables,
    },
    {
      label: "Modal",
      icon: Square,
      component: (
        <Element is={Modal} canvas>
          <Element
            is={Container}
            canvas
            style={{ default: { padding: 24 } }}
            layout={{ width: "100%" }}
            custom={{ displayName: "Modal Body" }}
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
            layout={{ width: "100%", height: "auto" }}
            custom={{ displayName: "Modal Footer" }}
          >
            <Element
              is={Button}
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
              canvas
            />
            <Element is={Button} content={{ text: "Đồng ý" }} canvas />
          </Element>
        </Element>
      ),
      templateGroups: ALL_TEMPLATES.modals,
    },
  ];

  // logic lọc item theo search
  const filterItems = (items: any[]) =>
    items.filter((i) =>
      i.label.toLowerCase().includes(searchTerm.toLowerCase()),
    );

  return (
    <div className="flex flex-col h-full bg-[#f8f9fa] dark:bg-[#111b2e] transition-colors">
      <div className="p-4 sticky top-0 bg-[#f8f9fa] dark:bg-[#111b2e] z-10 transition-colors">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500"
            size={16}
          />
          <input
            type="text"
            placeholder="Search widget..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#162338] border border-gray-200 dark:border-gray-700 dark:text-gray-200 rounded-md focus:outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-1 focus:ring-blue-500 shadow-sm transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
          />
        </div>
      </div>

      {/* --- WIDGET LIST --- */}
      <div className="flex-1 overflow-y-auto px-4 pb-14 scrollbar-thin scrollbar-thumb-gray-300 [scrollbar-gutter:stable]">
        {filterItems(layoutItems).length > 0 && (
          <CategorySection title="Layout" forceOpen={isSearching}>
            {filterItems(layoutItems).map((item, idx) => (
              <ComponentCard key={idx} {...item} />
            ))}
          </CategorySection>
        )}

        {filterItems(basicItems).length > 0 && (
          <CategorySection title="Basic" forceOpen={isSearching}>
            {filterItems(basicItems).map((item, idx) => (
              <ComponentCard key={idx} {...item} />
            ))}
          </CategorySection>
        )}

        {filterItems(advancedItems).length > 0 && (
          <CategorySection title="Advanced" forceOpen={isSearching}>
            {filterItems(advancedItems).map((item, idx) => (
              <ComponentCard key={idx} {...item} />
            ))}
          </CategorySection>
        )}

        {/* empty state khi search ko ra */}
        {filterItems([...layoutItems, ...basicItems, ...advancedItems])
          .length === 0 && (
          <div className="text-center text-gray-400 text-sm mt-10">
            No widgets found.
          </div>
        )}
      </div>
    </div>
  );
};

export default ComponentItems;
