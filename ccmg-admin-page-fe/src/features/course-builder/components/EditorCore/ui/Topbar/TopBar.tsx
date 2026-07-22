import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useEditor } from "@craftjs/core";
import {
  Button,
  Dropdown,
  Input,
} from "antd";
import type { MenuProps } from "antd";
import {
  ArrowLeft,
  Edit2,
  Eye,
  EyeOff,
  Globe,
  Monitor,
  MoreHorizontal,
  Redo,
  Save,
  Settings,
  Smartphone,
  Undo,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import { DESIGN_TYPE_LABEL } from "../../../../constants/editorDesign";
import type { DesignType } from "../../../../types/editorDesign";
import { useData } from "../../contexts/dataContextState";
import { useDevice } from "../../contexts/deviceContextState";
import { ProjectSettingsModal } from "./ProjectSettingsModal";
import { PublishModal } from "./PublishModal";

type TopbarProps = {
  designType: DesignType;
  lockMobileDevice?: boolean;
  onSave?: (json: string, name?: string, isAutoSave?: boolean) => void;
};

export const Topbar = ({
  designType,
  lockMobileDevice = false,
  onSave,
}: TopbarProps) => {
  const navigate = useNavigate();
  const { id } = useParams();

  const { device, setDevice } = useDevice();
  const projectData = useData();

  const [isSaving] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const [projectName, setProjectName] = useState("Untitled Project");
  const [isEditingName, setIsEditingName] = useState(false);

  // Auto Save State
  const [autoSaveStatus, setAutoSaveStatus] = useState<
    "saved" | "saving" | "unsaved"
  >("saved");
  const [lastSavedJson, setLastSavedJson] = useState<string | null>(null);

  useEffect(() => {
    if (projectData?.name) {
      setProjectName(projectData.name);
    }
  }, [projectData?.name]);

  const { actions, query, enabled, serializedData } = useEditor(
    (state, query) => ({
      canUndo: query.history.canUndo(),
      canRedo: query.history.canRedo(),
      enabled: state.options.enabled,
      serializedData: query.serialize(),
    }),
  );

  // --- AUTO SAVE LOGIC ---
  const onSaveRef = useRef(onSave);
  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const handleAutoSave = useCallback((json: string) => {
    setAutoSaveStatus("saving");
    if (onSaveRef.current) {
      onSaveRef.current(json, projectName, true); // true = isAutoSave
    }
    setLastSavedJson(json);
    setTimeout(() => setAutoSaveStatus("saved"), 1000);
  }, [projectName]);

  useEffect(() => {
    // lấy dữ liệu ban đầu
    if (lastSavedJson === null && serializedData) {
      setLastSavedJson(serializedData);
      return;
    }

    // Nếu dữ liệu thay đổi
    if (lastSavedJson !== null && serializedData !== lastSavedJson) {
      setAutoSaveStatus("unsaved");

      const timer = setTimeout(() => {
        handleAutoSave(serializedData);
      }, 3000); // 3 seconds debounce

      return () => clearTimeout(timer);
    }
  }, [serializedData, lastSavedJson, handleAutoSave]);

  const togglePreview = () => {
    // Nếu đang chuẩn bị vào chế độ Preview -> Bỏ chọn tất cả item
    if (enabled) {
      actions.selectNode([]);
    }

    // Toggle trạng thái enabled
    actions.setOptions((options) => (options.enabled = !enabled));
  };

  const handleSave = () => {
    if (onSave) {
      const json = query.serialize();
      onSave(json, projectName);
      // update last saved
      setLastSavedJson(json);
      setAutoSaveStatus("saved");
    }
  };

  // --- MENU ITEMS FOR MOBILE ---
  const handleMenuClick: MenuProps["onClick"] = (e) => {
    switch (e.key) {
      case "desktop":
        if (lockMobileDevice) return;
        setDevice("desktop");
        break;
      case "mobile":
        setDevice("mobile");
        break;
      case "preview":
        togglePreview();
        break;
      case "publish":
        setShowPublishModal(true);
        break;
      case "settings":
        setShowSettingsModal(true);
        break;
    }
  };

  const menuItems: MenuProps["items"] = [
    {
      key: "settings",
      icon: <Settings size={16} />,
      label: "Cài đặt SEO & Dự án",
    },
    { type: "divider" },
    {
      key: "device-group",
      label: "Thiết bị",
      type: "group",
      children: [
        {
          key: "desktop",
          icon: <Monitor size={16} />,
          label: "Giao diện Desktop",
          disabled: lockMobileDevice,
        },
        {
          key: "mobile",
          icon: <Smartphone size={16} />,
          label: "Giao diện Mobile",
        },
      ],
    },
    { type: "divider" },
    {
      key: "preview",
      icon: enabled ? <EyeOff size={16} /> : <Eye size={16} />,
      label: enabled ? "Kết thúc xem trước" : "Xem trước",
    },
    {
      key: "publish",
      icon: <Globe size={16} />,
      label: "Xuất bản",
    },
  ];

  return (
    <div className="editor-topbar h-14 bg-white border-b flex items-center justify-between py-2 px-2 md:px-4 shadow-sm z-50 relative gap-2 transition-colors">
      {/* LEFT: Back + Undo/Redo */}
      <div className="flex items-center gap-1 md:gap-3 shrink-0">
        <Button
          type="text"
          icon={<ArrowLeft size={18} />}
          onClick={() => navigate("/course-builder")}
          className="shrink-0"
        />

        <div className="flex intro-x items-center gap-1 border-l dark:border-gray-700 pl-2 md:pl-3 ml-1">
          <Button
            type="text"
            icon={<Undo size={18} />}
            disabled={!query.history.canUndo() || !enabled}
            onClick={() => actions.history.undo()}
            title="Hoàn tác (Ctrl+Z)"
          />
          <Button
            type="text"
            icon={<Redo size={18} />}
            disabled={!query.history.canRedo()}
            onClick={() => actions.history.redo()}
            title="Làm lại (Ctrl+Y)"
          />
        </div>
      </div>

      {/* MIDDLE: Name (Flex-1) */}
      <div className="flex-1 min-w-0 flex items-center justify-start ml-2">
        {isEditingName ? (
          <Input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            onBlur={() => setIsEditingName(false)}
            onPressEnter={() => setIsEditingName(false)}
            autoFocus
            className="w-full max-w-[300px] h-8 text-sm font-medium text-gray-700"
          />
        ) : (
          <div
            className="flex items-center gap-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 rounded px-2 py-1 transition-colors group overflow-hidden max-w-full"
            onClick={() => setIsEditingName(true)}
          >
            <span
              className="font-bold text-gray-700 dark:text-gray-200 truncate block transition-colors"
              title={projectName}
            >
              {projectName}
            </span>
            
            <span title="Đổi tên nhanh">
              <Edit2
                size={14}
                className="shrink-0 text-gray-400 group-hover:text-gray-600 opacity-0 group-hover:opacity-100 transition-all ml-1"
              />
            </span>
            {/* Auto Save Indicator */}
            <span className="shrink-0 text-[10px] md:text-xs text-gray-400 font-normal ml-1 md:ml-2 italic min-w-[40px] whitespace-nowrap">
              {autoSaveStatus === "saving"
                ? "Lưu..."
                : autoSaveStatus === "saved"
                  ? "Đã lưu"
                  : "Chưa lưu"}
            </span>
          </div>
        )}
      </div>

      {/* RIGHT: Actions */}
      <div className="flex items-center shrink-0 gap-2">
        {/* DESKTOP ONLY: Device Switcher */}
        <div className="hidden md:flex bg-gray-100 dark:bg-gray-800 p-1 rounded-md transition-colors mr-1">
          <button
            onClick={() => setDevice("desktop")}
            disabled={lockMobileDevice}
            title={
              lockMobileDevice
                ? "Mobile Only luôn dùng khung điện thoại"
                : "Giao diện Desktop"
            }
            className={`p-1.5 rounded transition-all ${
              device === "desktop"
                ? "bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400"
                : "text-gray-500 hover:text-blue-600 dark:hover:text-blue-400"
            } ${lockMobileDevice ? "cursor-not-allowed opacity-40" : ""}`}
          >
            <Monitor size={18} />
          </button>
          <button
            onClick={() => setDevice("mobile")}
            className={`p-1.5 rounded transition-all ${
              device === "mobile"
                ? "bg-white dark:bg-gray-700 shadow-sm text-blue-600 dark:text-blue-400"
                : "text-gray-500 hover:text-blue-600 dark:hover:text-blue-400"
            }`}
          >
            <Smartphone size={18} />
          </button>
        </div>

        <div className="hidden lg:flex items-center rounded-md border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
          {DESIGN_TYPE_LABEL[designType]}
        </div>

        {/* Nút cài đặt SEO (Luôn hiển thị) */}
        <Button
          className="hidden md:flex flex-row items-center gap-1"
          type="default"
          icon={<Settings size={16} />}
          onClick={() => setShowSettingsModal(true)}
        >
          <span>Cài đặt</span>
        </Button>

        {/* DESKTOP: Xem trước */}
        <Button
          className="hidden md:flex"
          type={enabled ? "default" : "primary"}
          icon={enabled ? <Eye size={16} /> : <EyeOff size={16} />}
          onClick={togglePreview}
        >
          <span>{enabled ? "Xem trước" : "Kết thúc"}</span>
        </Button>

        {/* Main Action (Always visible) */}
        <Button
          type="primary"
          icon={<Save size={16} />}
          onClick={() => handleSave()}
          loading={isSaving}
        >
          <span className="hidden lg:inline">Lưu nháp</span>
        </Button>

        {/* DESKTOP  */}
        <Button
          type="primary"
          className="hidden md:flex bg-green-600 hover:bg-green-700 border-green-600"
          icon={<Globe size={16} />}
          onClick={() => setShowPublishModal(true)}
        >
          <span>Xuất bản</span>
        </Button>

        {/* MOBILE */}
        <div className="md:hidden z-9999">
          <Dropdown
            menu={{ items: menuItems, onClick: handleMenuClick }}
            placement="bottomRight"
            trigger={["click"]}
          >
            <Button icon={<MoreHorizontal size={18} />} />
          </Dropdown>
        </div>
      </div>

      <PublishModal
        visible={showPublishModal}
        onClose={() => {
          actions.selectNode([]);
          setShowPublishModal(false);
        }}
        projectId={id || ""}
        initialSubdomain={projectData?.subdomain || ""}
      />

      <ProjectSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        projectId={id || ""}
        onSuccess={(updatedData) => {
          // Cập nhật lại state của Topbar nếu có đổi tên
          if (updatedData.name) {
            setProjectName(updatedData.name);
          }
        }}
      />
    </div>
  );
};
