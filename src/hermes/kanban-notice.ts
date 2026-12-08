import { Notice } from "obsidian";
import type { NotificationSettings } from "../types/snapshot";
import { type Alert } from "./kanban";
import { icon } from "./ui";

const STUCK: Record<string, { icon: string; headline: string; sticky: boolean } | undefined> = {
  blocked: { icon: "ban", headline: "Blocked — needs your input", sticky: true },
  block_loop_detected: { icon: "repeat", headline: "Sent to triage — needs a decision", sticky: true },
  gave_up: { icon: "circle-x", headline: "Stopped — Hermes couldn't finish it", sticky: true },
  crashed: { icon: "zap-off", headline: "Crashed — will retry automatically", sticky: false },
  timed_out: { icon: "timer-off", headline: "Timed out — will retry automatically", sticky: false },
};

export function watchesKanban(settings: NotificationSettings): boolean {
  return settings.notificationsEnabled && (settings.kanbanAttentionNotify || settings.kanbanFailureNotify);
}

/** One Notice per board. Only an explicit Open button navigates. */
export function noticeStuck(alerts: Alert[], open: (board: string, task?: string) => void, settings: NotificationSettings): void {
  if (!watchesKanban(settings)) return;
  const byBoard = new Map<string, Alert[]>();
  for (const a of alerts) {
    const needsAttention = a.kind === "blocked" || a.kind === "block_loop_detected";
    if (needsAttention ? settings.kanbanAttentionNotify : settings.kanbanFailureNotify) {
      byBoard.set(a.board, [...(byBoard.get(a.board) ?? []), a]);
    }
  }
  const look = (a: Alert) => STUCK[a.kind] ?? { icon: "triangle-alert", headline: a.kind, sticky: true };
  for (const list of byBoard.values()) {
    const [first] = list;
    if (!first) continue;
    const fragment = createFragment();
    const box = fragment.createDiv("hm-k-notice");
    const head = box.createDiv("hm-k-notice-head");
    const addOpen = (parent: HTMLElement, label: string, task?: string, accessibleLabel = label): void => {
      parent.createEl("button", { text: label, attr: { type: "button", "aria-label": accessibleLabel } }).addEventListener("click", event => {
        event.stopPropagation();
        notice.hide();
        open(first.board, task);
      });
    };
    if (list.length === 1) {
      icon(head, look(first).icon);
      head.createSpan({ text: look(first).headline });
      box.createDiv({ cls: "hm-k-notice-title", text: `${first.title} · ${first.boardName}` });
      if (first.reason) box.createDiv({ cls: "hm-muted", text: first.reason.slice(0, 160) });
    } else {
      const blocked = list.every(a => a.kind === "blocked");
      icon(head, blocked ? "ban" : "triangle-alert");
      head.createSpan({ text: blocked ? `${list.length} tasks blocked on ${first.boardName}` : `${list.length} tasks need attention · ${first.boardName}` });
      for (const a of list.slice(0, 3)) {
        const row = box.createDiv("hm-k-notice-row");
        icon(row, look(a).icon);
        row.createSpan({ text: a.title });
        addOpen(row, "Open task", a.task, `Open task: ${a.title}`);
      }
      if (list.length > 3) box.createDiv({ cls: "hm-muted", text: `+${list.length - 3} more` });
    }
    const actions = box.createDiv("hm-k-notice-actions");
    if (list.length === 1) addOpen(actions, "Open task", first.task);
    else addOpen(actions, "Open board");
    actions.createEl("button", { text: "Dismiss", attr: { type: "button" } }).addEventListener("click", event => {
      event.stopPropagation();
      notice.hide();
    });
    const notice = new Notice(fragment, list.some(a => look(a).sticky) ? 0 : 10_000);
  }
}

