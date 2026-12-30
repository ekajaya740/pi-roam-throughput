// The throughput meter's formatting and live calculation.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { AssistantMessage } from "@earendil-works/pi-roam/v1/web";
import { formatClock, formatCost, formatDuration, formatTokens, formatTps, liveTps, outputTokens } from "../format.ts";

function message(output: number, content: AssistantMessage["content"] = []): AssistantMessage {
	return {
		role: "assistant",
		content,
		api: "openai-completions",
		provider: "test",
		model: "test",
		usage: {
			input: 0,
			output,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: output,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: 0,
	};
}

it("formats tokens per second", () => {
	assert.equal(formatTps(0), "–");
	assert.equal(formatTps(42.14), "42.1");
	assert.equal(formatTps(123.6), "124");
});

it("formats tokens, durations, clock times and costs", () => {
	assert.equal(formatTokens(0), "0");
	assert.equal(formatTokens(999), "999");
	assert.equal(formatTokens(24_100), "24.1K");
	assert.equal(formatTokens(1_200_000), "1.2M");
	assert.equal(formatDuration(0), "0 ms");
	assert.equal(formatDuration(870), "870 ms");
	assert.equal(formatDuration(8700), "8.7 s");
	assert.equal(formatDuration(182_000), "3m 02s");
	assert.equal(formatDuration(3_840_000), "1h 04m");
	assert.equal(formatCost(0), "$0.00");
	assert.equal(formatCost(0.0042), "$0.0042");
	assert.equal(formatCost(0.07), "$0.07");
	assert.match(formatClock(1_700_000_000_000), /\d{1,2}:\d{2}/);
});

it("estimates output tokens from content when usage is absent", () => {
	const answer = message(0, [{ type: "text", text: "a".repeat(35) }]);
	assert.equal(outputTokens(answer), 10);
});

it("computes live throughput from the partial message", () => {
	const answer = message(0, [{ type: "text", text: "a".repeat(35) }]);
	answer.timestamp = 1000;
	assert.equal(liveTps(answer, 3000), 5);
});
