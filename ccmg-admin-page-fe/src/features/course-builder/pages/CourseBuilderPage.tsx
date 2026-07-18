// import component from libs
import { useEffect, useState, useRef } from "react";
import { useLocation, useParams } from "react-router-dom";
import { message, Spin } from "antd";

// core component
import { EditorCore } from "../components/EditorCore";

// import apis
import courseBuilderApi from "../api/courseBuilderApi";
import {
  extractEditorMetadata,
  getDefaultDesignType,
  injectEditorMetadata,
  normalizeDesignType,
  stripEditorMetadata,
} from "features/course-builder/constants/editorDesign";
import type {
  CourseBuilderNavigationState,
  DesignType,
} from "features/course-builder/types/editorDesign";

// import module tools
import * as DefaultTools from "../components/EditorCore/components";

interface CourseBuilderPageProps {
  userData?: any;
  enabled?: boolean; // Cho phép override chế độ edit/view từ props
}

const CourseBuilderPage = ({ userData, enabled = true }: CourseBuilderPageProps) => {
  const { id } = useParams();
  const location = useLocation();
  const navigationState = location.state as CourseBuilderNavigationState | null;

  // state quản lí dữ liệu thiết kế
  const [designData, setDesignData] = useState<string | null>(null);
  const [designType, setDesignType] = useState<DesignType>(() =>
    normalizeDesignType(navigationState?.designType)
  );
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
            // Tương tự Dashboard, dữ liệu project nằm lồng trong res.data.data (do interceptor)
            const projectData = res.data.data || res.data;
            
            setProjectInfo(projectData); // Lưu thông tin dự án
            const svData = projectData.draftDesignData;
            
            // Trực tiếp gán dữ liệu chuỗi từ backend trả về (đã loại bỏ tương thích ngược object)
            // Đảm bảo dữ liệu là chuỗi hợp lệ và không rỗng
            if (svData && typeof svData === "string" && svData.trim() !== "" && svData.trim() !== "{}") {
              const metadata = extractEditorMetadata(svData);
              setDesignType(normalizeDesignType(metadata.designType));
              setDesignData(stripEditorMetadata(svData) || null);
            } else {
              // Xử lý case project mới hoặc project chưa có bất kỳ nội dung thiết kế nào
              setDesignData(null);
              setDesignType(getDefaultDesignType());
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
  // Sử dụng ref để theo dõi ID hiện tại và trạng thái đang tạo mới
  // Điều này giúp ngăn chặn lỗi auto-save gọi liên tục tạo ra nhiều project mới
  // trong lúc chờ API phản hồi hoặc chờ React Router chuyển trang
  const currentIdRef = useRef<string | undefined>(id);
  const isCreatingRef = useRef<boolean>(false);

  useEffect(() => {
    currentIdRef.current = id;
  }, [id]);

  // hàm lưu dữ liệu
  const handleSave = async (
    jsonString: string,
    name?: string,
    isAutoSave?: boolean
  ) => {
    // Luôn sử dụng ID mới nhất từ ref để tránh closure capture giá trị cũ (stale state)
    const targetId = currentIdRef.current;
    
    try {
      // Backend hiện tại đã được cấu hình để nhận trực tiếp chuỗi JSON cho draftDesignData
      // Không cần phải parse sang Object nữa để đảm bảo hiệu suất và tránh lỗi tương thích
      const payload: any = {};
      
      // Chỉ gửi nội dung thiết kế nếu có dữ liệu hợp lệ
      if (jsonString && jsonString.trim() !== "") {
        payload.draftDesignData = injectEditorMetadata(jsonString, {
          designType,
        });
      }
      
      // Cập nhật tên dự án nếu được truyền vào
      if (name) {
        payload.name = name;
      }

      if (targetId) {
        // Cập nhật dự án hiện có
        await courseBuilderApi.updateProject(targetId, payload);

        // Chỉ hiện thông báo nếu lưu thủ công
        if (!isAutoSave) {
          message.success("Lưu dự án thành công");
        }

        // Update local state if name changed
        if (name && projectInfo) {
          setProjectInfo((prev: any) => ({ ...prev, name }));
        }
      } else {
        // Nếu đang trong quá trình tạo mới thì bỏ qua các request lưu nháp tiếp theo
        if (isCreatingRef.current) return;
        
        isCreatingRef.current = true;
        
        try {
          // Tạo dự án mới: API createProject chỉ nhận name, không nhận draftDesignData
          const isDefaultName = !name || name === "Untitled Project";
          const finalName = isDefaultName 
            ? `Untitled Project #${Math.floor(Math.random() * 10000)}` 
            : name;
            
          const createPayload = { name: finalName };
          const res: any = await courseBuilderApi.createProject(createPayload);
          
          // Xử lý dữ liệu lồng 2 cấp của interceptor
          const createdProject = res?.data?.data || res?.data;
          const newId = createdProject?.id || createdProject?._id;
          
          if (newId) {
            // Ngay lập tức gán ID mới vào ref để các luồng auto-save tiếp theo sẽ gọi vào luồng update
            currentIdRef.current = newId;
            
            // Gọi API update để lưu dữ liệu nháp (truyền Object)
            await courseBuilderApi.updateProject(newId, { draftDesignData: payload.draftDesignData });

            if (!isAutoSave) {
              message.success("Tạo dự án mới thành công");
            }
            
            // Thay đổi URL mà không làm component bị unmount (không flicker giao diện)
            window.history.replaceState(null, '', `/course-builder/editor/${newId}`);
          }
        } finally {
          // Luôn luôn mở khóa dù có lỗi hay không
          isCreatingRef.current = false;
        }
      }
    } catch (error: any) {
      console.error("Failed to save project", error);
      if (!isAutoSave) {
        const errorMsg = error?.message || "Lưu dự án thất bại";
        // Convert some common English errors to Vietnamese for better UX
        const displayMsg = errorMsg === "Project name already exists" 
          ? "Tên dự án đã tồn tại, vui lòng đổi tên khác ở thanh trên cùng!" 
          : errorMsg;
          
        message.error(displayMsg);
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
  const mergedData = {
    ...userData,
    name: navigationState?.projectName || userData?.name,
    ...projectInfo,
  };

  // ---- RENDER EDITOR CORE ---- //
  return (
    <EditorCore
      // dữ liệu
      json={designData}
      // hành động
      onSave={handleSave}
      designType={designType}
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
