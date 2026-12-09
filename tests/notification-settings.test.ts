import { expect, test } from "bun:test";
import { resolveViewerSettings as load } from "../src/types/snapshot";

test.each([true, false])("legacy kanbanNotify=%s becomes the default for both Kanban categories", value => {
  const settings = load({ kanbanNotify: value, historyLimit: 100 });
  expect(settings.notificationsEnabled).toBe(true);
  expect(settings.kanbanAttentionNotify).toBe(value);
  expect(settings.kanbanFailureNotify).toBe(value);
  expect(settings.historyLimit).toBe(100);
  expect(settings).not.toHaveProperty("kanbanNotify");
});

test("saved switches override legacy settings and survive a JSON round trip", () => {
  const settings = load({ kanbanNotify: false, notificationsEnabled: false, kanbanAttentionNotify: true });
  expect(settings.notificationsEnabled).toBe(false);
  expect(settings.kanbanAttentionNotify).toBe(true);
  expect(settings.kanbanFailureNotify).toBe(false);
  expect(load(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
});
