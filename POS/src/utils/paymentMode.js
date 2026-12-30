/** Drawer cash requires explicit metadata; wallet branding always excludes it. */
export function isCashPaymentMode(mode) {
	if (!mode || mode.is_wallet_payment) return false
	const name = String(mode.mode_of_payment || "").toLowerCase()
	if (/vodafone|instapay|orange|etisalat|we pay|fawry|wallet|محفظة|فودافون|انستاباي|إنستاباي/.test(name)) return false
	const type = String(mode.type || "").toLowerCase()
	const accountType = String(mode.account_type || "").toLowerCase()
	return type === "cash" && (!accountType || accountType === "cash")
}
