import { shallowRef } from "vue";
export const toastSlot = shallowRef(null);
const slots = new Map();
export function registerToastSlot(owner, element, priority = 0) {
	if (element) slots.set(owner, { element, priority });
	else slots.delete(owner);
	toastSlot.value = [...slots.values()].sort((a, b) => b.priority - a.priority)[0]?.element || null;
}
