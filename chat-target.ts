// Finds the chat pane on the page and gives the meter a small host inside its top-left corner. The pane is
// the conversation's AttachDrop zone around [data-transcript]; both the coding app's session frame and the
// standalone transcript view render it. Two meters share one stack, so separate plugins stack neatly.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useEffect, useState } from "react";

/** Where the meter belongs: the chat pane and the session/conversation shown in it. */
export type ChatTarget = {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly zone: HTMLElement;
};

const STACK_ATTR = "data-pi-roam-chat-meters";
const STACK_STYLE =
	"position:absolute;top:8px;left:12px;z-index:3;display:flex;align-items:center;gap:8px;pointer-events:none;";

/** The visible chat pane's target, or none while no transcript is on the page. */
export function findChatTarget(root: ParentNode = document): ChatTarget | null {
	const transcripts = [...root.querySelectorAll<HTMLElement>("[data-transcript]")];
	const transcript = transcripts.find((element) => element.getClientRects().length > 0) ?? transcripts[0];
	if (transcript === undefined) return null;
	const frame = transcript.closest<HTMLElement>("[data-coding-session], [data-transcript-session]");
	const session = frame?.getAttribute("data-coding-session") ?? frame?.getAttribute("data-transcript-session");
	const conversation = transcript.getAttribute("data-transcript");
	if (session === null || session === undefined || session === "" || conversation === null || conversation === "") {
		return null;
	}
	const zone = transcript.closest<HTMLElement>("[data-attach-drop]") ?? transcript;
	if (zone === transcript && getComputedStyle(transcript).position === "static") {
		transcript.style.position = "relative";
	}
	return { session: session as SessionId, conversation: conversation as ConversationKey, zone };
}

function sameTarget(a: ChatTarget | null, b: ChatTarget | null): boolean {
	return (
		a === b ||
		(a !== null && b !== null && a.session === b.session && a.conversation === b.conversation && a.zone === b.zone)
	);
}

/** Whether `current` still names the transcript inside its zone. */
function stillCurrent(current: ChatTarget | null): boolean {
	if (current === null || !current.zone.isConnected) return false;
	const transcript = current.zone.matches("[data-transcript]")
		? current.zone
		: current.zone.querySelector<HTMLElement>("[data-transcript]");
	if (transcript === null) return false;
	const frame = transcript.closest<HTMLElement>("[data-coding-session], [data-transcript-session]");
	const session = frame?.getAttribute("data-coding-session") ?? frame?.getAttribute("data-transcript-session");
	return transcript.getAttribute("data-transcript") === current.conversation && session === current.session;
}

/** Follows the page for the chat pane on it. */
export function useChatTarget(): ChatTarget | null {
	const [target, setTarget] = useState<ChatTarget | null>(null);
	useEffect(() => {
		let current: ChatTarget | null = null;
		const update = () => {
			if (stillCurrent(current)) return;
			const next = findChatTarget();
			if (sameTarget(current, next)) return;
			current = next;
			setTarget(next);
		};
		update();
		const observer = new MutationObserver(update);
		observer.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["data-transcript", "data-coding-session", "data-transcript-session"],
		});
		window.addEventListener("popstate", update);
		window.addEventListener("hashchange", update);
		return () => {
			observer.disconnect();
			window.removeEventListener("popstate", update);
			window.removeEventListener("hashchange", update);
		};
	}, []);
	return target;
}

/** A portal host for one meter in the shared top-left stack of `zone`. */
export function useMeterHost(zone: HTMLElement | undefined, name: string): HTMLElement | null {
	const [host, setHost] = useState<HTMLElement | null>(null);
	useEffect(() => {
		if (zone === undefined || !zone.isConnected) {
			setHost(null);
			return;
		}
		let stack = zone.querySelector<HTMLElement>(`[${STACK_ATTR}]`);
		if (stack === null) {
			stack = document.createElement("div");
			stack.setAttribute(STACK_ATTR, "");
			stack.style.cssText = STACK_STYLE;
			zone.append(stack);
		}
		const element = document.createElement("div");
		element.setAttribute("data-pi-roam-chat-meter", name);
		element.style.display = "contents";
		stack.append(element);
		setHost(element);
		return () => {
			element.remove();
			if (stack !== null && stack.childElementCount === 0) stack.remove();
			setHost(null);
		};
	}, [zone, name]);
	return host;
}
