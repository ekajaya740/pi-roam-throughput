// Throughput formatting and the live/last tokens-per-second measures.

import type { AssistantMessage } from "@earendil-works/pi-roam/v1/web";

/** Characters per token used by pi-ai's estimate; live partials may not report usage yet. */
const CHARS_PER_TOKEN = 3.5;

/** Short tokens-per-second figure for the meter. */
export function formatTps(tps: number): string {
	if (!Number.isFinite(tps) || tps <= 0) return "–";
	if (tps >= 100) return String(Math.round(tps));
	return tps.toFixed(1);
}

/** Output tokens a partial or committed assistant message produced. */
export function outputTokens(message: AssistantMessage): number {
	if (message.usage.output > 0) return message.usage.output;
	let chars = 0;
	for (const block of message.content) {
		if (block.type === "text") chars += block.text.length;
		else if (block.type === "thinking") chars += block.thinking.length;
		else if (block.type === "toolCall") chars += block.name.length + jsonLength(block.arguments);
	}
	return chars === 0 ? 0 : Math.ceil(chars / CHARS_PER_TOKEN);
}

function jsonLength(value: unknown): number {
	try {
		return JSON.stringify(value)?.length ?? 0;
	} catch {
		return 0;
	}
}

/** Throughput of an in-flight response, from its start until `now`. */
export function liveTps(message: AssistantMessage, now: number): number | undefined {
	const tokens = outputTokens(message);
	if (tokens <= 0) return undefined;
	const elapsed = Math.max(now - message.timestamp, 1);
	return tokens / (elapsed / 1000);
}

/** Throughput of the newest committed assistant message that reports its duration. */
export function lastTps(entries: readonly { readonly model?: readonly unknown[] }[]): number | undefined {
	for (let index = entries.length - 1; index >= 0; index--) {
		const messages = entries[index]?.model;
		if (messages === undefined) continue;
		for (let at = messages.length - 1; at >= 0; at--) {
			const message = messages[at] as AssistantMessage | undefined;
			if (message?.role !== "assistant") continue;
			const duration = message.durationMs;
			if (duration === undefined || duration <= 0) continue;
			const tokens = outputTokens(message);
			if (tokens <= 0) continue;
			return tokens / (duration / 1000);
		}
	}
	return undefined;
}
