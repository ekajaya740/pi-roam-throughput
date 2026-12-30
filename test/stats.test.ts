// The recent throughput statistics from committed assistant messages.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { AssistantMessage, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { EMPTY_STATS, throughputStats } from "../stats.ts";

function message(output: number, durationMs: number, extra: Partial<AssistantMessage> = {}): AssistantMessage {
	return {
		role: "assistant",
		content: [],
		api: "openai-completions",
		provider: "test",
		model: "model-a",
		usage: {
			input: 10,
			output,
			cacheRead: 2,
			cacheWrite: 1,
			reasoning: 3,
			totalTokens: output + 13,
			cost: { input: 0.01, output: 0.02, cacheRead: 0, cacheWrite: 0, total: 0.03 },
		},
		stopReason: "stop",
		timestamp: 1000,
		durationMs,
		...extra,
	};
}

function entry(id: number, conversationId: string, model: AssistantMessage[]): EntryRecord {
	return { id, conversationId, kind: "pi.assistant", model } as unknown as EntryRecord;
}

it("returns no stats for an empty conversation", () => {
	assert.deepEqual(throughputStats([], "c1"), EMPTY_STATS);
});

it("aggregates only the named conversation's responses", () => {
	const entries = [
		entry(1, "c1", [message(100, 1000)]),
		entry(2, "c2", [message(500, 1000)]),
		entry(3, "c1", [message(200, 4000, { timestamp: 2000 })]),
	];
	const stats = throughputStats(entries, "c1");
	assert.equal(stats.count, 2);
	assert.equal(stats.totalOutput, 300);
	assert.equal(stats.totalDuration, 5000);
	assert.equal(stats.totalReasoning, 6);
	assert.equal(stats.averageTps, 60);
	assert.equal(stats.peakTps, 100);
	assert.deepEqual(
		stats.responses.map((response) => response.output),
		[100, 200],
	);
});

it("ignores tiny bursts for peak throughput when a normal response exists", () => {
	const entries = [entry(1, "c1", [message(2, 100)]), entry(2, "c1", [message(50, 1000)])];
	const stats = throughputStats(entries, "c1");
	assert.equal(stats.count, 2);
	assert.equal(stats.peakTps, 50);
});

it("uses tiny responses for peak when nothing else exists", () => {
	const stats = throughputStats([entry(1, "c1", [message(2, 100)])], "c1");
	assert.equal(stats.peakTps, 20);
});

it("skips messages without a duration or output", () => {
	const entries = [
		entry(1, "c1", [message(100, 0), message(0, 1000), { ...message(50, 1000), durationMs: undefined }]),
	];
	assert.deepEqual(throughputStats(entries, "c1"), EMPTY_STATS);
});
