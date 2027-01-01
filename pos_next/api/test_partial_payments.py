import unittest
from types import SimpleNamespace
from unittest.mock import patch

from pos_next.api import partial_payments


class TestAddPaymentToPartialInvoice(unittest.TestCase):
	@patch("pos_next.api.partial_payments.get_partial_payment_details")
	@patch("pos_next.api.partial_payments.create_payment_entry", return_value="PE-0001")
	@patch("pos_next.api.partial_payments.frappe.db.savepoint")
	@patch("pos_next.api.partial_payments.frappe.has_permission", return_value=True)
	@patch(
		"pos_next.api.partial_payments.frappe.get_doc",
		return_value=SimpleNamespace(outstanding_amount=1150),
	)
	def test_700_payment_on_1150_debt_creates_one_payment_entry_for_opening_shift(
		self, _invoice, _permission, _savepoint, create_entry, get_details,
	):
		get_details.return_value = {
			"outstanding_amount": 450,
			"paid_amount": 1200,
		}

		result = partial_payments.add_payment_to_partial_invoice(
			"SINV-00001",
			[{"mode_of_payment": "Cash", "amount": 700}],
			pos_opening_shift="SHIFT-1",
		)

		create_entry.assert_called_once_with(
			invoice_name="SINV-00001",
			amount=700,
			mode_of_payment="Cash",
			payment_account=None,
			reference_no=None,
			remarks="POS Payment - Cash",
			pos_opening_shift="SHIFT-1",
		)
		self.assertEqual(result["outstanding_amount"], 450)
		self.assertEqual(result["payment_entries_created"], ["PE-0001"])


if __name__ == "__main__":
	unittest.main()
