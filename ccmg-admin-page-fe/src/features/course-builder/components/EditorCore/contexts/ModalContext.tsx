import React, {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";

interface ModalContextType {
  activeModalId: string | null;
  openModal: (modalId: string) => void;
  closeModal: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const ModalProvider = ({ children }: { children: ReactNode }) => {
  const [activeModalId, setActiveModalId] = useState<string | null>(null);

  const openModal = (modalId: string) => {
    setActiveModalId(modalId);
  };

  const closeModal = () => {
    setActiveModalId(null);
  };

  // Listen for openModal events from actionExecutor
  React.useEffect(() => {
    const handleOpenModal = (event: Event) => {
      const customEvent = event as CustomEvent<{ modalId: string }>;
      openModal(customEvent.detail.modalId);
    };

    window.addEventListener("openModal", handleOpenModal);
    window.addEventListener("closeModal", closeModal);
    return () => {
      window.removeEventListener("openModal", handleOpenModal);
      window.removeEventListener("closeModal", closeModal);
    };
  }, []);

  return (
    <ModalContext.Provider value={{ activeModalId, openModal, closeModal }}>
      {children}
    </ModalContext.Provider>
  );
};

export const useModal = () => {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error("useModal must be used within ModalProvider");
  }
  return context;
};
