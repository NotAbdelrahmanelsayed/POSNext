/**
 * Pure helpers for the POS cart's single default (walk-in) customer.
 *
 * The cart loads one default customer from the POS Profile (often a Customer
 * whose doc `name` differs from its display `customer_name`, e.g.
 * name="عميل نقدى", customer_name="زبون عابر"). Clearing a chosen customer must
 * always return to that exact default customer, never to a raw profile ID stub
 * when the resolved customer is known.
 */

/**
 * Extract the canonical customer doc name (ID) from a customer object or string.
 * @param {Object|string|null|undefined} customer
 * @returns {string|null}
 */
export function getCustomerId(customer) {
	if (!customer) return null
	if (typeof customer === "string") {
		const trimmed = customer.trim()
		return trimmed || null
	}
	if (typeof customer === "object" && typeof customer.name === "string") {
		const trimmed = customer.name.trim()
		return trimmed || null
	}
	return null
}

/**
 * Find a customer record by its doc `name` in a cached customers list.
 * @param {string} id
 * @param {Array} customers
 * @returns {Object|null}
 */
function findInCustomers(id, customers) {
	if (!id || !Array.isArray(customers) || customers.length === 0) return null
	return customers.find((c) => getCustomerId(c) === id) || null
}

/**
 * Resolve the single default customer object for the cart.
 * Prefers the resolved `defaultCustomer` loaded from the server, then a matching
 * entry from the cached `customers` list (for offline loads), and finally a
 * minimal `{ name, customer_name }` object built from `profileCustomer`.
 *
 * @param {Object|string|null|undefined} defaultCustomer
 * @param {string|Object|null|undefined} profileCustomer
 * @param {Array} [customers=[]]
 * @returns {Object|null}
 */
export function resolveDefaultCustomer(
	defaultCustomer,
	profileCustomer = null,
	customers = [],
) {
	const defaultId = getCustomerId(defaultCustomer)
	if (defaultId) {
		if (typeof defaultCustomer === "object") {
			if (defaultCustomer.customer_name) return defaultCustomer
			const cached = findInCustomers(defaultId, customers)
			return cached
				? { ...cached, ...defaultCustomer, customer_name: cached.customer_name || defaultId }
				: { ...defaultCustomer, customer_name: defaultId }
		}
		const cached = findInCustomers(defaultId, customers)
		return cached || { name: defaultId, customer_name: defaultId }
	}

	const profileId = getCustomerId(profileCustomer)
	if (!profileId) return null

	const cached = findInCustomers(profileId, customers)
	if (cached) return cached

	return { name: profileId, customer_name: profileId }
}

/**
 * Whether `customer` is the cart's default (walk-in) customer.
 * Compares by canonical customer `name` (ID) so display-name differences
 * between `name` and `customer_name` still match.
 *
 * @param {Object|string|null|undefined} customer
 * @param {Object|string|null|undefined} defaultCustomer
 * @param {string|Object|null|undefined} [profileCustomer=null]
 * @returns {boolean}
 */
export function isDefaultCustomer(
	customer,
	defaultCustomer,
	profileCustomer = null,
) {
	const currentId = getCustomerId(customer)
	if (!currentId) return false

	const defaultId =
		getCustomerId(defaultCustomer) || getCustomerId(profileCustomer)
	if (!defaultId) return false

	return currentId === defaultId
}

/**
 * Return the customer the cart should hold after clearing a chosen customer:
 * always the same single default customer used on load (or null when the POS
 * Profile has no default customer).
 *
 * @param {Object|string|null|undefined} defaultCustomer
 * @param {string|Object|null|undefined} [profileCustomer=null]
 * @param {Array} [customers=[]]
 * @returns {Object|null}
 */
export function customerAfterClear(
	defaultCustomer,
	profileCustomer = null,
	customers = [],
) {
	return resolveDefaultCustomer(defaultCustomer, profileCustomer, customers)
}
