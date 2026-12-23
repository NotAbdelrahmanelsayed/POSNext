import json
from pathlib import Path


ROOT = Path(__file__).parents[1] / "pos_next" / "print_format"


def test_receipt_amounts_use_currency_precision_and_trim_only_zeroes():
	for name, field in (
		("pos_next_receipt/pos_next_receipt.json", "html"),
		("pos_next_esc_pos_receipt/pos_next_esc_pos_receipt.json", "raw_commands"),
	):
		data = json.loads((ROOT / name).read_text())
		template = data[field]
		assert 'doc.precision("grand_total") or 2' in template
		assert 'formatted.rstrip("0").rstrip(".")' in template
		assert '"%.2f"|format(' not in template
		assert "0.00" not in template
		assert template.count("money(") >= 10
