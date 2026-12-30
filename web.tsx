// The throughput meter on the page: a small chip at the top-left of the chat showing live tokens per second
// while the model streams, and the last response's throughput when it is idle.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { AssistantMessage, ConversationView, EntryRecord, LiveState } from "@earendil-works/pi-roam/v1/web";
import { createPortal, pageHold, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { useChatTarget, useMeterHost } from "./chat-target.ts";
import { formatTps, lastTps, liveTps } from "./format.ts";
import { messages } from "./messages.ts";
import styles from "./meter.module.css";

export default defineFacet((_host, self) => {
	pageHold(self, ThroughputHold);
	self.contribute(Translations, messages.translations);
});

/** The page hold: finds the chat pane and portals the meter into its top-left stack. */
function ThroughputHold() {
	const target = useChatTarget();
	const host = useMeterHost(target?.zone, "pi-roam-throughput");
	if (target === null || host === null) return null;
	return createPortal(<ThroughputMeter conversation={target.conversation} session={target.session} />, host);
}

/** A 250 ms clock while a response streams; idle otherwise. */
function useNow(active: boolean): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!active) return;
		setNow(Date.now());
		const timer = setInterval(() => setNow(Date.now()), 250);
		return () => clearInterval(timer);
	}, [active]);
	return now;
}

/** Live throughput while streaming, else the newest committed answer's throughput. */
function ThroughputMeter({
	session,
	conversation,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}) {
	const { t } = useMessages(messages);
	const hold = useHeld(AgentConversation, { session, conversation }, ["view"]);
	const view = hold.kind === "ready" ? (hold.held.data.view as ConversationView | null) : undefined;
	const live = view?.docs["pi.live"] as LiveState | undefined;
	const partial = live?.generation?.message as AssistantMessage | undefined;
	const streaming = view !== undefined && view !== null && partial !== undefined && live?.run !== undefined;
	const now = useNow(streaming);
	if (hold.kind === "unavailable" || hold.kind === "failed") return null;
	if (hold.kind === "ready" && view === null) return null;
	const tps =
		view === undefined || view === null
			? undefined
			: streaming && partial !== undefined
				? liveTps(partial, now)
				: lastTps(view.entries as readonly EntryRecord[]);
	const shown = tps === undefined ? "–" : `${formatTps(tps)} ${t("throughputUnit")}`;
	const name =
		tps === undefined
			? streaming
				? t("throughputLoading")
				: t("throughputNone")
			: streaming
				? t("throughputLive", formatTps(tps))
				: t("throughputLast", formatTps(tps));
	return (
		<span className={styles.chip} data-pi-roam-throughput="" data-streaming={streaming ? "" : undefined} title={name}>
			<span aria-hidden="true" className={styles.dot} />
			<span className={styles.label}>{t("throughputTitle")}</span>
			<span className={styles.value} data-pi-roam-throughput-value="">
				{shown}
			</span>
		</span>
	);
}
