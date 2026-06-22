import React from 'react';
import { Row, Col, Spin } from 'antd';
import ExamHeader from './ExamCreation/ExamHeader';
import QuestionPoolCard from './ExamCreation/QuestionPoolCard';
import ExamConfigCard from './ExamCreation/ExamConfigCard';
import SelectedQuestionsCard from './ExamCreation/SelectedQuestionsCard';
import ImportErrorModal from './ImportErrorModal/ImportErrorModal';
import { useExamCreation } from '../hooks/useExamCreation';

const ExamCreationPage: React.FC = () => {
  const state = useExamCreation();

  if (state.isLoadingExam) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Spin size="large" />
        <div style={{ marginTop: 16 }}>Đang tải thông tin bộ đề...</div>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 1600, margin: '0 auto' }}>
      <ExamHeader
        isViewMode={state.isViewMode}
        isEditMode={state.isEditMode}
        questionType={state.questionType}
        category={state.category}
        onTypeChange={state.handleTypeChange}
        onCategoryChange={state.handleCategoryChange}
      />

      <Row gutter={[24, 24]}>
        {/* Cột trái: Kho câu hỏi */}
        <Col xs={24} lg={14} xl={15}>
          <QuestionPoolCard
            isViewMode={state.isViewMode}
            questionsCount={state.questions.length}
            filteredQuestions={state.filteredQuestions}
            isLoadingPool={state.isLoadingPool}
            selectedIds={state.selectedIds}
            searchTerm={state.searchTerm}
            setSearchTerm={state.setSearchTerm}
            poolTopicFilter={state.poolTopicFilter}
            setPoolTopicFilter={state.setPoolTopicFilter}
            questionType={state.questionType}
            availableTopicOptions={state.availableTopicOptions}
            isImporting={state.isImporting}
            isRandomizing={state.isRandomizing}
            randomButtonLabel={state.randomButtonLabel}
            handleImportDocx={state.handleImportDocx}
            handleRandomSelect={state.handleRandomSelect}
            refetch={state.refetch}
            toggleSelection={state.toggleSelection}
            handleSelectAll={state.handleSelectAll}
          />
        </Col>

        {/* Cột phải: Cấu hình và câu đã chọn */}
        <Col xs={24} lg={10} xl={9}>
          <ExamConfigCard
            name={state.name}
            duration={state.duration}
            nameError={state.nameError}
            isViewMode={state.isViewMode}
            onNameChange={state.handleNameChange}
            onDurationChange={state.setDuration}
          />
          <SelectedQuestionsCard
            isViewMode={state.isViewMode}
            isEditMode={state.isEditMode}
            selectedQuestions={state.selectedQuestions}
            filteredSelectedQuestions={state.filteredSelectedQuestions}
            nameError={state.nameError}
            isCheckingName={state.isCheckingName}
            isSubmitting={state.isSubmitting}
            selectedSearchTerm={state.selectedSearchTerm}
            setSelectedSearchTerm={state.setSelectedSearchTerm}
            handleSave={state.handleSave}
            removeFromSelection={state.removeFromSelection}
            clearSelection={state.clearSelection}
          />
        </Col>
      </Row>

      <ImportErrorModal
        open={state.missingQuestions.length > 0}
        onClose={() => state.setMissingQuestions([])}
        missingQuestions={state.missingQuestions}
      />

      <style>{`
        .hover-row-effect > td {
          padding: 8px 12px !important;
        }
        .hover-row-effect:hover > td {
          background-color: var(--bg-surface-soft) !important;
          transition: background-color 0.3s ease;
        }
        .selected-question-item:hover {
          background-color: var(--bg-surface) !important;
          box-shadow: 0 2px 12px rgba(0,0,0,0.08) !important;
          border-color: #1890ff !important;
        }
      `}</style>
    </div>
  );
};

export default ExamCreationPage;
