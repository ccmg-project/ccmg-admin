import { Router } from 'express';
import authorize from '../middlewares/authorize.js';
import validateRequest from '../middlewares/validateRequest.js';
import {
    getApprovalRequests,
    getApprovalRequestDetail,
    approveApprovalRequest,
    rejectApprovalRequest,
    retryApprovalRequest,
} from '../controllers/approvalController.js';
import { approvalActionSchema } from '../validators/approvalValidator.js';

const router = Router();
const authAdmin = authorize(['admin']);

router.get('/approval/change-requests', authAdmin, getApprovalRequests);
router.get('/approval/change-requests/:requestId', authAdmin, getApprovalRequestDetail);
router.post('/approval/change-requests/:requestId/approve', authAdmin, validateRequest(approvalActionSchema), approveApprovalRequest);
router.post('/approval/change-requests/:requestId/reject', authAdmin, validateRequest(approvalActionSchema), rejectApprovalRequest);
router.post('/approval/change-requests/:requestId/retry', authAdmin, validateRequest(approvalActionSchema), retryApprovalRequest);

export default router;
