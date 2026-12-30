// Recent throughput statistics from a conversation's committed assistant messages.

import type { AssistantMessage, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { outputTokens } from "./format.ts";

/** One committed assistant response's throughput and token details. */
export type ResponseStat = {
	readonly key: string;
	readonly timestamp: number;
	readonly provider: string;
	readonly model: string;
	readonly output: number;
	readonly durationMs: number;
	readonly tps: number;
	readonly input: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly reasoning: number | undefined;
	readonly stopReason: string;
	readonly cost: number;
	readonly thinking: string | undefined;
};

/** The recent committed responses of one conversation, in chronological order. */
export type ThroughputStats = {
	readonly responses: readonly ResponseStat[];
	readonly count: number;
	readonly totalOutput: number;
	readonly totalDuration: number;
	readonly totalReasoning: number;
	readonly averageTps: number | undefined;
	readonly peakTps: number | undefined;
};

/** No responses yet. */
export const EMPTY_STATS: ThroughputStats = {
	responses: [],
	count: 0,
	totalOutput: 0,
	totalDuration: 0,
	totalReasoning: 0,
	averageTps: undefined,
	peakTps: undefined,
};

/** Ignore very short or tiny responses when picking a peak, so a one-token burst does not win. */
const PEAK_MIN_TOKENS = 8;
const PEAK_MIN_DURATION_MS = 200;

/** Committed responses of `conversation` from the view's entries. */
export function throughputStats(entries: readonly EntryRecord[], conversation: string): ThroughputStats {
	const responses: ResponseStat[] = [];
	for (const entry of entries) {
		if (String(entry.conversationId) !== conversation) continue;
		let index = 0;
		for (const message of entry.model ?? []) {
			if (message.role !== "assistant") continue;
			const stat = statOf(message, `${entry.id}:${index++}`);
			if (stat !== undefined) responses.push(stat);
		}
	}
	if (responses.length === 0) return EMPTY_STATS;
	const totalOutput = responses.reduce((sum, response) => sum + response.output, 0);
	const totalDuration = responses.reduce((sum, response) => sum + response.durationMs, 0);
	const totalReasoning = responses.reduce((sum, response) => sum + (response.reasoning ?? 0), 0);
	const averageTps = totalDuration > 0 ? totalOutput / (totalDuration / 1000) : undefined;
	const candidates = responses.filter(
		(response) => response.output >= PEAK_MIN_TOKENS && response.durationMs >= PEAK_MIN_DURATION_MS,
	);
	const pool = candidates.length > 0 ? candidates : responses;
	const peakTps = Math.max(...pool.map((response) => response.tps));
	return { responses, count: responses.length, totalOutput, totalDuration, totalReasoning, averageTps, peakTps };
}

function statOf(message: AssistantMessage, key: string): ResponseStat | undefined {
	const durationMs = message.durationMs;
	if (durationMs === undefined || durationMs <= 0) return undefined;
	const output = outputTokens(message);
	if (output <= 0) return undefined;
	return {
		key,
		timestamp: message.timestamp,
		provider: String(message.provider),
		model: String(message.model),
		output,
		durationMs,
		tps: output / (durationMs / 1000),
		input: message.usage.input,
		cacheRead: message.usage.cacheRead,
		cacheWrite: message.usage.cacheWrite,
		reasoning: message.usage.reasoning,
		stopReason: String(message.stopReason),
		cost: message.usage.cost.total,
		thinking: message.thinkingLevel ?? message.providerThinkingLevel,
	};
}
