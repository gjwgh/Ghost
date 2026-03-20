import Component from '@glimmer/component';
import copyTextToClipboard from 'ghost-admin/utils/copy-text-to-clipboard';
import {action} from '@ember/object';
import {inject as service} from '@ember/service';
import {task, timeout} from 'ember-concurrency';
import {tracked} from '@glimmer/tracking';

export default class ManageGiftLinkModal extends Component {
    @service ajax;
    @service ghostPaths;
    @service notifications;

    @tracked showResetConfirm = false;
    @tracked giftUrl = '';
    @tracked copied = false;
    @tracked isLoading = true;

    get post() {
        return this.args.data.post;
    }

    @action
    async setup() {
        try {
            if (!this.post.giftUuid) {
                const url = this.ghostPaths.url.api(`posts/${this.post.id}/gift-link`);
                const result = await this.ajax.post(url);
                this.post.set('giftUuid', result.posts[0].gift_uuid);
            }
            this.giftUrl = this.post.giftUrl;
        } catch (e) {
            this.notifications.showAPIError(e, {key: 'gift-link.generate'});
        } finally {
            this.isLoading = false;
        }
    }

    @action
    async copyGiftLink() {
        copyTextToClipboard(this.giftUrl);
        this.copied = true;
        await timeout(1500);
        this.copied = false;
    }

    @action
    showReset() {
        this.showResetConfirm = true;
    }

    @action
    cancelReset() {
        this.showResetConfirm = false;
    }

    @task
    *confirmReset() {
        try {
            const url = this.ghostPaths.url.api(`posts/${this.post.id}/gift-link`);
            const result = yield this.ajax.put(url);
            this.post.set('giftUuid', result.posts[0].gift_uuid);
            this.giftUrl = this.post.giftUrl;
            this.showResetConfirm = false;
            this.notifications.showNotification('Gift link reset', {type: 'success'});
        } catch (e) {
            this.notifications.showAPIError(e, {key: 'gift-link.reset'});
        }
    }
}
