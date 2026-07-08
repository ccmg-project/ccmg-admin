// import component from libs
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { message, Spin } from "antd";

// core component
import { EditorCore } from "../components/EditorCore";

// import apis
import courseBuilderApi from "../api/courseBuilderApi";

// import module tools
import * as DefaultTools from "../components/EditorCore/components";

interface CourseBuilderPageProps {
  userData?: any;
  enabled?: boolean; // Cho phép override chế độ edit/view từ props
}

const CourseBuilderPage = ({ userData, enabled = true }: CourseBuilderPageProps) => {
  const { id } = useParams();

  // state quản lí dữ liệu thiết kế
  const [designData, setDesignData] = useState<string | null>(null);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(!!id);

  // fetch dữ liệu
  useEffect(() => {
    if (id) {
      const fetchProject = async () => {
        setIsLoading(true);
        try {
          const res: any = await courseBuilderApi.getProjectDetail(id);
          if (res.data) {
            setProjectInfo(res.data); // Lưu thông tin dự án
            const svData = res.data.draftDesignData;
            // Xử lý chuẩn hóa dữ liệu (string/object)
            if (svData) {
              const dataString =
                typeof svData === "object" ? JSON.stringify(svData) : svData;
              setDesignData(dataString);
            }
          }
        } catch (error) {
          console.error("Failed to fetch project detail", error);
        } finally {
          setIsLoading(false);
        }
      };
      fetchProject();
    } else {
      setIsLoading(false);
    }
  }, [id]);

  // hàm lưu dữ liệu
  const handleSave = async (
    jsonString: string,
    name?: string,
    isAutoSave?: boolean
  ) => {
    if (!id) return;
    try {
      const payload: any = { draftDesignData: jsonString };
      if (name) {
        payload.name = name;
      }

      await courseBuilderApi.updateProject(id, payload);

      // Chỉ hiện thông báo nếu lưu thủ công
      if (!isAutoSave) {
        message.success("Lưu dự án thành công");
      }

      // Update local state if name changed
      if (name && projectInfo) {
        setProjectInfo((prev: any) => ({ ...prev, name }));
      }
    } catch (error) {
      console.error("Failed to save project", error);
      if (!isAutoSave) {
        message.error("Lưu dự án thất bại");
      }
    }
  };

  if (isLoading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-gray-50">
        <div className="flex flex-col items-center gap-2">
          <Spin size="large" />
          <span className="text-gray-500 font-medium">
            Đang tải thiết kế...
          </span>
        </div>
      </div>
    );
  }

  // Merge dữ liệu user (mock) với thông tin project thật
  const mergedData = { ...userData, ...projectInfo };

  // ---- RENDER EDITOR CORE ---- //
  return (
    <EditorCore
      // dữ liệu
      json={designData}
      // hành động
      onSave={handleSave}
      // cấu hình
      enabledComponents={DefaultTools}
      config={{
        showSidebar: enabled,
        showTopbar: enabled,
      }}
      userData={mergedData}
    />
  );
};
export default CourseBuilderPage;
