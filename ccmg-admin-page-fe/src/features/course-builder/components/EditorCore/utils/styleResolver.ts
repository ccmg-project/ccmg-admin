// utils/styleResolver.ts
export const resolveStyles = (
  props: any,
  device: string,
  isHovered: boolean
) => {
  const { content, layout, style, children, ...rest } = props;

  // 1. Khởi tạo finalProps từ LAYOUT gốc (top, left, width, height...)
  const { mobile, ...baseLayout } = layout || {};

  let finalProps = { ...baseLayout };

  const layoutKeys = ["top", "left", "width", "height", "rotate", "position"];
  layoutKeys.forEach((key) => {
    if (finalProps[key] === undefined && props[key] !== undefined) {
      finalProps[key] = props[key];
    }
  });

  // 2. Merge Base Styles (style.default)
  finalProps = { ...finalProps, ...style?.default };

  // 3. Merge Mobile styles/layout if device is mobile
  if (device === "mobile") {
    const mobileLayout = layout?.mobile || {};

    // reset về 0 nếu không có top/left
    finalProps.left =
      mobileLayout.left !== undefined ? mobileLayout.left : "0px";
    finalProps.top = mobileLayout.top !== undefined ? mobileLayout.top : "0px";

    // Merge các thuộc tính còn lại (zIndex, height, display...)
    Object.keys(mobileLayout).forEach((key) => {
      if (mobileLayout[key] !== undefined) {
        finalProps[key] = mobileLayout[key];
      }
    });
  }

  // 4. Merge Hover styles if hovered
  if (isHovered && style?.hover) {
    finalProps = { ...finalProps, ...style.hover };
  }

  // Combine content + finalProps + children + rest
  return { ...rest, children, ...content, ...finalProps };
};
