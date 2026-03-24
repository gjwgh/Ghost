import {useCallback, useEffect, useState} from 'react';
import {getGhostPaths} from '@tryghost/admin-x-framework/helpers';

/**
 * Hook to generate and manage gift links for a post.
 * Calls POST /posts/:id/gift-link to lazily generate a gift_uuid,
 * then constructs the full gift URL.
 */
export const useGiftLink = (postId: string | undefined, postURL: string | undefined, enabled: boolean = false) => {
    const [giftURL, setGiftURL] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const generateGiftLink = useCallback(async () => {
        if (!postId || !postURL) {
            return;
        }

        setIsLoading(true);
        setError(null);

        try {
            const {apiRoot} = getGhostPaths();
            const response = await fetch(`${apiRoot}/posts/${postId}/gift-link`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'app-pragma': 'no-cache'
                }
            });

            if (!response.ok) {
                throw new Error(`Failed to generate gift link: ${response.status}`);
            }

            const data = await response.json();
            const giftUuid = data?.posts?.[0]?.gift_uuid;

            if (giftUuid) {
                setGiftURL(`${postURL}?gft=${giftUuid}`);
            }
        } catch (e) {
            setError(e instanceof Error ? e : new Error('Unknown error'));
        } finally {
            setIsLoading(false);
        }
    }, [postId, postURL]);

    // Auto-generate when enabled and we don't have a URL yet
    useEffect(() => {
        if (enabled && !giftURL && !isLoading) {
            generateGiftLink();
        }
    }, [enabled, giftURL, isLoading, generateGiftLink]);

    return {giftURL, isLoading, error, generateGiftLink};
};
