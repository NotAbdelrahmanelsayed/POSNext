import { invoiceSerial } from "./invoice";

/**
 * Filter returnable invoices in place by invoice number (short serial or full name),
 * customer name, or contact mobile.
 *
 * @param {Array<Object>} invoices
 * @param {string} searchTerm
 * @returns {Array<Object>}
 */
export function filterReturnInvoices(invoices, searchTerm) {
	if (!Array.isArray(invoices)) return [];
	const term = typeof searchTerm === "string" ? searchTerm.trim().toLowerCase() : "";
	if (!term) return invoices;

	return invoices.filter((invoice) => {
		if (!invoice) return false;
		const name = invoice.name ? String(invoice.name).toLowerCase() : "";
		const serial = invoice.name ? String(invoiceSerial(invoice.name)).toLowerCase() : "";
		const customerName = invoice.customer_name
			? String(invoice.customer_name).toLowerCase()
			: "";
		const contactMobile = invoice.contact_mobile
			? String(invoice.contact_mobile).toLowerCase()
			: "";

		return (
			name.includes(term) ||
			serial.includes(term) ||
			customerName.includes(term) ||
			contactMobile.includes(term)
		);
	});
}
