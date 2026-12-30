// Throughput formatting and the live tokens-per-second measure.

import type { AssistantMessage } from "@earendil-works/pi-roam/v1/web";

/** Characters per token used by pi-ai's estimate; live partials may not report usage yet. */
const CHARS_PER_TOKEN = 3.5;

/** Short tokens-per-second figure for the meter. */
export function formatTps(tps: number): string {
	if (!Number.isFinite(tps) || tps <= 0) return "–";
	if (tps >= 100) return String(Math.round(tps));
	return tps.toFixed(1);
}

/** A compact token count ("24.1K"). */
export function formatTokens(tokens: number): string {
	if (!Number.isFinite(tokens) || tokens <= 0) return "0";
	if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
	if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}K`;
	return String(Math.round(tokens));
}

/** A compact duration ("8.7s", "3m 02s", "1h 04m"). */
export function formatDuration(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) return "0 ms";
	if (ms < 1000) return `${Math.round(ms)} ms`;
	const seconds = ms / 1000;
	if (seconds < 60) return `${seconds.toFixed(1)} s`;
	const totalSeconds = Math.round(seconds);
	const minutes = Math.floor(totalSeconds / 60);
	const rest = totalSeconds % 60;
	if (minutes < 60) return `${minutes}m ${String(rest).padStart(2, "0")}s`;
	const hours = Math.floor(minutes / 60);
	return `${hours}h ${String(minutes % 60).padStart(2, "0")}m`;
}

/** The local clock time of a response ("14:52"). */
export function formatClock(timestamp: number): string {
	if (!Number.isFinite(timestamp) || timestamp <= 0) return "–";
	return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(timestamp);
}

/** A cost for the response detail. */
export function formatCost(amount: number): string {
	if (!Number.isFinite(amount) || amount <= 0) return "$0.00";
	if (amount < 0.01) return `$${amount.toFixed(4)}`;
	return `$${amount.toFixed(2)}`;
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
