export function parseServerTimestamp(value) {
	// ERP timestamps are UTC-naive and may include microseconds; Date parses milliseconds.
	return `${value.replace(" ", "T").replace(/\.(\d{3})\d+$/, ".$1")}Z`;
}
