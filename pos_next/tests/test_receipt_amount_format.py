import json
from pathlib import Path

from jinja2.sandbox import SandboxedEnvironment


ROOT = Path(__file__).parents[1] / "pos_next" / "print_format"


def test_receipt_amounts_use_currency_precision_and_trim_only_zeroes():
	for name, field in (
		("pos_next_receipt/pos_next_receipt.json", "html"),
		("pos_next_esc_pos_receipt/pos_next_esc_pos_receipt.json", "raw_commands"),
	):
		data = json.loads((ROOT / name).read_text())
		template = data[field]
		assert 'doc.precision("grand_total") if doc.precision("grand_total") is not none else 2' in template
		assert 'formatted.rstrip("0").rstrip(".")' in template
		assert '"%.2f"|format(' not in template
		assert "0.00" not in template
		assert template.count("money(") >= 10
		assert template.count("macro money(") == 1
		# A literal backslash-n after a tag prints as text
		assert "%}\\n" not in template
		macro = template.split("{%- macro money(value) -%}", 1)[1].split("{%- endmacro -%}", 1)[0]
		env = SandboxedEnvironment()
		for precision, values in (
			(0, [(None, "0"), (0, "0"), (-100, "-100"), (100, "100"), (1234567.5, "1,234,568")]),
			(2, [(None, "0"), (0, "0"), (-100, "-100"), (100, "100"), (1234567.5, "1,234,567.5")]),
			(3, [(None, "0"), (0, "0"), (-100, "-100"), (100, "100"), (1234567.5, "1,234,567.5")]),
		):
			rendered = env.from_string(
				'{%- set currency_precision = precision -%}{%- macro money(value) -%}'
				+ macro
				+ '{%- endmacro -%}{{ money(value) }}'
			)
			for value, expected in values:
				assert rendered.render(value=value, precision=precision) == expected
