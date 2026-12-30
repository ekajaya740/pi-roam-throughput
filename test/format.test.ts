// The throughput meter's formatting and live/last calculations.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { AssistantMessage } from "@earendil-works/pi-roam/v1/web";
import { formatTps, lastTps, liveTps, outputTokens } from "../format.ts";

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

it("estimates output tokens from content when usage is absent", () => {
	const answer = message(0, [{ type: "text", text: "a".repeat(35) }]);
	assert.equal(outputTokens(answer), 10);
});

it("computes live throughput from the partial message", () => {
	const answer = message(0, [{ type: "text", text: "a".repeat(35) }]);
	answer.timestamp = 1000;
	assert.equal(liveTps(answer, 3000), 5);
});

it("reads the newest committed answer's throughput", () => {
	const answer = message(20);
	answer.durationMs = 2000;
	assert.equal(lastTps([{ model: [answer] }]), 10);
});
