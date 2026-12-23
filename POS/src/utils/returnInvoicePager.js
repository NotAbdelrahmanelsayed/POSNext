import { ref } from "vue";

/**
 * A list of invoices that grows page by page.
 *
 * `fetchPage(cursor, context)` resolves to `{ invoices, has_more, next_cursor }`; the first cursor is
 * empty. A plain array (a server that does not page) is taken as the whole list. Answers that arrive
 * after a `reset` or a new `load` belong to an older list and are dropped.
 */
export function createReturnInvoicePager(fetchPage, onError) {
	const rows = ref([]);
	const hasMore = ref(false);
	const loading = ref(false);
	let nextCursor = "";
	let context;
	let generation = 0;

	function reset() {
		generation += 1;
		rows.value = [];
		hasMore.value = false;
		loading.value = false;
		nextCursor = "";
	}

	function append(page) {
		const invoices = (Array.isArray(page) ? page : page?.invoices) || [];
		const known = new Set(rows.value.map((invoice) => invoice.name));
		const added = invoices.filter((invoice) => !known.has(invoice.name));
		rows.value = [...rows.value, ...added];

		const following = page?.next_cursor || "";
		// Without progress the same page would be asked for again
		hasMore.value = Boolean(page?.has_more && following) && following !== nextCursor;
		nextCursor = following;
		return added.length;
	}

	async function fetchNext() {
		const current = generation;
		loading.value = true;
		try {
			let added = 0;
			// A page can be empty while older invoices exist: go on until there is a row to show
			do {
				const page = await fetchPage(nextCursor, context);
				if (current !== generation) return;
				added = append(page);
			} while (added === 0 && hasMore.value);
		} catch (error) {
			if (current === generation) onError?.(error);
		} finally {
			if (current === generation) loading.value = false;
		}
	}

	/** Start the list again from the newest invoice. */
	function load(newContext) {
		reset();
		context = newContext;
		return fetchNext();
	}

	/** Add the next page of older invoices. */
	async function loadMore() {
		if (loading.value || !hasMore.value) return;
		await fetchNext();
	}

	return { rows, hasMore, loading, load, loadMore, reset };
}
