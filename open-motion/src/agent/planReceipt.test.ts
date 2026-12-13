import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ChatEvent } from "@openmotion/shared";

test("reviewed plan receipts survive history reload and record skipped actions", async () => {
  const directory = mkdtempSync(join(tmpdir(), "openmotion-plan-"));
  const previousDbPath = process.env.DB_PATH;
  process.env.DB_PATH = join(directory, "test.db");

  const { getDb } = await import("../db/index.js");
  try {
    const { migrate } = await import("../db/migrate.js");
    const { createProject, getProjectSpec } = await import("../db/repositories/projects.js");
    const { listMessages } = await import("../db/repositories/messages.js");
    const { previewChatPlan, chatStream } = await import("../server/services/chatService.js");
    migrate();
    const { id } = createProject({ name: "Plan test", templateId: "tpl-aurora-stroll" });
    const initial = getProjectSpec(id)!;
    const target = initial.components[1];

    async function execute(message: string) {
      const plan = previewChatPlan(id, message, target.id);
      const events: ChatEvent[] = [];
      await chatStream(id, message, () => {}, (event) => events.push(event), undefined, undefined, target.id, plan.revision);
      const terminal = events.at(-1);
      assert.equal(terminal?.type, "done");
      assert.ok(terminal.planReceipt);
      assert.deepEqual(listMessages(id).filter((message) => message.planReceipt).at(-1)?.planReceipt, terminal.planReceipt);
      return terminal.planReceipt;
    }

    const completed = await execute("Set the selected layer duration to 850ms and apply bounce easing");
    assert.equal(completed.reviewed, true);
    assert.equal(completed.status, "completed");
    assert.deepEqual(completed.steps.map((step) => step.status), ["completed", "completed"]);
    const updated = getProjectSpec(id)!;
    assert.equal(updated.components[1].durationMs, 850);
    assert.deepEqual(updated.components[0], initial.components[0]);

    const failed = await execute("Apply aurora to the selected layer and set the duration to 900ms");
    assert.equal(failed.status, "failed");
    assert.equal(failed.specChanged, false);
    assert.deepEqual(failed.steps.map((step) => step.status), ["failed", "skipped"]);
    assert.deepEqual(getProjectSpec(id), updated);

    const message = "Set the selected layer duration to 900ms and apply elastic easing";
    const preview = previewChatPlan(id, message, target.id);
    const controller = new AbortController();
    await chatStream(id, message, () => {}, (event) => {
      if (event.type === "plan_progress") controller.abort();
    }, undefined, controller.signal, target.id, preview.revision);
    const cancelled = listMessages(id).filter((message) => message.planReceipt).at(-1)?.planReceipt;
    assert.equal(cancelled?.status, "cancelled");
    assert.equal(cancelled.specChanged, true);
    assert.deepEqual(cancelled.steps.map((step) => step.status), ["completed", "skipped"]);
    assert.equal(getProjectSpec(id)?.components[1].durationMs, 900);

    const shader = await execute("Apply neon glow shader to the selected layer with intensity 2");
    assert.equal(shader.status, "completed");
    assert.equal(shader.steps.length, 1);
    const styled = getProjectSpec(id)!;
    assert.match(String(styled.components[1].style.boxShadow), /0 0 20px/);
    assert.deepEqual(styled.components[0], initial.components[0]);
    assert.deepEqual(styled.components[1].keyframes, updated.components[1].keyframes);
    assert.equal((await execute("调整当前着色器强度为 1.5")).status, "completed");
    assert.equal(getProjectSpec(id)!.components[1].style._shaderParam_intensity, 1.5);
    const rejected = await execute("Set shader intensity to 99");
    assert.equal(rejected.status, "failed");
    assert.equal(getProjectSpec(id)!.components[1].style._shaderParam_intensity, 1.5);
    await execute("Remove shader");
    assert.deepEqual(getProjectSpec(id)!.components[1].style, updated.components[1].style);

    assert.equal((await execute("把选中的图层移动到（120，64）")).status, "completed");
    assert.equal((await execute("Resize the selected layer to 320 × 180")).status, "completed");
    const layout = getProjectSpec(id)!;
    assert.deepEqual(layout.components[0], initial.components[0]);
    assert.deepEqual(layout.components[1].keyframes, updated.components[1].keyframes);
    const { left, top, width, height } = layout.components[1].style;
    assert.deepEqual([left, top, width, height], [120, 64, 320, 180]);

    const previewEvents: ChatEvent[] = [];
    const loopRequest = "循环播放 0.1 秒到 0.6 秒";
    const loopPlan = previewChatPlan(id, loopRequest, target.id);
    await chatStream(id, loopRequest, () => {}, event => previewEvents.push(event), undefined, undefined, target.id, loopPlan.revision);
    const commands = previewEvents.filter(event => event.type === "editor_command");
    assert.deepEqual(commands.map(event => event.command), ["setPlaybackRange", "setPlayheadMs", "setPlaying"]);
    assert.deepEqual(commands[0].args.range, { startMs: 100, endMs: 600 });
    assert.equal((await execute("Seek to 0.4s")).status, "completed");
    assert.equal((await execute("Loop 800ms to 200ms")).status, "failed");
    assert.deepEqual(getProjectSpec(id), layout);

    const { saveVersion, restoreVersion, deleteVersion, restoreSnapshot } = await import("../db/repositories/versions.js");
    const version = saveVersion(id, "Before edits")!;
    const other = createProject({ name: "Other", templateId: "tpl-aurora-stroll" });
    assert.equal(restoreVersion(version.id, other.id), null);
    assert.equal(deleteVersion(version.id, other.id), false);
    const before = getProjectSpec(id)!;
    const edited = structuredClone(before);
    edited.components[0].name = "Edited";
    assert.ok(restoreSnapshot(id, edited, before));
    assert.equal(restoreSnapshot(id, before, before), null);
    const current = getProjectSpec(id)!;
    assert.equal(current.components[0].name, "Edited");
    const invalid = structuredClone(before);
    invalid.components.push({ ...getProjectSpec(other.id)!.components[0], projectId: id });
    assert.throws(() => restoreSnapshot(id, invalid, current), /UNIQUE/);
    assert.deepEqual(getProjectSpec(id), current);
    assert.equal(restoreVersion(version.id, id)?.components[0].name, before.components[0].name);
  } finally {
    getDb().close();
    if (previousDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = previousDbPath;
    rmSync(directory, { recursive: true, force: true });
  }
});
