import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';

/**
 * Hook to standardize list refreshing logic across the app.
 * Provides consistent invalidation and user feedback.
 */
const useAppRefresh = () => {
    const queryClient = useQueryClient();

    /**
     * Invalidate queries and optionall show a toast.
     * Use this for manual "Refresh" buttons.
     * @param {Array|string} queryKey - The query key to invalidate
     * @param {boolean} showToast - Whether to show "Đã làm mới danh sách" toast
     */
    const refresh = async (queryKey, showToast = true) => {
        try {
            // Ensure queryKey is an array if it's not already (though React Query handles string, array is standard)
            const key = Array.isArray(queryKey) ? queryKey : [queryKey];

            await queryClient.invalidateQueries({ queryKey: key });

            if (showToast) {
                toast.info("Đã làm mới danh sách");
            }
        } catch (error) {
            console.error("Refresh error:", error);
            // Optionally handle error toast here, but usually refresh doesn't throw visible errors
        }
    };

    /**
     * Silent invalidation for mutations (Create/Update/Delete).
     * No "Refresh" toast, but ensures data is fresh.
     * @param {Array|string} queryKey 
     */
    const invalidate = async (queryKey) => {
        const key = Array.isArray(queryKey) ? queryKey : [queryKey];
        await queryClient.invalidateQueries({ queryKey: key });
    };

    return { refresh, invalidate };
};

export default useAppRefresh;
