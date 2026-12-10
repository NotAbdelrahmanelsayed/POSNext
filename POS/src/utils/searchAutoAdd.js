/**
 * Which search result Enter auto-adds for a typed name.
 *
 * Pure helper. An exact barcode/serial match anywhere in the results keeps priority
 * and is never normalized. Otherwise the first available item wins; if none is
 * available the first hit is kept (the old behaviour).
 */

function qtyOf(item) {
	return Number(item?.actual_qty ?? item?.stock_qty ?? 0)
}

/** Non-stock items (services) always count as available. */
export function isAvailable(item) {
	if (!item) return false
	if (item.is_stock_item !== undefined && Number(item.is_stock_item) === 0) return true
	return qtyOf(item) > 0
}

function matchesIdentifier(item, term) {
	if (!term) return false
	const ids = [
		item?.barcode,
		item?.serial_no,
		item?.raff_imei,
		...(Array.isArray(item?.barcodes) ? item.barcodes : []),
	]
	return ids.some((id) => {
		const value = typeof id === "string" ? id : id?.barcode
		return value && value === term
	})
}

export function pickAutoAddItem(items, term) {
	if (!Array.isArray(items) || !items.length) return null
	const typed = String(term || "").trim()
	const exact = items.find((item) => matchesIdentifier(item, typed))
	if (exact) return exact
	return items.find(isAvailable) || items[0]
}
