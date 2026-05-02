import { Router } from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import {
    getApprovalRequests,
    getApprovalRequestDetail,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
    approveAllApprovalRequests,
    getApprovalBatches,
    getApprovalBatchDetail,
    approveAllApprovalBatchRequests,
    rejectAllApprovalBatchRequests,
    approveSelectedApprovalBatchRequests,
    rejectSelectedApprovalBatchRequests,
    getApprovalBatchActionJobStatusController,
    getApprovalRequestActionJobStatusController,
} from '../controllers/approvalController.js';
import {
    approvalActionSchema,
    approvalRequestBulkApproveSchema,
    approvalBatchActionSchema,
    approvalBatchSelectedActionSchema,
} from '../validators/approvalValidator.js';

const router = Router();
const authAdmin = authorize(['admin']);

router.get('/approval/change-requests', authAdmin, getApprovalRequests);
router.get('/approval/change-requests/:requestId', authAdmin, getApprovalRequestDetail);
router.post('/approval/change-requests/:requestId/approve', authAdmin, validateRequest(approvalActionSchema), approveApprovalRequest);
router.post('/approval/change-requests/:requestId/reject', authAdmin, validateRequest(approvalActionSchema), rejectApprovalRequest);
router.post('/approval/change-requests/:requestId/retry', authAdmin, validateRequest(approvalActionSchema), retryApprovalRequest);
router.post('/approval/change-requests/approve-all', authAdmin, validateRequest(approvalRequestBulkApproveSchema), approveAllApprovalRequests);
router.get('/approval/change-requests/action-jobs/:jobId', authAdmin, getApprovalRequestActionJobStatusController);
router.get('/approval/import-batches', authAdmin, getApprovalBatches);
router.get('/approval/import-batches/:batchId', authAdmin, getApprovalBatchDetail);
router.post('/approval/import-batches/:batchId/approve-all', authAdmin, validateRequest(approvalBatchActionSchema), approveAllApprovalBatchRequests);
router.post('/approval/import-batches/:batchId/reject-all', authAdmin, validateRequest(approvalBatchActionSchema), rejectAllApprovalBatchRequests);
router.post('/approval/import-batches/:batchId/approve-selected', authAdmin, validateRequest(approvalBatchSelectedActionSchema), approveSelectedApprovalBatchRequests);
router.post('/approval/import-batches/:batchId/reject-selected', authAdmin, validateRequest(approvalBatchSelectedActionSchema), rejectSelectedApprovalBatchRequests);
router.get('/approval/import-batches/:batchId/action-jobs/:jobId', authAdmin, getApprovalBatchActionJobStatusController);

export default router;
