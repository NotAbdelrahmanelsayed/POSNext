import {
	deleteDraft,
	getDraftsCount,
	saveDraft,
	getAllDrafts,
	updateDraft,
} from "@/utils/draftManager";
import { useToast } from "@/composables/useToast";
import { defineStore } from "pinia";
import { ref } from "vue";

let draftLineSequence = 0;
function ensureDraftLineIds(items) {
	return items.map((item) => {
		if (item._cart_line_id) return item;
		draftLineSequence += 1;
		const id = globalThis.crypto?.randomUUID?.() || `cart-line-${Date.now()}-${draftLineSequence}`;
		return { ...item, _cart_line_id: id };
	});
}

export const usePOSDraftsStore = defineStore("posDrafts", () => {
	// Use custom toast
	const { showSuccess, showError, showWarning } = useToast();

	// State
	const draftsCount = ref(0);
	const drafts = ref([]);

	// Actions
	async function updateDraftsCount() {
		try {
			draftsCount.value = await getDraftsCount();
		} catch (error) {
			console.error("Error getting drafts count:", error);
		}
	}

	async function loadDrafts() {
		try {
			drafts.value = await getAllDrafts();
			draftsCount.value = drafts.value.length;
		} catch (error) {
			console.error("Error loading drafts:", error);
		}
	}

	async function saveDraftInvoice(
		invoiceItems,
		customer,
		posProfile,
		appliedOffers = [],
		draftId = null
	) {
		if (invoiceItems.length === 0) {
			showWarning(__("Cannot save an empty cart as draft"));
			return null;
		}

		try {
			const draftData = {
				pos_profile: posProfile,
				customer: customer,
				items: ensureDraftLineIds(invoiceItems),
				applied_offers: appliedOffers, // Save applied offers
			};

			let savedDraft;
			if (draftId) {
				savedDraft = await updateDraft(draftId, draftData);
			} else {
				savedDraft = await saveDraft(draftData);
			}

			await loadDrafts(); // Refresh drafts list and count

			showSuccess(__("Invoice saved as draft successfully"));

			return savedDraft;
		} catch (error) {
			console.error("Error saving draft:", error);
			showError(__("Failed to save draft"));
			return null;
		}
	}

	async function loadDraft(draft) {
		try {
			const draftData = {
				items: ensureDraftLineIds(draft.items || []),
				customer: draft.customer,
				applied_offers: draft.applied_offers || [], // Restore applied offers
			};

			if (draft?.draft_id) {
				await deleteDraft(draft.draft_id);
				await loadDrafts(); // Refresh drafts list and count immediately
			}

			showSuccess(__("Draft invoice loaded successfully"));

			return draftData;
		} catch (error) {
			console.error("Error loading draft:", error);
			showError(__("Failed to load draft"));
			throw error;
		}
	}

	async function deleteDraftById(draftId) {
		try {
			await deleteDraft(draftId);
			await loadDrafts(); // Refresh drafts list and count
			showSuccess(__("Draft deleted successfully"));
		} catch (error) {
			console.error("Error deleting draft:", error);
			showError(__("Failed to delete draft"));
		}
	}

	return {
		// State
		draftsCount,
		drafts,

		// Actions
		updateDraftsCount,
		loadDrafts,
		saveDraftInvoice,
		loadDraft,
		deleteDraft: deleteDraftById,
	};
});
