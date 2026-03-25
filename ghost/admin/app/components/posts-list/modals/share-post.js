import Component from '@glimmer/component';
import copyTextToClipboard from 'ghost-admin/utils/copy-text-to-clipboard';
import {inject as service} from '@ember/service';
import {task, timeout} from 'ember-concurrency';

export default class SharePostModal extends Component {
    @service ajax;
    @service ghostPaths;

    static modalOptions = {
        className: 'fullscreen-modal-wide fullscreen-modal-action modal-post-success',
        backgroundBlur: true
    };

    get post() {
        return this.args.data.post;
    }

    get encodedTitle() {
        return encodeURIComponent(this.post.title);
    }

    get encodedUrl() {
        return encodeURIComponent(this.post.url);
    }

    get encodedTitleAndUrl() {
        return encodeURIComponent(`${this.post.title} ${this.post.url}`);
    }

    get canGift() {
        return this.post.isPublished && this.post.visibility !== 'public';
    }

    @task
    *handleCopyLink() {
        copyTextToClipboard(this.post.url);
        yield timeout(1000);
        return true;
    }

    @task
    *handleCopyGiftLink() {
        try {
            // Generate gift link if needed
            if (!this.post.giftUuid) {
                const url = this.ghostPaths.url.api('posts', this.post.id, 'gift-link');
                const response = yield this.ajax.post(url);
                if (response.posts?.[0]?.gift_uuid) {
                    this.post.set('giftUuid', response.posts[0].gift_uuid);
                }
            }

            if (this.post.giftUrl) {
                copyTextToClipboard(this.post.giftUrl);
            }
        } catch (e) {
            // Silently fail for prototype
        }
        yield timeout(1000);
        return true;
    }
}
