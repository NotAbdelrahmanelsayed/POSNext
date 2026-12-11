import { isPhoneViewport } from "./phoneToast";

export function scrollInputIntoViewOnPhone(target, width) {
	if (!isPhoneViewport(width)) return false;
	if (!target || typeof target.scrollIntoView !== "function") return false;
	target.scrollIntoView({ block: "center", behavior: "smooth" });
	return true;
}
