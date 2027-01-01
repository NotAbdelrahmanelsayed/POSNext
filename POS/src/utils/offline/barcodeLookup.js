/** Find a cached item by an exact barcode and carry its unit into the cart. */
export function findCachedBarcodeItem(items, barcode) {
	if (!barcode) return null;

	for (const item of items || []) {
		const mappings = Array.isArray(item.item_barcode)
			? item.item_barcode
			: item.item_barcode
				? [{ barcode: item.item_barcode, uom: item.uom }]
				: [];
		const match = mappings.find((mapping) => {
			const value = typeof mapping === "string" ? mapping : mapping?.barcode;
			return value === barcode;
		});

		if (match) {
			return typeof match === "string" ? item : { ...item, uom: match.uom || item.uom };
		}
	}

	return null;
}
