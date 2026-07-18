import { Alert, Button, Input, Modal, Typography } from "antd";
import { useState } from "react";

import { DESIGN_TYPE_OPTIONS } from "features/course-builder/constants/editorDesign";
import type { DesignType } from "features/course-builder/types/editorDesign";

type CourseBuilderCreateModalProps = {
  open: boolean;
  onCancel: () => void;
  onConfirm: (values: { name?: string; designType: DesignType }) => void;
};

const CourseBuilderCreateModal = ({
  open,
  onCancel,
  onConfirm,
}: CourseBuilderCreateModalProps) => {
  const [name, setName] = useState("");
  const [selectedDesignType, setSelectedDesignType] =
    useState<DesignType | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const resetState = () => {
    setName("");
    setSelectedDesignType(null);
    setIsSubmitting(false);
    setErrorMessage(null);
  };

  const handleCancel = () => {
    resetState();
    onCancel();
  };

  const handleConfirm = () => {
    if (!selectedDesignType || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      onConfirm({
        name: name.trim() || undefined,
        designType: selectedDesignType,
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create landing page. Please try again.",
      );
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      title={
        <div>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Tao Landing Page
          </Typography.Title>
          <Typography.Text type="secondary">
            Nhap thong tin va chon kieu thiet ke truoc khi vao editor.
          </Typography.Text>
        </div>
      }
      open={open}
      onCancel={handleCancel}
      footer={[
        <Button key="cancel" disabled={isSubmitting} onClick={handleCancel}>
          Huy bo
        </Button>,
        <Button
          key="create"
          type="primary"
          disabled={!selectedDesignType}
          loading={isSubmitting}
          onClick={handleConfirm}
        >
          Tao Landing Page
        </Button>,
      ]}
      width={640}
      destroyOnClose
    >
      <div className="mt-6 flex flex-col gap-5">
        {errorMessage && <Alert type="error" message={errorMessage} showIcon />}

        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-gray-800">
            Ten Landing Page
          </span>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nhap ten Landing Page"
            size="large"
            disabled={isSubmitting}
          />
        </label>

        <div className="flex flex-col gap-3">
          <span className="text-sm font-semibold text-gray-800">
            Kieu thiet ke
          </span>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {DESIGN_TYPE_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = selectedDesignType === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setSelectedDesignType(option.value)}
                  className={`flex min-h-[88px] items-center gap-3 rounded-lg border bg-white p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                    isSelected
                      ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                      : "border-gray-200 text-gray-700 hover:border-blue-300 hover:bg-blue-50"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${
                      isSelected
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    <Icon size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">
                      {option.label}
                    </span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default CourseBuilderCreateModal;
