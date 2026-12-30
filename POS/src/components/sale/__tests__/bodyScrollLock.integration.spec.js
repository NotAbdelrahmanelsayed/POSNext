/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { defineComponent, nextTick, ref } from 'vue';
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription } from 'reka-ui';
import { acquireBodyScrollLock, releaseBodyScrollLock } from '../bodyScrollLock';

let wrapper;
const settle = async () => { await nextTick(); await flushPromises(); };
afterEach(async () => {
	wrapper?.unmount();
	await settle();
	document.body.innerHTML = '';
	document.body.style.overflow = '';
});
function renderDialogs() {
	const payment = ref(false);
	const second = ref(false);
	wrapper = mount(defineComponent({
		components: { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription },
		setup: () => ({ payment, second }),
		template: `<div>
			<DialogRoot v-model:open="payment"><DialogPortal><DialogOverlay class="dialog-overlay"/>
				<DialogContent><DialogTitle>Payment</DialogTitle><DialogDescription>Test payment</DialogDescription><button>Close</button></DialogContent>
			</DialogPortal></DialogRoot>
			<DialogRoot v-model:open="second"><DialogPortal><DialogOverlay class="dialog-overlay"/>
				<DialogContent><DialogTitle>Second owner</DialogTitle><DialogDescription>Test second lock</DialogDescription><button>Close</button></DialogContent>
			</DialogPortal></DialogRoot>
		</div>`,
	}), { attachTo: document.body });
	return { payment, second };
}

describe('cart and real Reka payment scroll locks', () => {
	it.each(['', 'auto', 'clip', 'hidden'])('restores pre-existing overflow %j after Escape and supports reopening', async (overflow) => {
		document.body.style.overflow = overflow;
		const { payment } = renderDialogs();
		for (let cycle = 0; cycle < 2; cycle++) {
			acquireBodyScrollLock('integration-cart');
			payment.value = true;
			await settle();
			expect(document.body.style.overflow).toBe('hidden');
			// The sheet's window listener runs before Reka's document listener.
			releaseBodyScrollLock('integration-cart');
			expect(document.body.style.overflow).toBe('hidden');
			document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			await settle();
			expect(payment.value).toBe(false);
			expect(document.querySelector('[role="dialog"]')).toBeNull();
			expect(document.body.style.overflow).toBe(overflow);
		}
	});

	it('preserves a second real Reka lock until its own Escape', async () => {
		document.body.style.overflow = 'auto';
		const { payment, second } = renderDialogs();
		acquireBodyScrollLock('integration-cart');
		payment.value = true;
		await settle();
		second.value = true;
		await settle();
		releaseBodyScrollLock('integration-cart');
		payment.value = false;
		await settle();
		expect(document.body.style.overflow).toBe('hidden');
		expect(second.value).toBe(true);
		document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		await settle();
		expect(second.value).toBe(false);
		expect(document.body.style.overflow).toBe('auto');
	});
	it('waits for the scroll-owning Frappe overlay after its content leaves', async () => {
		document.body.style.overflow = 'auto';
		acquireBodyScrollLock('integration-cart');
		const overlay = document.createElement('div');
		overlay.className = 'dialog-overlay';
		overlay.dataset.state = 'closed';
		document.body.append(overlay);
		releaseBodyScrollLock('integration-cart');
		await settle();
		expect(document.body.style.overflow).toBe('hidden');
		// Reka restores its captured cart lock as the exit animation unmounts.
		document.body.style.overflow = 'hidden';
		overlay.remove();
		await settle();
		expect(document.body.style.overflow).toBe('auto');
	});

});
