"""Focused unit checks for customer dues input validation."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pos_next.api import customer_dues


class TestCustomerDuesValidation(unittest.TestCase):
	def test_idempotency_marker_survives_payment_entry_set_remarks(self):
		from erpnext.accounts.doctype.payment_entry.payment_entry import PaymentEntry

		marker = "[POS_DUE_REQ:req-1:abc123]"
		entry = SimpleNamespace(custom_remarks=0, remarks="")
		customer_dues._set_preserved_remarks(entry, f"Customer dues\n{marker}")

		PaymentEntry.set_remarks(entry)

		self.assertEqual(entry.custom_remarks, 1)
		self.assertIn(marker, entry.remarks)

	def test_rejects_non_positive_and_non_finite_amounts(self):
		for amount in (0, -1, "NaN", "Infinity", "-Infinity"):
			with self.subTest(amount=amount):
				with self.assertRaises(customer_dues.frappe.ValidationError):
					customer_dues._validated_amount(amount)

	def test_accepts_positive_full_or_partial_amount(self):
		self.assertEqual(customer_dues._validated_amount("100"), 100)
		self.assertEqual(customer_dues._validated_amount("12.34"), 12.34)

	def test_amount_is_normalized_to_currency_precision(self):
		self.assertEqual(customer_dues._validated_amount("12.345"), 12.35)


if __name__ == "__main__":
	unittest.main()
