// The throughput meter on the page: a chip at the top-left of the chat showing live tokens per second
// while the model streams, and the last response's throughput when it is idle. Pressing the chip opens
// a compact stats modal with a recent throughput graph, recent stats, and the latest responses.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import type { AssistantMessage, ConversationView, LiveState } from "@earendil-works/pi-roam/v1/web";
import { createPortal, pageHold, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	Fragment,
	type KeyboardEvent as ReactKeyboardEvent,
	type RefObject,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { useChatTarget, useMeterHost } from "./chat-target.ts";
import { formatClock, formatCost, formatDuration, formatTokens, formatTps, liveTps, outputTokens } from "./format.ts";
import { messages } from "./messages.ts";
import styles from "./meter.module.css";
import { EMPTY_STATS, type ResponseStat, type ThroughputStats, throughputStats } from "./stats.ts";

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
	const [open, setOpen] = useState(false);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const dialogRef = useRef<HTMLDivElement>(null);
	const closeRef = useRef<HTMLButtonElement>(null);
	const titleId = useId();
	const hold = useHeld(AgentConversation, { session, conversation }, ["view"]);
	const view = hold.kind === "ready" ? (hold.held.data.view as ConversationView | null) : undefined;
	const live = view?.docs["pi.live"] as LiveState | undefined;
	const partial = live?.generation?.message as AssistantMessage | undefined;
	const streaming = view !== undefined && view !== null && partial !== undefined && live?.run !== undefined;
	const now = useNow(streaming);
	const entries = view?.entries;
	const stats = useMemo(
		() => (entries === undefined ? EMPTY_STATS : throughputStats(entries, String(conversation))),
		[entries, conversation],
	);
	const liveValue = streaming && partial !== undefined ? liveTps(partial, now) : undefined;

	// Focus moves into the popup and returns to the chip when it closes; Escape dismisses it.
	useEffect(() => {
		if (!open) return;
		closeRef.current?.focus();
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("keydown", onKey);
			triggerRef.current?.focus();
		};
	}, [open]);

	if (hold.kind === "unavailable" || hold.kind === "failed") return null;
	if (hold.kind === "ready" && view === null) return null;

	const last = stats.responses.at(-1);
	const tps = streaming ? liveValue : last?.tps;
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
		<>
			<button
				aria-expanded={open}
				aria-haspopup="dialog"
				className={styles.chip}
				data-pi-roam-throughput=""
				data-streaming={streaming ? "" : undefined}
				onClick={() => setOpen(true)}
				ref={triggerRef}
				title={name}
				type="button"
			>
				<span aria-hidden="true" className={styles.dot} />
				<span className={styles.label}>{t("throughputTitle")}</span>
				<span className={styles.value} data-pi-roam-throughput-value="">
					{shown}
				</span>
				<span aria-hidden="true" className={styles.chevron}>
					▾
				</span>
			</button>
			{open
				? createPortal(
						<ThroughputPopup
							closeRef={closeRef}
							dialogRef={dialogRef}
							liveValue={liveValue}
							loading={view === undefined}
							now={now}
							onClose={() => setOpen(false)}
							partial={partial}
							stats={stats}
							streaming={streaming}
							titleId={titleId}
						/>,
						document.body,
					)
				: null}
		</>
	);
}

/** What the stats popup reads of the conversation and its live request. */
function ThroughputPopup({
	stats,
	streaming,
	partial,
	now,
	liveValue,
	loading,
	onClose,
	closeRef,
	dialogRef,
	titleId,
}: {
	readonly stats: ThroughputStats;
	readonly streaming: boolean;
	readonly partial: AssistantMessage | undefined;
	readonly now: number;
	readonly liveValue: number | undefined;
	readonly loading: boolean;
	readonly onClose: () => void;
	readonly closeRef: RefObject<HTMLButtonElement | null>;
	readonly dialogRef: RefObject<HTMLDivElement | null>;
	readonly titleId: string;
}) {
	const { t } = useMessages(messages);
	const [expanded, setExpanded] = useState<string | null>(null);
	const recent = useMemo(() => [...stats.responses].reverse().slice(0, 10), [stats.responses]);
	const last = stats.responses.at(-1);
	const heroTps = streaming ? liveValue : last?.tps;
	const heroCaption = streaming
		? liveValue === undefined
			? t("throughputLoading")
			: t("throughputHeroLive")
		: last === undefined
			? t("throughputNone")
			: t("throughputHeroLast");
	const heroModel = streaming ? partial?.model : last?.model;
	const status = loading
		? t("throughputStatusLoading")
		: streaming
			? t("throughputStatusLive")
			: t("throughputStatusIdle");
	return (
		<div className={styles.backdrop}>
			<button aria-hidden="true" className={styles.backdropButton} onClick={onClose} tabIndex={-1} type="button" />
			<div
				aria-labelledby={titleId}
				aria-modal="true"
				className={styles.hub}
				onKeyDown={(event) => trapFocus(event, dialogRef.current)}
				ref={dialogRef}
				role="dialog"
				tabIndex={-1}
			>
				<header className={styles.head}>
					<h2 className={styles.title} id={titleId}>
						{t("throughputTitle")}
					</h2>
					<span className={styles.status} data-live={streaming ? "" : undefined}>
						<span aria-hidden="true" className={styles.statusDot} />
						{status}
					</span>
					<button
						aria-label={t("throughputClose")}
						className={styles.close}
						onClick={onClose}
						ref={closeRef}
						type="button"
					>
						×
					</button>
				</header>
				<div className={styles.body}>
					<div className={styles.hero}>
						<div className={styles.heroMain}>
							<span className={styles.heroValue}>{heroTps === undefined ? "–" : formatTps(heroTps)}</span>
							<span className={styles.heroUnit}>{t("throughputUnit")}</span>
						</div>
						<div className={styles.heroCaption}>
							{heroCaption}
							{heroModel === undefined ? null : ` · ${heroModel}`}
						</div>
					</div>
					<RecentGraph
						label={t("throughputGraphTitle")}
						liveValue={streaming ? liveValue : undefined}
						responses={stats.responses}
						unit={t("throughputUnit")}
					/>
					{streaming && partial !== undefined ? (
						<section className={styles.section}>
							<h3 className={styles.sectionTitle}>{t("throughputLiveRequest")}</h3>
							<div className={styles.liveCard}>
								<div className={styles.liveModel}>{partial.model}</div>
								<div className={styles.liveFacts}>
									<Fact
										label={t("throughputElapsed")}
										value={formatDuration(Math.max(now - partial.timestamp, 0))}
									/>
									<Fact label={t("throughputOutputTokens")} value={formatTokens(outputTokens(partial))} />
									<Fact
										label={t("throughputColumnTps")}
										value={liveValue === undefined ? "–" : `${formatTps(liveValue)} ${t("throughputUnit")}`}
									/>
								</div>
							</div>
						</section>
					) : null}
					<section className={styles.section}>
						<h3 className={styles.sectionTitle}>{t("throughputStatsTitle")}</h3>
						<div className={styles.stats}>
							<Stat
								label={t("throughputAverage")}
								value={stats.averageTps === undefined ? "–" : formatTps(stats.averageTps)}
							/>
							<Stat
								label={t("throughputPeak")}
								value={stats.peakTps === undefined ? "–" : formatTps(stats.peakTps)}
							/>
							<Stat label={t("throughputResponses")} value={String(stats.count)} />
							<Stat label={t("throughputOutputTokens")} value={formatTokens(stats.totalOutput)} />
							<Stat label={t("throughputGenerationTime")} value={formatDuration(stats.totalDuration)} />
							<Stat
								label={t("throughputReasoning")}
								value={stats.totalReasoning > 0 ? formatTokens(stats.totalReasoning) : "–"}
							/>
						</div>
					</section>
					<section className={styles.section}>
						<h3 className={styles.sectionTitle}>{t("throughputRecentTitle")}</h3>
						{recent.length === 0 ? (
							<div className={styles.empty}>{t("throughputNoResponses")}</div>
						) : (
							<div className={styles.recent}>
								<div className={styles.recentHead}>
									<span>{t("throughputColumnAt")}</span>
									<span>{t("throughputColumnModel")}</span>
									<span>{t("throughputColumnTokens")}</span>
									<span className={styles.headDuration}>{t("throughputColumnDuration")}</span>
									<span>{t("throughputColumnTps")}</span>
									<span />
								</div>
								{recent.map((response) => {
									const isOpen = expanded === response.key;
									return (
										<Fragment key={response.key}>
											<button
												aria-expanded={isOpen}
												className={styles.row}
												onClick={() => setExpanded(isOpen ? null : response.key)}
												type="button"
											>
												<span className={styles.rowAt}>{formatClock(response.timestamp)}</span>
												<span className={styles.rowModel} title={`${response.provider}/${response.model}`}>
													{response.model}
												</span>
												<span>{formatTokens(response.output)}</span>
												<span className={styles.rowDuration}>{formatDuration(response.durationMs)}</span>
												<span>{formatTps(response.tps)}</span>
												<span aria-hidden="true" className={styles.rowChevron}>
													{isOpen ? "▾" : "▸"}
												</span>
											</button>
											{isOpen ? (
												<div className={styles.detail}>
													<Fact
														label={t("throughputDetailModel")}
														value={`${response.provider}/${response.model}`}
													/>
													<Fact label={t("throughputDetailInput")} value={formatTokens(response.input)} />
													<Fact
														label={t("throughputDetailCacheRead")}
														value={formatTokens(response.cacheRead)}
													/>
													<Fact
														label={t("throughputDetailCacheWrite")}
														value={formatTokens(response.cacheWrite)}
													/>
													<Fact
														label={t("throughputDetailReasoning")}
														value={
															response.reasoning === undefined ? "–" : formatTokens(response.reasoning)
														}
													/>
													<Fact label={t("throughputDetailStop")} value={response.stopReason} />
													<Fact label={t("throughputDetailCost")} value={formatCost(response.cost)} />
													{response.thinking === undefined ? null : (
														<Fact label={t("throughputDetailThinking")} value={response.thinking} />
													)}
												</div>
											) : null}
										</Fragment>
									);
								})}
							</div>
						)}
					</section>
				</div>
				<footer className={styles.foot}>{t("throughputFooter")}</footer>
			</div>
		</div>
	);
}

/** The recent responses as bars, with the current live request at the end when streaming. */
function RecentGraph({
	responses,
	liveValue,
	unit,
	label,
}: {
	readonly responses: readonly ResponseStat[];
	readonly liveValue: number | undefined;
	readonly unit: string;
	readonly label: string;
}) {
	const bars = responses.slice(-20);
	if (bars.length === 0 && liveValue === undefined) return null;
	const max = Math.max(...bars.map((response) => response.tps), liveValue ?? 0, 1);
	return (
		<section className={styles.section}>
			<h3 className={styles.sectionTitle}>{label}</h3>
			<div aria-hidden="true" className={styles.graph}>
				{bars.map((response) => (
					<span
						className={styles.bar}
						key={response.key}
						style={{ height: `${Math.max((response.tps / max) * 100, 4)}%` }}
						title={`${formatTps(response.tps)} ${unit}`}
					/>
				))}
				{liveValue === undefined ? null : (
					<span
						className={`${styles.bar} ${styles.liveBar}`}
						data-live=""
						style={{ height: `${Math.max((liveValue / max) * 100, 4)}%` }}
					/>
				)}
			</div>
		</section>
	);
}

function Stat({ label, value }: { readonly label: string; readonly value: string }) {
	return (
		<div className={styles.stat}>
			<span className={styles.statLabel}>{label}</span>
			<span className={styles.statValue}>{value}</span>
		</div>
	);
}

function Fact({ label, value }: { readonly label: string; readonly value: string }) {
	return (
		<div className={styles.fact}>
			<span className={styles.factLabel}>{label}</span>
			<span className={styles.factValue}>{value}</span>
		</div>
	);
}

/** Keep Tab and Shift+Tab inside the modal while it is open. */
function trapFocus(event: ReactKeyboardEvent<HTMLDivElement>, root: HTMLDivElement | null): void {
	if (event.key !== "Tab" || root === null) return;
	const items = [...root.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]")].filter(
		(element) => !element.hasAttribute("disabled") && element.tabIndex >= 0,
	);
	if (items.length === 0) return;
	const first = items[0]!;
	const last = items[items.length - 1]!;
	if (event.shiftKey && document.activeElement === first) {
		event.preventDefault();
		last.focus();
	} else if (!event.shiftKey && document.activeElement === last) {
		event.preventDefault();
		first.focus();
	}
}
