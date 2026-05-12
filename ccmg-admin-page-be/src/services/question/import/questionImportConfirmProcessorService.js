import { sanitizeId } from '../core/questionSharedService.js';

// Xử lý bước xác nhận import từ dữ liệu preview.
// Hàm này giữ nguyên nhánh nghiệp vụ direct/approval_queue để service chính chỉ còn vai trò điều phối.
export const processMultipleChoiceImportConfirmQueue = async ({
  previewData,
  sanitizedCategory,
  mode,
  persistHandler,
  editorInfo,
  currentBatchId,
  existingQuestionMap,
  pendingRequestIndex,
  executeUpdate,
  executeCreate,
  helpers = {},
}) => {
  const {
    CHANGE_OPERATION,
    sanitizeMultipleChoiceOptions,
    buildMultipleChoiceDuplicateKey,
    buildOptionStateForCompare,
    resolveImportCandidateByContentKey,
    buildPendingRequestBlockedMessage,
    resolveMultipleChoiceDuplicateDecisionByMap,
    getExistingQuestionChangeDecision,
    buildQuestionCandidateForImportMap,
    upsertCandidateListByContentKey,
  } = helpers;

  // Với request import cùng batch, không tự chặn lẫn nhau ở bước confirm.
  const isBlockingPendingRequest = (pendingRequest) => {
    if (!pendingRequest) return false;
    const pendingBatchId = sanitizeId(pendingRequest?.batchId);
    if (currentBatchId && pendingBatchId && pendingBatchId === currentBatchId) {
      return false;
    }
    return true;
  };

  // Dùng metadata từ preview để giữ thông điệp cập nhật ổn định giữa preview và confirm.
  const buildChangedFieldsFromPreviewMeta = (updateFields = {}) => {
    const changedFields = [];
    if (updateFields?.options) changedFields.push('danh sách đáp án');
    if (updateFields?.correctAnswer) changedFields.push('đáp án đúng');
    if (updateFields?.explanation) changedFields.push('giải thích');
    if (updateFields?.status) changedFields.push('trạng thái');
    if (updateFields?.isLawUpdating) changedFields.push('sửa đổi');
    if (updateFields?.isPriority) changedFields.push('ưu tiên');
    return changedFields;
  };

  const results = Array.isArray(previewData?.results)
    ? previewData.results.map((item) => ({ ...item }))
    : [];
  const resultByRowIndex = new Map(results.map((item) => [item.rowIndex, item]));
  const seenRowFingerprintsInConfirm = new Set();
  const seenUpdateTargetIdsInConfirm = new Set();

  let importedCount = 0;
  let createdCount = 0;
  let updatedCount = 0;
  let queuedCount = 0;

  for (const item of previewData?.importQueue || []) {
    const resultItem = resultByRowIndex.get(item.rowIndex);
    const previewAction = item?.action === 'update' ? 'update' : 'create';
    const payload = {
      ...item.payload,
      options: sanitizeMultipleChoiceOptions(item?.payload?.options),
      ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
    };
    const duplicateKey = buildMultipleChoiceDuplicateKey(payload.content, payload.options);

    if (!duplicateKey) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = 'Dữ liệu câu hỏi không hợp lệ khi xác nhận import.';
      }
      continue;
    }

    const incomingOptionState = buildOptionStateForCompare(payload.options);
    const rowFingerprint = `${duplicateKey}::${incomingOptionState.textSignature}::${incomingOptionState.correctSignature}`;
    if (seenRowFingerprintsInConfirm.has(rowFingerprint)) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = 'Câu hỏi bị trùng trong phiên xác nhận import.';
      }
      continue;
    }

    if (mode === 'approval_queue') {
      const previewTargetId = sanitizeId(item?.targetId);
      const resolvedUpdateTargetId = previewAction === 'update'
        ? sanitizeId(
          resolveImportCandidateByContentKey({
            existingQuestionMap,
            duplicateKey,
            payload,
            preferredTargetId: previewTargetId,
            requireTestTarget: true,
          })?.id
        )
        : '';
      const blockingPendingRequest = (
        pendingRequestIndex.byDuplicateKey.get(duplicateKey)
        || (previewAction === 'update' && resolvedUpdateTargetId
          ? pendingRequestIndex.byTargetId.get(resolvedUpdateTargetId)
          : null)
      );
      if (isBlockingPendingRequest(blockingPendingRequest)) {
        if (resultItem) {
          resultItem.status = 'skip';
          resultItem.message = buildPendingRequestBlockedMessage(blockingPendingRequest);
        }
        seenRowFingerprintsInConfirm.add(rowFingerprint);
        continue;
      }

      if (
        previewAction === 'update'
        && resolvedUpdateTargetId
        && seenUpdateTargetIdsInConfirm.has(resolvedUpdateTargetId)
      ) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có.';
        }
        continue;
      }

      try {
        if (previewAction === 'update') {
          if (!resolvedUpdateTargetId) {
            const error = new Error('Thiếu targetId để cập nhật câu hỏi khi xác nhận import.');
            error.status = 400;
            throw error;
          }

          await persistHandler({
            operation: 'UPDATE',
            targetId: resolvedUpdateTargetId,
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queuedCount += 1;
          updatedCount += 1;
          pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
            requestId: '',
            operation: CHANGE_OPERATION.UPDATE,
            targetId: resolvedUpdateTargetId,
            batchId: currentBatchId,
          });
          pendingRequestIndex.byTargetId.set(resolvedUpdateTargetId, {
            requestId: '',
            operation: CHANGE_OPERATION.UPDATE,
            targetId: resolvedUpdateTargetId,
            batchId: currentBatchId,
          });
          seenUpdateTargetIdsInConfirm.add(resolvedUpdateTargetId);

          if (resultItem) {
            const changedFields = buildChangedFieldsFromPreviewMeta(item?.updateFields);
            const suffix = changedFields.length > 0 ? ` ${changedFields.join(' và ')}` : '';
            resultItem.message = `Đã gửi duyệt cập nhật${suffix}`;
          }
        } else {
          await persistHandler({
            operation: 'CREATE',
            targetId: '',
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queuedCount += 1;
          createdCount += 1;
          pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
            requestId: '',
            operation: CHANGE_OPERATION.CREATE,
            targetId: '',
            batchId: currentBatchId,
          });
          if (resultItem) {
            resultItem.message = 'Đã gửi duyệt tạo mới';
          }
        }

        seenRowFingerprintsInConfirm.add(rowFingerprint);
      } catch (error) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
        }
      }

      continue;
    }

    const duplicateDecision = resolveMultipleChoiceDuplicateDecisionByMap({
      content: payload.content,
      options: payload.options,
      existingQuestionMap,
    });
    const existingQuestion = duplicateDecision.matchedCandidate || null;
    const existingTargetId = sanitizeId(existingQuestion?.id);
    const resolvedTargetIdForPendingCheck = sanitizeId(
      previewAction === 'update' ? (item?.targetId || existingTargetId) : existingTargetId
    );
    const blockingPendingRequest = mode === 'approval_queue'
      ? (
        pendingRequestIndex.byDuplicateKey.get(duplicateKey)
        || (resolvedTargetIdForPendingCheck
          ? pendingRequestIndex.byTargetId.get(resolvedTargetIdForPendingCheck)
          : null)
      )
      : null;
    if (isBlockingPendingRequest(blockingPendingRequest)) {
      if (resultItem) {
        resultItem.status = 'skip';
        resultItem.message = buildPendingRequestBlockedMessage(blockingPendingRequest);
      }
      seenRowFingerprintsInConfirm.add(rowFingerprint);
      continue;
    }
    // Ưu tiên metadata từ preview để giữ đúng ý nghĩa người dùng có nhập dữ liệu hay không.
    const hasLawUpdatingInput = Boolean(item?.inputMeta?.hasLawUpdatingInput || item?.updateFields?.isLawUpdating);
    const hasPriorityInput = Boolean(item?.inputMeta?.hasPriorityInput || item?.updateFields?.isPriority);
    const hasExplanationInput = Boolean(item?.inputMeta?.hasExplanationInput || item?.updateFields?.explanation);
    const hasStatusColumn = Boolean(item?.inputMeta?.hasStatusColumn || item?.updateFields?.status);
    const normalizedLawUpdating = Boolean(payload.isLawUpdating);
    const normalizedPriority = Boolean(payload.isPriority);

    let action = previewAction;
    let resolvedUpdateTargetId = '';
    let changedFields = [];
    let explanationChanged = false;
    let lawUpdatingChanged = false;
    let priorityChanged = false;

    // Nếu preview đánh dấu CREATE nhưng confirm đã có bản ghi trùng, tự chuyển sang UPDATE/SKIP.
    if (existingQuestion) {
      if (existingTargetId && seenUpdateTargetIdsInConfirm.has(existingTargetId)) {
        if (resultItem) {
          resultItem.status = 'error';
          resultItem.message = 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có.';
        }
        continue;
      }

      if (mode === 'approval_queue' && existingQuestion.existsInProduction && !existingQuestion.existsInTest) {
        if (resultItem) {
          resultItem.status = 'skip';
          resultItem.message = 'Đã tồn tại trên production nhưng chưa đồng bộ sang server test, tạm thời bỏ qua.';
        }
        seenRowFingerprintsInConfirm.add(rowFingerprint);
        continue;
      }

      const decision = getExistingQuestionChangeDecision({
        existingQuestion,
        explanation: payload.explanation || '',
        status: payload.status,
        hasStatusColumn,
        isLawUpdating: normalizedLawUpdating,
        isPriority: normalizedPriority,
        hasLawUpdatingInput,
        hasPriorityInput,
        hasExplanationInput,
        optionComparison: duplicateDecision.comparison || null,
      });
      explanationChanged = decision.explanationChanged;
      lawUpdatingChanged = decision.lawUpdatingChanged;
      priorityChanged = decision.priorityChanged;
      changedFields = decision.changedFields;

      if (action === 'create') {
        if (!changedFields.length) {
          if (resultItem) {
            resultItem.status = 'skip';
            resultItem.message = 'Đã tồn tại (trùng theo nội dung và đáp án), không có dữ liệu cần cập nhật nên bỏ qua.';
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          continue;
        }
        action = 'update';
        resolvedUpdateTargetId = existingTargetId;
      }
    }

    try {
      if (action === 'update') {
        const targetId = sanitizeId(
          item?.targetId
          || resolvedUpdateTargetId
          || (mode === 'approval_queue' && existingQuestion?.existsInTest ? existingTargetId : '')
          || (mode !== 'approval_queue' ? existingTargetId : '')
        );
        if (!targetId) {
          const error = new Error(
            mode === 'approval_queue' && existingQuestion?.existsInProduction && !existingQuestion?.existsInTest
              ? 'Không thể cập nhật: câu hỏi đã có trên production nhưng chưa có trên server test.'
              : 'Không tìm thấy câu hỏi đích để cập nhật khi xác nhận import.'
          );
          error.status = mode === 'approval_queue' ? 409 : 404;
          throw error;
        }

        if (!changedFields.length && existingQuestion) {
          const decision = getExistingQuestionChangeDecision({
            existingQuestion,
            explanation: payload.explanation || '',
            status: payload.status,
            hasStatusColumn,
            isLawUpdating: normalizedLawUpdating,
            isPriority: normalizedPriority,
            hasLawUpdatingInput,
            hasPriorityInput,
            hasExplanationInput,
            optionComparison: duplicateDecision.comparison || null,
          });
          explanationChanged = decision.explanationChanged;
          lawUpdatingChanged = decision.lawUpdatingChanged;
          priorityChanged = decision.priorityChanged;
          changedFields = decision.changedFields;
        }

        if (existingQuestion && !changedFields.length) {
          if (resultItem) {
            resultItem.status = 'skip';
            resultItem.message = 'Dữ liệu cập nhật đã trùng với hiện tại, bỏ qua cập nhật.';
          }
          seenRowFingerprintsInConfirm.add(rowFingerprint);
          continue;
        }

        if (resultItem && previewAction === 'create' && resultItem.status === 'ok') {
          resultItem.status = 'warning';
        }

        if (!explanationChanged && existingQuestion) {
          payload.explanation = existingQuestion.explanation || '';
        }
        if (!lawUpdatingChanged && existingQuestion) {
          payload.isLawUpdating = Boolean(existingQuestion.isLawUpdating);
        }
        if (!priorityChanged && existingQuestion) {
          payload.isPriority = Boolean(existingQuestion.isPriority);
        }

        if (mode === 'approval_queue') {
          await persistHandler({
            operation: 'UPDATE',
            targetId,
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queuedCount += 1;
          updatedCount += 1;
          pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
            requestId: '',
            operation: CHANGE_OPERATION.UPDATE,
            targetId,
            batchId: currentBatchId,
          });
          pendingRequestIndex.byTargetId.set(targetId, {
            requestId: '',
            operation: CHANGE_OPERATION.UPDATE,
            targetId,
            batchId: currentBatchId,
          });
        } else {
          await executeUpdate({
            category: sanitizedCategory,
            targetId,
            payload,
            editorInfo,
          });
          importedCount += 1;
          updatedCount += 1;
        }

        const updatedCandidate = buildQuestionCandidateForImportMap({
          id: targetId,
          payload,
          fallback: existingQuestion,
          source: existingQuestion?.source || (mode === 'approval_queue' ? 'test' : 'production'),
        });
        if (updatedCandidate) {
          upsertCandidateListByContentKey(existingQuestionMap, updatedCandidate.contentKey, updatedCandidate);
        }
        seenRowFingerprintsInConfirm.add(rowFingerprint);
        seenUpdateTargetIdsInConfirm.add(targetId);
        if (resultItem) {
          const suffix = changedFields.length > 0 ? ` ${changedFields.join(' và ')}` : '';
          resultItem.message = mode === 'approval_queue' ? `Đã gửi duyệt cập nhật${suffix}` : `Đã cập nhật${suffix}`;
        }
      } else {
        if (existingQuestion) {
          if (resultItem) {
            resultItem.status = 'error';
            resultItem.message =
              mode === 'approval_queue' && existingQuestion.existsInProduction && !existingQuestion.existsInTest
                ? 'Câu hỏi đã tồn tại trên production nhưng chưa đồng bộ sang server test (trùng theo nội dung và đáp án).'
                : 'Câu hỏi trắc nghiệm đã tồn tại (trùng theo nội dung và đáp án).';
          }
          continue;
        }

        if (mode === 'approval_queue') {
          await persistHandler({
            operation: 'CREATE',
            targetId: '',
            payload,
            rowIndex: item.rowIndex,
            stt: item.stt,
          });
          queuedCount += 1;
          createdCount += 1;
          pendingRequestIndex.byDuplicateKey.set(duplicateKey, {
            requestId: '',
            operation: CHANGE_OPERATION.CREATE,
            targetId: '',
            batchId: currentBatchId,
          });
        } else {
          const createdQuestion = await executeCreate({
            category: sanitizedCategory,
            payload,
            editorInfo,
          });
          importedCount += 1;
          createdCount += 1;
          const createdCandidate = buildQuestionCandidateForImportMap({
            id: sanitizeId(createdQuestion?.id),
            payload,
            source: 'production',
          });
          if (createdCandidate) {
            upsertCandidateListByContentKey(existingQuestionMap, createdCandidate.contentKey, createdCandidate);
          }
        }
        seenRowFingerprintsInConfirm.add(rowFingerprint);
        if (resultItem) {
          resultItem.message = mode === 'approval_queue' ? 'Đã gửi duyệt tạo mới' : 'Đã lưu';
        }
      }
    } catch (error) {
      if (resultItem) {
        resultItem.status = 'error';
        resultItem.message = error.message || 'Không thể xử lý câu hỏi import.';
      }
    }
  }

  return {
    results,
    importedCount,
    createdCount,
    updatedCount,
    queuedCount,
  };
};
