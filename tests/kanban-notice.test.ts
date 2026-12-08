import { afterEach, beforeEach, expect, test } from "bun:test";
import { noticeStuck } from "../src/hermes/kanban-notice";
import { DEFAULT_SETTINGS } from "../src/types/snapshot";

// Minimal Obsidian DOM boundary: dispatch the real handlers, including bubbling to the notice body.
class Node extends EventTarget {
  readonly children: Node[] = [];
  constructor(readonly tag: string, readonly text = "", readonly parent?: Node, readonly label?: string) { super(); }
  createEl(tag: string, options?: { text?: string; attr?: Record<string, string> }): Node {
    const child = new Node(tag, options?.text, this, options?.attr?.["aria-label"]);
    this.children.push(child);
    return child;
  }
  createDiv(options?: string | { text?: string }): Node { return this.createEl("div", typeof options === "string" ? undefined : options); }
  createSpan(options?: { text?: string; cls?: string }): Node { return this.createEl("span", options); }
  find(tag: string, text: string): Node | undefined {
    return this.tag === tag && (tag === "button" ? this.label : this.text) === text ? this : this.children.map(child => child.find(tag, text)).find(Boolean);
  }
  click(): void {
    const event = new Event("click", { bubbles: true });
    for (let node: Node | undefined = this; node; node = node.parent) {
      node.dispatchEvent(event);
      if (event.cancelBubble) break;
    }
  }
}

const original = globalThis.createFragment;
let root: Node;
beforeEach(() => {
  root = new Node("fragment");
  globalThis.createFragment = (() => root) as unknown as typeof createFragment;
});
afterEach(() => { globalThis.createFragment = original; });

const first = { board: "work", boardName: "Work", task: "t_one", title: "Task one", kind: "blocked", reason: "", id: 1 };

test("showing a notice and clicking its text leave the active leaf unchanged", () => {
  let activeLeaf = "editor";
  noticeStuck([first], () => { activeLeaf = "kanban"; }, DEFAULT_SETTINGS);
  expect(activeLeaf).toBe("editor");
  root.find("div", "Task one · Work")!.click();
  expect(activeLeaf).toBe("editor");
});

test("only the explicit Open action activates the task leaf", () => {
  let activeLeaf = "editor";
  noticeStuck([first], (board, task) => { activeLeaf = `${board}/${task}`; }, DEFAULT_SETTINGS);
  expect(activeLeaf).toBe("editor");
  const open = root.find("button", "Open task");
  expect(open?.text).toBe("");
  open!.click();
  expect(activeLeaf).toBe("work/t_one");
});

test("a grouped notice offers task and board actions, while Dismiss does not navigate", () => {
  const second = { ...first, id: 2, task: "t_two", title: "Task two" };
  const opened: Array<[string, string | undefined]> = [];
  const show = () => noticeStuck([first, second], (board, task) => opened.push([board, task]), DEFAULT_SETTINGS);
  show();
  root.find("span", "Task two")!.click();
  expect(opened).toEqual([]);
  root.find("span", "Task two")!.parent!.find("button", "Open task: Task two")!.click();
  expect(opened).toEqual([["work", "t_two"]]);
  root = new Node("fragment");
  show();
  const dismiss = root.find("button", "Dismiss");
  expect(dismiss?.text).toBe("");
  dismiss!.click();
  expect(opened).toEqual([["work", "t_two"]]);
  root = new Node("fragment");
  show();
  root.find("button", "Open board")!.click();
  expect(opened).toEqual([["work", "t_two"], ["work", undefined]]);
});

test.each<{ notificationsEnabled: boolean; kanbanAttentionNotify: boolean; kanbanFailureNotify: boolean; shown: string[] }>([
  { notificationsEnabled: false, kanbanAttentionNotify: true, kanbanFailureNotify: true, shown: [] },
  { notificationsEnabled: true, kanbanAttentionNotify: false, kanbanFailureNotify: true, shown: ["gave_up", "crashed", "timed_out"] },
  { notificationsEnabled: true, kanbanAttentionNotify: true, kanbanFailureNotify: false, shown: ["blocked", "block_loop_detected"] },
])("only the enabled background categories show notices (%j)", ({ shown, ...settings }) => {
  const kinds = ["blocked", "block_loop_detected", "gave_up", "crashed", "timed_out"];
  for (const kind of kinds) {
    root = new Node("fragment");
    noticeStuck([{ ...first, kind }], () => { throw new Error("must not navigate"); }, settings);
    expect(root.children.length > 0).toBe(shown.includes(kind));
  }
});
