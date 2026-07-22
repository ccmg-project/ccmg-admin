import type { EditorQueryLike } from "../types";

export const isLastSection = (query: EditorQueryLike, id: string): boolean => {
  if (!id) return false;

  const node = query.node(id).get();
  const nodeData = node.data;
  if (!nodeData) return false;

  // 1. Kiểm tra xem node có phải là Section không
  const isSection =
    nodeData.displayName === "Section" || nodeData.name === "Section";

  // Nếu không phải Section thì cho phép xóa
  if (!isSection) return false;

  // 2. Lấy node cha
  const parentId = nodeData.parent;
  if (!parentId) return false; 

  const parentNode = query.node(parentId).get();
  const siblingIds = parentNode.data?.nodes || [];

  // 3. Đếm số lượng Section anh em
  const sectionCount = siblingIds.filter((childId: string) => {
    const childNode = query.node(childId).get();
    const childData = childNode.data;
    return (
      childData?.displayName === "Section" ||
      childData?.name === "Section"
    );
  }).length;

  // 4. Nếu <= 1 thì đây là section cuối cùng -> TRUE
  return sectionCount <= 1;
};
