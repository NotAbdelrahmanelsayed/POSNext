/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import MobileCartSheet from '../MobileCartSheet.vue';
import { acquireBodyScrollLock, releaseBodyScrollLock } from '../bodyScrollLock';
import { formatCurrency } from '@/utils/currency';

const mounted = [];
function render(props = {}) {
	const wrapper = mount(MobileCartSheet, {
		props: { itemCount: 0, total: 0, currency: 'USD', ...props },
		slots: { default: '<div data-testid="cart-content">Cart contents</div>' },
		global: { mocks: { __: (value) => value } },
	});
	mounted.push(wrapper);
	return wrapper;
}

afterEach(() => {
	for (const wrapper of mounted.splice(0)) wrapper.unmount();
	document.body.style.overflow = '';
});

describe('MobileCartSheet', () => {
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

	it('renders only the normal cart slot on desktop', () => {
		const wrapper = render({ isDesktop: true });
		expect(wrapper.find('button').exists()).toBe(false);
		expect(wrapper.get('[data-testid="cart-content"]').exists()).toBe(true);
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
		expect(window.history.state?.mobileCartSheet).toBeTruthy();
		wrapper.unmount();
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
		expect(document.body.style.overflow).toBe('');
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
