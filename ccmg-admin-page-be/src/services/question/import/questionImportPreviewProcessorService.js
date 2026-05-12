import {
  sanitizeId,
  getCellText,
  parseImportFlag,
  parseYesNoOptional,
  parseTopicNumber,
  parseQuestionStatus,
  QUESTION_STATUS,
  QUESTION_STATUS_VALUES,
  assertTopicNumberAllowedForCategory,
  normalizeQuestionCategory,
} from '../core/questionSharedService.js';
import { normalizeExplanationText, normalizeQuestionContent } from '../../../utils/textSanitizer.js';
import { parseCorrectKey, parseOptionsCell } from './questionImportSpreadsheetService.js';

const PREVIEW_VIRTUAL_CANDIDATE_PREFIX = '__import_preview_virtual__';

// Xử lý toàn bộ các dòng dữ liệu import ở bước quét trước khi xác nhận lưu.
// Hàm chỉ tập trung chuẩn hóa/kiểm tra và tạo queue thao tác để lớp service chính tái sử dụng.
export const buildMultipleChoiceImportPreviewData = ({
  rows = [],
  headerIndex = 0,
  columnIndex = {},
  sanitizedCategory = '',
  editorInfo = null,
  useApprovalData = false,
  existingQuestionMap,
  pendingRequestIndex,
  helpers = {},
}) => {
  const {
    buildMultipleChoiceDuplicateKey,
    buildOptionStateForCompare,
    normalizeExplanationForCompare,
    getCandidateListByContentKey,
    resolveMultipleChoiceDuplicateDecisionByMap,
    resolveImportCandidateByContentKey,
    buildPendingRequestBlockedMessage,
    getExistingQuestionChangeDecision,
    resolveMultipleChoiceDuplicateDecisionByCandidates,
    buildQuestionCandidateForImportMap,
    upsertCandidateListByContentKey,
  } = helpers;

  const buildPreviewVirtualCandidateId = (rowIndex) =>
    `${PREVIEW_VIRTUAL_CANDIDATE_PREFIX}${sanitizeId(rowIndex)}`;
  const isPreviewVirtualCandidateId = (value) =>
    sanitizeId(value).startsWith(PREVIEW_VIRTUAL_CANDIDATE_PREFIX);

  const seenRowFingerprints = new Set();
  const seenUpdateTargetIds = new Set();
  const results = [];
  const importQueue = [];

  for (let i = headerIndex + 1; i < rows.length; i += 1) {
    const rowEntry = rows[i] || {};
    if (rowEntry.isHidden) continue;

    const row = rowEntry.cells || [];
    const isEmptyRow = row.every((cell) => !getCellText(cell));
    if (isEmptyRow) continue;

    const rowIndex = Number.isInteger(rowEntry.excelRowNumber) ? rowEntry.excelRowNumber : (i + 1);
    const rawStt = columnIndex.stt !== undefined ? row[columnIndex.stt] : '';
    const stt = getCellText(rawStt) || `Dòng ${rowIndex}`;

    // Chỉ xử lý khi dòng có ít nhất một cột lõi của câu hỏi trắc nghiệm.
    const questionCoreIndexes = [columnIndex.content, columnIndex.options, columnIndex.correct]
      .filter((index) => index !== undefined);
    const hasQuestionData = questionCoreIndexes.some((index) => getCellText(row[index]));
    if (!hasQuestionData) {
      continue;
    }

    const importValue = parseImportFlag(row[columnIndex.importFlag]);
    if (importValue === null) {
      results.push({ rowIndex, stt, status: 'error', message: 'Cột "Import" phải là Yes hoặc No.' });
      continue;
    }

    if (!importValue) {
      results.push({ rowIndex, stt, status: 'skip', message: 'Bỏ qua (Import = No).' });
      continue;
    }

    const contentRaw = row[columnIndex.content];
    const content = normalizeQuestionContent(contentRaw);
    if (!content) {
      results.push({ rowIndex, stt, status: 'error', message: 'Thiếu nội dung ở cột "Câu Hỏi".' });
      continue;
    }

    const { options, error: optionError } = parseOptionsCell(row[columnIndex.options]);
    if (optionError) {
      results.push({ rowIndex, stt, status: 'error', message: optionError });
      continue;
    }

    const correctKey = parseCorrectKey(
      row[columnIndex.correct],
      options.map((option) => option.key)
    );
    if (!correctKey) {
      results.push({ rowIndex, stt, status: 'error', message: 'Cột "Đáp án đúng" không hợp lệ.' });
      continue;
    }

    const normalizedOptions = options.map((opt) => ({
      key: opt.key,
      text: opt.text,
      isCorrect: opt.key === correctKey,
    }));

    if (!normalizedOptions.some((opt) => opt.isCorrect)) {
      results.push({ rowIndex, stt, status: 'error', message: 'Đáp án đúng không khớp với danh sách đáp án.' });
      continue;
    }

    const duplicateKey = buildMultipleChoiceDuplicateKey(content, normalizedOptions);
    if (!duplicateKey) {
      results.push({ rowIndex, stt, status: 'error', message: 'Không thể chuẩn hóa dữ liệu để kiểm tra trùng.' });
      continue;
    }

    const incomingOptionState = buildOptionStateForCompare(normalizedOptions);
    const rowFingerprint = `${duplicateKey}::${incomingOptionState.textSignature}::${incomingOptionState.correctSignature}`;
    if (seenRowFingerprints.has(rowFingerprint)) {
      results.push({ rowIndex, stt, status: 'error', message: 'Câu hỏi bị trùng hoàn toàn trong file import (nội dung, đáp án, đáp án đúng).' });
      continue;
    }

    const warnings = [];
    const hasStatusColumn = columnIndex.status !== undefined;
    const statusRawValue = hasStatusColumn ? row[columnIndex.status] : '';
    const statusRawText = getCellText(statusRawValue);
    let normalizedStatus = '';
    let hasStatusInput = false;
    if (hasStatusColumn) {
      if (!statusRawText) {
        normalizedStatus = QUESTION_STATUS.INACTIVE;
        warnings.push('Cột "Status" trống, mặc định lưu inactive.');
      } else {
        hasStatusInput = true;
        normalizedStatus = parseQuestionStatus(statusRawValue, { defaultValue: '' }) || '';
        if (!normalizedStatus) {
          results.push({
            rowIndex,
            stt,
            status: 'error',
            message: `Cột "Status" chỉ nhận: ${QUESTION_STATUS_VALUES.join(', ')}.`,
          });
          continue;
        }
      }
    }

    const topicRawValue = row[columnIndex.topicNumber];
    const topicRawText = getCellText(topicRawValue);
    const topicNumber = parseTopicNumber(topicRawValue);
    if (!topicRawText && topicNumber === null) {
      results.push({ rowIndex, stt, status: 'error', message: 'Cột "Chuyên đề" là bắt buộc.' });
      continue;
    }
    if (topicRawText && topicNumber === null) {
      results.push({ rowIndex, stt, status: 'error', message: 'Chuyên đề phải là số từ 1 đến 14.' });
      continue;
    }

    if (topicNumber !== null) {
      try {
        assertTopicNumberAllowedForCategory(sanitizedCategory, topicNumber, {
          prefixMessage: 'Chuyên đề không đúng theo danh mục import.',
        });
      } catch (error) {
        const normalizedCategory = normalizeQuestionCategory(sanitizedCategory);
        const categoryLabel = normalizedCategory === 'CO_SO' ? 'Cơ sở' : 'Chuyên môn';
        results.push({
          rowIndex,
          stt,
          status: 'error',
          message: error?.message || `Danh mục ${categoryLabel} có chuyên đề không hợp lệ.`,
        });
        continue;
      }
    }

    const lawRawValue = columnIndex.isLawUpdating !== undefined ? row[columnIndex.isLawUpdating] : '';
    const lawRawText = getCellText(lawRawValue);
    const hasLawUpdatingInput = Boolean(lawRawText);
    const isLawUpdating = parseYesNoOptional(lawRawValue);
    // Cột "Sửa đổi" là tùy chọn: để trống thì không xem là thay đổi khi cập nhật,
    // nhưng vẫn mặc định false cho bản ghi tạo mới.
    if (lawRawText && isLawUpdating === null) {
      results.push({ rowIndex, stt, status: 'error', message: 'Cột "Sửa đổi" chỉ nhận Yes hoặc No.' });
      continue;
    }

    const priorityRawValue = columnIndex.isPriority !== undefined ? row[columnIndex.isPriority] : '';
    const priorityRawText = getCellText(priorityRawValue);
    const hasPriorityInput = Boolean(priorityRawText);
    const isPriority = parseYesNoOptional(priorityRawValue);
    if (columnIndex.isPriority !== undefined && !priorityRawText) {
      warnings.push('Cột "Ưu tiên" trống, mặc định lưu false.');
    }
    if (hasPriorityInput && isPriority === null) {
      results.push({ rowIndex, stt, status: 'error', message: 'Cột "Ưu tiên" chỉ nhận Yes hoặc No.' });
      continue;
    }

    const explanationRaw = columnIndex.explanation !== undefined ? row[columnIndex.explanation] : '';
    const explanation = normalizeExplanationText(explanationRaw);
    const explanationKey = normalizeExplanationForCompare(explanation);
    const payload = {
      content,
      options: normalizedOptions,
      explanation,
      isLawUpdating,
      isPriority: Boolean(isPriority),
      category: sanitizedCategory,
      topicNumber,
      ...(hasStatusColumn ? { status: normalizedStatus } : {}),
      ...(editorInfo ? { lastEditedBy: editorInfo } : {}),
    };
    const sameContentCandidates = getCandidateListByContentKey(existingQuestionMap, duplicateKey);
    // Tách nguồn so trùng để trả cảnh báo đúng ngữ cảnh, tránh hiểu nhầm khi chỉ còn dữ liệu inactive.
    const persistedSameContentCandidates = sameContentCandidates.filter(
      (candidate) => !candidate?.virtualCandidate
    );
    const importQueuedSameContentCandidates = sameContentCandidates.filter(
      (candidate) => Boolean(candidate?.virtualCandidate)
    );
    const duplicateDecision = resolveMultipleChoiceDuplicateDecisionByMap({
      content,
      options: normalizedOptions,
      existingQuestionMap,
    });
    const existingQuestion = duplicateDecision.matchedCandidate || null;
    // Khi bật duyệt, luôn quy target về bản ghi test để preview và confirm dùng chung chuẩn đối chiếu.
    const resolvedApprovalCandidate = useApprovalData && existingQuestion
      ? resolveImportCandidateByContentKey({
        existingQuestionMap,
        duplicateKey,
        payload,
        preferredTargetId: existingQuestion?.id,
        requireTestTarget: true,
      })
      : null;
    const effectiveExistingQuestion = resolvedApprovalCandidate || existingQuestion;
    const existingTargetId = sanitizeId(effectiveExistingQuestion?.id);
    const isVirtualTarget = Boolean(
      effectiveExistingQuestion?.virtualCandidate || isPreviewVirtualCandidateId(existingTargetId)
    );
    const blockingPendingRequest = pendingRequestIndex.byDuplicateKey.get(duplicateKey)
      || (existingTargetId ? pendingRequestIndex.byTargetId.get(existingTargetId) : null);
    if (blockingPendingRequest) {
      results.push({
        rowIndex,
        stt,
        status: 'skip',
        message: buildPendingRequestBlockedMessage(blockingPendingRequest),
      });
      continue;
    }

    if (existingQuestion) {
      if (existingTargetId && seenUpdateTargetIds.has(existingTargetId)) {
        results.push({
          rowIndex,
          stt,
          status: 'error',
          message: 'Nhiều dòng import đang cùng cập nhật một câu hỏi hiện có. Vui lòng giữ lại một dòng.',
        });
        continue;
      }

      // Khi bật duyệt: nếu câu chỉ có ở production mà chưa có ở test thì không được đưa vào queue import.
      if (
        useApprovalData
        && effectiveExistingQuestion?.existsInProduction
        && !effectiveExistingQuestion?.existsInTest
      ) {
        results.push({
          rowIndex,
          stt,
          status: 'skip',
          message: 'Đã tồn tại trên production nhưng chưa đồng bộ sang server test, tạm thời bỏ qua.',
        });
        continue;
      }

      const {
        optionSetChanged,
        correctOptionChanged,
        explanationChanged,
        statusChanged,
        lawUpdatingChanged,
        priorityChanged,
        changedFields,
      } = getExistingQuestionChangeDecision({
        existingQuestion: effectiveExistingQuestion,
        explanation,
        status: payload.status,
        hasStatusColumn,
        isLawUpdating: payload.isLawUpdating,
        isPriority: payload.isPriority,
        hasLawUpdatingInput,
        hasPriorityInput,
        hasExplanationInput: Boolean(explanationKey),
        optionComparison: resolveMultipleChoiceDuplicateDecisionByCandidates({
          content,
          options: normalizedOptions,
          candidates: effectiveExistingQuestion ? [effectiveExistingQuestion] : [],
        }).comparison || duplicateDecision.comparison || null,
      });

      if (!changedFields.length) {
        results.push({
          rowIndex,
          stt,
          status: 'skip',
          message: 'Đã tồn tại trong dữ liệu hệ thống đang hiệu lực (trùng theo nội dung và đáp án), không có dữ liệu cần cập nhật nên bỏ qua.',
        });
        continue;
      }

      // Không cho phép nhiều dòng xâu chuỗi cùng cập nhật một bản ghi ảo trong preview.
      if (isVirtualTarget) {
        results.push({
          rowIndex,
          stt,
          status: 'error',
          message: 'Có nhiều dòng trong file import được nhận diện là cùng một câu hỏi sau chuẩn hóa. Vui lòng chỉ giữ 1 dòng, các dòng còn lại chuyển Import = No hoặc xóa.',
        });
        continue;
      }

      if (!explanationChanged) {
        payload.explanation = effectiveExistingQuestion.explanation || '';
      }
      if (!lawUpdatingChanged) {
        payload.isLawUpdating = Boolean(effectiveExistingQuestion.isLawUpdating);
      }
      if (!priorityChanged) {
        payload.isPriority = Boolean(effectiveExistingQuestion.isPriority);
      }

      const updateWarnings = [
        ...warnings,
        `Đã tồn tại trong dữ liệu hệ thống đang hiệu lực (trùng theo nội dung và đáp án), sẽ cập nhật ${changedFields.join(' và ')} khi xác nhận.`,
      ];
      importQueue.push({
        rowIndex,
        stt,
        action: 'update',
        targetId: existingTargetId,
        decisionAction: duplicateDecision.action,
        payload,
        updateFields: {
          options: optionSetChanged,
          correctAnswer: correctOptionChanged,
          explanation: explanationChanged,
          status: statusChanged,
          isLawUpdating: lawUpdatingChanged,
          isPriority: priorityChanged,
        },
        // Lưu metadata đầu vào để confirm xử lý idempotent khi dữ liệu thay đổi sau preview.
        inputMeta: {
          hasStatusColumn,
          hasStatusInput,
          hasLawUpdatingInput,
          hasPriorityInput,
          hasExplanationInput: Boolean(explanationKey),
        },
      });
      const plannedUpdateCandidate = buildQuestionCandidateForImportMap({
        id: existingTargetId,
        payload,
        fallback: effectiveExistingQuestion,
        source: effectiveExistingQuestion?.source || (useApprovalData ? 'test' : 'production'),
        virtualCandidate: false,
      });
      if (plannedUpdateCandidate) {
        upsertCandidateListByContentKey(existingQuestionMap, plannedUpdateCandidate.contentKey, plannedUpdateCandidate);
      }
      seenRowFingerprints.add(rowFingerprint);
      if (existingTargetId) {
        seenUpdateTargetIds.add(existingTargetId);
      }
      results.push({
        rowIndex,
        stt,
        status: 'warning',
        message: updateWarnings.join(' '),
      });
      continue;
    }

    if (persistedSameContentCandidates.length > 0) {
      warnings.push('Nội dung câu hỏi trùng với dữ liệu đang hiệu lực nhưng bộ đáp án khác nhau nên sẽ tạo câu hỏi mới.');
    } else if (importQueuedSameContentCandidates.length > 0) {
      warnings.push('Nội dung câu hỏi trùng với dòng khác trong file import nhưng bộ đáp án khác nhau nên sẽ tạo câu hỏi mới.');
    }

    importQueue.push({
      rowIndex,
      stt,
      action: 'create',
      targetId: '',
      payload,
      inputMeta: {
        hasStatusColumn,
        hasStatusInput,
        hasLawUpdatingInput,
        hasPriorityInput,
        hasExplanationInput: Boolean(explanationKey),
      },
    });
    const plannedCreateCandidate = buildQuestionCandidateForImportMap({
      id: buildPreviewVirtualCandidateId(rowIndex),
      payload,
      source: useApprovalData ? 'test' : 'production',
      fallback: {
        existsInProduction: !useApprovalData,
        existsInTest: useApprovalData,
      },
      virtualCandidate: true,
    });
    if (plannedCreateCandidate) {
      upsertCandidateListByContentKey(existingQuestionMap, plannedCreateCandidate.contentKey, plannedCreateCandidate);
    }
    seenRowFingerprints.add(rowFingerprint);
    results.push({
      rowIndex,
      stt,
      status: warnings.length > 0 ? 'warning' : 'ok',
      message: warnings.length > 0 ? warnings.join(' ') : 'OK',
    });
  }

  return { results, importQueue };
};
