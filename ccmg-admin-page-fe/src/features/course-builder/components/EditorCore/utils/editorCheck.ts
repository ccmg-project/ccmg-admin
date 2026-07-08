export const isLastSection = (query: any, id: string): boolean => {
  if (!id) return false;

  const node = query.node(id).get();

  // 1. Kiểm tra xem node có phải là Section không
  const isSection =
    node.data.displayName === "Section" || node.data.name === "Section";

  // Nếu không phải Section thì cho phép xóa
  if (!isSection) return false;

  // 2. Lấy node cha
  const parentId = node.data.parent;
  if (!parentId) return false; 

  const parentNode = query.node(parentId).get();

  // 3. Đếm số lượng Section anh em
  const sectionCount = parentNode.data.nodes.filter((childId: string) => {
    const childNode = query.node(childId).get();
    return (
      childNode.data.displayName === "Section" ||
      childNode.data.name === "Section"
    );
  }).length;

  // 4. Nếu <= 1 thì đây là section cuối cùng -> TRUE
  return sectionCount <= 1;
};
