import type { EditorRecord } from "../types";

const isEditorRecord = (value: unknown): value is EditorRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const resolveStyles = (
  props: EditorRecord,
  device: string,
  isHovered: boolean
): EditorRecord => {
  const { content, layout, style, children, ...rest } = props;

  const layoutRecord = isEditorRecord(layout) ? layout : {};
  const styleRecord = isEditorRecord(style) ? style : {};
  const contentRecord = isEditorRecord(content) ? content : {};
  const { mobile: _mobile, ...baseLayout } = layoutRecord;

  let finalProps: EditorRecord = { ...baseLayout };

  const layoutKeys = ["top", "left", "width", "height", "rotate", "position"];
  layoutKeys.forEach((key) => {
    if (finalProps[key] === undefined && props[key] !== undefined) {
      finalProps[key] = props[key];
    }
  });

  if (isEditorRecord(styleRecord.default)) {
    finalProps = { ...finalProps, ...styleRecord.default };
  }

  if (device === "mobile") {
    const mobileLayout = isEditorRecord(layoutRecord.mobile)
      ? layoutRecord.mobile
      : {};

    finalProps.left =
      mobileLayout.left !== undefined ? mobileLayout.left : "0px";
    finalProps.top = mobileLayout.top !== undefined ? mobileLayout.top : "0px";

    Object.keys(mobileLayout).forEach((key) => {
      if (mobileLayout[key] !== undefined) {
        finalProps[key] = mobileLayout[key];
      }
    });
  }

  if (isHovered && isEditorRecord(styleRecord.hover)) {
    finalProps = { ...finalProps, ...styleRecord.hover };
  }

  return { ...rest, children, ...contentRecord, ...finalProps };
};
