import { router } from '@inertiajs/react';
import { toast } from 'sonner';

/**
 * Sends a status change and settles once Inertia finishes, so the confirm dialog can show progress
 * and stay open if the server refuses.
 */
export const putStatusChange = (url: string) =>
    new Promise<void>((resolve, reject) => {
        router.put(
            url,
            {},
            {
                onSuccess: () => resolve(),
                onError: (errors) => {
                    toast.error(errors.message ?? 'Aksi gagal.');
                    reject(errors);
                },
            },
        );
    });
