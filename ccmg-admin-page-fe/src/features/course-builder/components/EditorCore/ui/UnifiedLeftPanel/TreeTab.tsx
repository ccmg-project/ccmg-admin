import { Tree } from "antd";

const TreeTab = ({ treeData, onSelect }: { treeData: any; onSelect: any }) => {
  return (
    <div className="h-[calc(100vh-200px)] overflow-y-auto p-4">
      <div className="mb-4">
        <p className="text-xs font-medium text-gray-600 mb-1 uppercase tracking-wide">
          Cấu trúc phân cấp
        </p>
        <p className="text-xs text-gray-400">
          Click vào phần tử để chọn và chỉnh sửa
        </p>
      </div>
      <Tree
        showLine
        defaultExpandAll
        treeData={treeData}
        onSelect={onSelect}
        className="custom-tree"
      />
    </div>
  );
};

export default TreeTab;
