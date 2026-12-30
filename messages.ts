// The throughput meter's texts people read, in English and German.

import { piRoamThroughputPlugin } from "./plugin.ts";

export const messages = piRoamThroughputPlugin.messages({
	en: {
		throughputTitle: "Throughput",
		throughputUnit: "tok/s",
		throughputLoading: "Throughput: loading",
		throughputNone: "Throughput: no answer yet",
		throughputLive: (tps: string) => `Live throughput: ${tps} tokens per second`,
		throughputLast: (tps: string) => `Last response throughput: ${tps} tokens per second`,
	},
	de: {
		throughputTitle: "Durchsatz",
		throughputUnit: "Tok./s",
		throughputLoading: "Durchsatz: wird geladen",
		throughputNone: "Durchsatz: noch keine Antwort",
		throughputLive: (tps: string) => `Live-Durchsatz: ${tps} Token pro Sekunde`,
		throughputLast: (tps: string) => `Durchsatz der letzten Antwort: ${tps} Token pro Sekunde`,
	},
});
