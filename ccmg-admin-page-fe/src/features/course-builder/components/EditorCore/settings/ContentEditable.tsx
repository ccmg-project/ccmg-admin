import { useEditor } from "@craftjs/core";
import { useState, useRef, useEffect } from "react";
import ContentEditable, {
  type ContentEditableEvent,
} from "react-contenteditable";

type ContentEditableProps = {
  connect?: any;
  drag?: any;
  tagName: string;
  html: string;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  onChange: (value: string) => void;
  // Event handlers from useActionHandler
  onClick?: (e: any) => void;
  onMouseEnter?: (e: any) => void;
  onDoubleClick?: (e: any) => void;
  onMouseLeave?: (e: any) => void;
};

const ContentEditableComponent = ({
  connect,
  drag,
  tagName,
  html,
  style,
  className,
  id,
  onChange,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onDoubleClick: onDoubleClickAction,
}: ContentEditableProps) => {
  const [editable, setEditable] = useState(false);
  const contentRef = useRef<HTMLElement>(null);

  const { enabled } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));
  // Auto-focus when entering edit mode
  useEffect(() => {
    if (editable && contentRef.current) {
      contentRef.current.focus();

      // Place cursor at the end
      const range = document.createRange();
      const selection = window.getSelection();
      if (contentRef.current.childNodes.length > 0) {
        range.selectNodeContents(contentRef.current);
        range.collapse(false);
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  }, [editable]);

  const handleDoubleClick = (e: any) => {
    // In edit mode: allow entering edit state
    if (enabled) {
      e.stopPropagation();
      setEditable(true);
    }
    // In preview mode: execute action handler if provided
    else if (onDoubleClickAction) {
      onDoubleClickAction(e);
    }
  };

  const handleBlur = () => {
    setEditable(false);
  };

  const handleChange = (evt: ContentEditableEvent) => {
    const value = evt.target.value;

    if (value === "<br>" || value === "<br/>" || value === "&nbsp;") {
      onChange("");
    } else {
      onChange(value);
    }
  };

  const handleMouseDown = (e: any) => {
    if (enabled) {
      e.stopPropagation();
      if (!editable && onClick) {
        onClick(e);
      }
    }
  };
  return (
    <ContentEditable
      innerRef={(ref: HTMLElement | null) => {
        contentRef.current = ref;
        if (ref && connect) {
          connect(ref);
        }
      }}
      tagName={tagName}
      disabled={!editable}
      onChange={handleChange}
      onMouseDown={handleMouseDown}
      onDoubleClick={handleDoubleClick}
      onBlur={handleBlur}
      onClick={(e: any) => {
        if (enabled && !editable && onClick) {
          onClick(e);
          return;
        }

        if (enabled && editable) {
          e.stopPropagation();
          return;
        }

        // Only execute action handlers in preview mode
        if (!enabled && onClick) {
          onClick(e);
        }
      }}
      onMouseEnter={(e: any) => {
        // Only execute action handlers in preview mode
        if (!enabled && onMouseEnter) {
          onMouseEnter(e);
        }
      }}
      onMouseLeave={(e: any) => {
        // Only execute action handlers in preview mode
        if (!enabled && onMouseLeave) {
          onMouseLeave(e);
        }
      }}
      id={id || undefined}
      className={`
        editor-content-editable
        ${className || ""} 
        transition-colors box-border
        ${
          enabled
            ? editable
              ? "cursor-text outline-none !border-dashed !border-blue-500" // khi đang gõ text
              : "cursor-move hover:border-blue-500" // khi hover
            : "cursor-pointer"
        }
      `}
      style={{
        display: "flex",
        minWidth: "50px",
        minHeight: "1em",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflowWrap: "anywhere",
        wordBreak: "break-word",
        whiteSpace: "pre-wrap",
        // position: "absolute",
        ...style,
      }}
      html={html}
    />
  );
};

export default ContentEditableComponent;
