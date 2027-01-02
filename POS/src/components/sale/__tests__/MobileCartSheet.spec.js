/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';
import saleSource from '@/pages/POSSale.vue?raw';
import { tabAfterSale, shouldShowSuccessDialog } from '@/utils/phoneLayout';
import MobileCartSheet from '../MobileCartSheet.vue';
import { acquireBodyScrollLock, releaseBodyScrollLock } from '../bodyScrollLock';
import { fakeBackHistory } from '@/composables/__tests__/backHistory';
import { __resetBackToCloseForTests } from '@/composables/useBackToClose';
import { formatCurrency } from '@/utils/currency';

const mounted = [];
let history;
beforeEach(() => { history = fakeBackHistory(); });
async function pressBack() {
	const pops = history.pops;
	window.history.back();
	await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
	await nextTick();
}

function render(props = {}) {
	const wrapper = mount(MobileCartSheet, {
		props: { itemCount: 0, total: 0, currency: 'USD', ...props },
		slots: { default: '<div data-testid="cart-content">Cart contents</div>' },
		global: { mocks: { __: (value) => value } },
	});
	mounted.push(wrapper);
	return wrapper;
}

afterEach(async () => {
	for (const wrapper of mounted.splice(0)) wrapper.unmount();
	await nextTick();
	__resetBackToCloseForTests();
	history.restore();
	document.body.style.overflow = '';
});

describe('MobileCartSheet', () => {
	it('keeps the product page visible behind the open cart sheet', async () => {
		const open = ref(false);
		const wrapper = mount({
			components: { MobileCartSheet }, setup: () => ({ open }),
			template: `<main><MobileCartSheet @open-change="open = $event"><p>Cart contents</p></MobileCartSheet></main>`,
		}, { attachTo: document.body, global: { mocks: { __: (text) => text } } });
		mounted.push(wrapper);
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(wrapper.element.style.display).not.toBe('none');
		expect(document.body.querySelector('section[role="dialog"]').textContent).toContain('Cart contents');
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		await nextTick();
		expect(wrapper.element.style.display).not.toBe('none');
		expect(saleSource).not.toContain('v-show="!mobileCartOpen"');
	});
	it.each([
		[0, 0],
		[1, 12.5],
		[4, 1234.56],
	])('shows live cart summary for %i items', (itemCount, total) => {
		const wrapper = render({ itemCount, total });
		expect(wrapper.get('button[aria-label="View cart"]').text()).toContain(String(itemCount));
		expect(wrapper.get('bdi').text()).toBe(formatCurrency(total, 'USD'));
	});

	it('opens a dialog containing cart content and marks the toggle expanded', async () => {
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(wrapper.get('button[aria-label="View cart"]').attributes('aria-expanded')).toBe('true');
		expect(document.body.querySelector('[role="dialog"] [data-testid="cart-content"]')).not.toBeNull();
	});

	it('extends the mobile cart sheet to the viewport bottom with safe area padding inside', async () => {
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		const sheet = document.body.querySelector('[data-mobile-cart-sheet]');
		expect(sheet.className).toContain('bottom-0');
		expect(sheet.className).toContain('h-[100dvh]');
		expect(sheet.className).toContain('pb-[env(safe-area-inset-bottom)]');
	});

	it('closes from the close control, backdrop, and Escape', async () => {
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		await nextTick();
		expect(document.body.querySelector('[role="dialog"]')).toBeNull();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		document.body.querySelector('div[role="presentation"] > button').click();
		await nextTick();
		expect(document.body.querySelector('[role="dialog"]')).toBeNull();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		await nextTick();
		expect(document.body.querySelector('[role="dialog"]')).toBeNull();
	});

	it('locks and restores body scrolling on close and unmount', async () => {
		document.body.style.overflow = 'clip';
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(document.body.style.overflow).toBe('hidden');
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		expect(document.body.style.overflow).toBe('clip');
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		wrapper.unmount();
		expect(document.body.style.overflow).toBe('clip');
		document.body.style.overflow = '';
	});

	it.each([false, true])('closes the sheet and restores scrolling after sale success (offline=%s)', async (isOffline) => {
		document.body.style.overflow = 'clip';
		const wrapper = render({ itemCount: 1, total: 10 });
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(document.body.style.overflow).toBe('hidden');
		const paymentDialog = document.createElement('div');
		paymentDialog.setAttribute('role', 'dialog');
		paymentDialog.setAttribute('aria-modal', 'true');
		paymentDialog.setAttribute('data-reka-dialog-content', '');
		document.body.append(paymentDialog);
		document.body.style.overflow = 'hidden';
		const clearCart = vi.fn();
		const showError = vi.fn();
		const showSuccess = vi.fn();
		// Run the actual page handler with isolated checkout services and a real sheet.
		const dependencies = {
			cartStore: { customer: 'Customer', invoiceItems: [], grandTotal: 10,
				formatItemsForSubmission: () => [], clearCart,
				submitInvoice: async () => ({ name: 'INV-1', grand_total: 10 }) },
			shiftStore: {}, posSettingsStore: {},
			offlineStore: { isOffline, saveInvoiceOffline: async () => ({ offline_id: 'OFF-1' }) },
			uiStore: { showPaymentDialog: true, isDesktop: false, setMobileTab: vi.fn(),
				setLastOfflinePrintDoc: vi.fn(), clearLastOfflinePrintDoc: vi.fn(), showError },
			mobileCartSheetRef: { value: wrapper.vm },
			editingOfflineContext: null, previousCartHash: '',
			cacheOfflineReceiptPayload: vi.fn(), tabAfterSale, shouldShowSuccessDialog,
			stockStore: { refresh: async () => {} }, loadInvoiceHistoryData: async () => {},
			showSuccess, showWarning: vi.fn(), shortInvoiceNo: (name) => name,
			setReloadDeferred: vi.fn(),
			__: (text) => text, log: { error: vi.fn() }, parseError: () => ({}),
		};
		const handler = saleSource.slice(saleSource.indexOf('async function handlePaymentCompleted('),
			saleSource.indexOf('\nfunction handleClearCart('));
		const checkout = new Function(...Object.keys(dependencies), `${handler}; return handlePaymentCompleted;`)
			(...Object.values(dependencies));
		try {
			await checkout({ paid_amount: 10 });
			await nextTick();
			expect(showError).not.toHaveBeenCalled();
			expect(showSuccess).toHaveBeenCalled();
			expect(clearCart).toHaveBeenCalledOnce();
			expect(dependencies.uiStore.showPaymentDialog).toBe(false);
			expect(wrapper.get('button[aria-label="View cart"]').attributes('aria-expanded')).toBe('false');
			expect(document.body.contains(paymentDialog)).toBe(true);
			expect(document.body.style.overflow).toBe('hidden');
			// Reka finishes unmounting after the sale handler has closed the sheet.
			paymentDialog.remove();
			await nextTick();
			expect(document.body.querySelector('[role="dialog"]')).toBeNull();
			expect(document.body.style.overflow).toBe('clip');
			await vi.waitFor(() => expect(history.index).toBe(1));
			expect(window.location.pathname).toBe('/pos');
		} finally {
			paymentDialog.remove();
		}
	});

	it('renders only the normal cart slot on desktop', () => {
		const wrapper = render({ isDesktop: true });
		expect(wrapper.find('button').exists()).toBe(false);
		expect(wrapper.get('[data-testid="cart-content"]').exists()).toBe(true);
		expect(wrapper.get('[data-mobile-cart-sheet]').element.parentElement.classList.contains('flex-1')).toBe(true);
	});

	it('keeps one stateful slot mounted through collapse and breakpoint changes', async () => {
		let mounts = 0;
		const StatefulSlot = {
			mounted() { mounts += 1; },
			template: '<input data-testid="stateful" />',
		};
		const wrapper = mount(MobileCartSheet, {
			props: { isDesktop: false },
			slots: { default: StatefulSlot },
			global: { mocks: { __: (value) => value } },
		});
		mounted.push(wrapper);
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		const input = document.body.querySelector('[data-testid="stateful"]');
		input.value = 'retained';
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		await nextTick();
		expect(mounts).toBe(1);
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(document.body.querySelector('[data-testid="stateful"]').value).toBe('retained');
		await wrapper.setProps({ isDesktop: true });
		expect(wrapper.get('[data-testid="stateful"]').element.value).toBe('retained');
		await wrapper.setProps({ isDesktop: false });
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(document.body.querySelector('[data-testid="stateful"]').value).toBe('retained');
		expect(mounts).toBe(1);
	});

	it('closes an expanded sheet when switching to desktop', async () => {
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(document.body.style.overflow).toBe('hidden');
		await wrapper.setProps({ isDesktop: true });
		await nextTick();
		expect(document.body.querySelector('[role="dialog"]')).toBeNull();
		expect(document.body.style.overflow).toBe('');
	});

	it('retires its owned history entry on unmount', async () => {
		const initialState = window.history.state;
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		expect(window.history.state?.__posOverlayBack).toBeTruthy();
		wrapper.unmount();
		await vi.waitFor(() => expect(history.index).toBe(1));
		expect(window.history.state).toEqual(initialState);
	});

	it('releases coordinated locks without restoring a stale hidden overflow', async () => {
		const externalOwner = 'test-external-modal';
		acquireBodyScrollLock(externalOwner);
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		releaseBodyScrollLock(externalOwner);
		expect(document.body.style.overflow).toBe('hidden');
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		await nextTick();
		expect(document.body.style.overflow).not.toBe('hidden');
	});

	it('cancels a pending restore when a new owner acquires the lock', async () => {
		document.body.style.overflow = 'clip';
		const wrapper = render();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		const paymentDialog = document.createElement('div');
		paymentDialog.setAttribute('data-reka-dialog-content', '');
		document.body.append(paymentDialog);
		wrapper.vm.close();
		await nextTick();
		expect(document.body.style.overflow).toBe('hidden');

		const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
		const owner = Symbol('new-lock');
		try {
			acquireBodyScrollLock(owner);
			expect(disconnect).toHaveBeenCalledOnce();
			paymentDialog.remove();
			await nextTick();
			expect(document.body.style.overflow).toBe('hidden');
		} finally {
			paymentDialog.remove();
			releaseBodyScrollLock(owner);
			disconnect.mockRestore();
		}
		expect(document.body.style.overflow).toBe('clip');
	});

	it.each(['remove', 'hide', 'style'])(
		'preserves pre-existing hidden overflow when external dialogs close via %s',
		async (closeMethod) => {
			const paymentDialog = document.createElement('div');
			paymentDialog.setAttribute('role', 'dialog');
			paymentDialog.setAttribute('aria-modal', 'true');
			document.body.append(paymentDialog);
			document.body.style.overflow = 'hidden';
			const wrapper = render();
			try {
				await wrapper.get('button[aria-label="View cart"]').trigger('click');
				wrapper.vm.close();
				await nextTick();
				expect(document.body.style.overflow).toBe('hidden');
				if (closeMethod === 'remove') paymentDialog.remove();
				else if (closeMethod === 'hide') paymentDialog.hidden = true;
				else paymentDialog.style.display = 'none';
				await nextTick();
				expect(document.body.style.overflow).toBe('hidden');
			} finally {
				paymentDialog.remove();
			}
		},
	);

	it('ignores a retired history popstate after the sheet has reopened', async () => {
		const wrapper = render();
		const pops = history.pops;
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		document.body.querySelector('section button[aria-label="Close cart"]').click();
		await wrapper.get('button[aria-label="View cart"]').trigger('click');

		// The close's own traversal lands after the sheet is already open again.
		await vi.waitFor(() => expect(history.pops).toBeGreaterThan(pops));
		await nextTick();
		await nextTick();
		expect(window.history.state?.__posOverlayBack).toMatchObject({ depth: 1 });
		expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
		expect(wrapper.get('button[aria-label="View cart"]').attributes('aria-expanded')).toBe('true');

		await pressBack();
		expect(document.body.querySelector('[role="dialog"]')).toBeNull();
		expect(window.location.pathname).toBe('/pos');
	});

	it('ignores hidden dialogs and empty scroll lock markers when restoring body scrolling', () => {
		document.body.style.overflow = 'clip';
		const owner = 'test-hidden-external-modal';
		acquireBodyScrollLock(owner);
		const hiddenDialog = document.createElement('div');
		hiddenDialog.setAttribute('role', 'dialog');
		hiddenDialog.setAttribute('aria-modal', 'true');
		hiddenDialog.hidden = true;
		const emptyLockMarker = document.createElement('div');
		emptyLockMarker.setAttribute('data-scroll-locked', '');
		document.body.append(hiddenDialog, emptyLockMarker);

		releaseBodyScrollLock(owner);
		expect(document.body.style.overflow).toBe('clip');
		hiddenDialog.remove();
		emptyLockMarker.remove();
	});

	it('does not leave redundant Back stops after repeated close and resize cycles', async () => {
		const wrapper = render();

		for (let cycle = 0; cycle < 3; cycle += 1) {
			await wrapper.get('button[aria-label="View cart"]').trigger('click');
			expect(window.history.state?.__posOverlayBack).toMatchObject({ depth: 1 });
			if (cycle % 2 === 0) {
				document.body.querySelector('section button[aria-label="Close cart"]').click();
			} else {
				await wrapper.setProps({ isDesktop: true });
				await wrapper.setProps({ isDesktop: false });
			}
			await vi.waitFor(() => expect(history.index).toBe(1));
		}

		await pressBack();
		expect(window.location.pathname).toBe('/before-pos');
	});

	it('can suppress its sticky button when the quick sale bar already provides cart access', () => {
		const wrapper = render({ showStickyBar: false });
		expect(wrapper.find('button[aria-label="View cart"]').exists()).toBe(false);
	});

	it('keeps toggle and close controls at least 44 pixels tall', async () => {
		const wrapper = render();
		expect(wrapper.get('button[aria-label="View cart"]').classes()).toContain('min-h-11');
		await wrapper.get('button[aria-label="View cart"]').trigger('click');
		const closeButton = document.body.querySelector('section button[aria-label="Close cart"]');
		expect(closeButton.className).toContain('min-h-11');
		expect(closeButton.className).toContain('min-w-11');
	});
});
