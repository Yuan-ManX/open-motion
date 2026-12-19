import { HttpError } from "../middleware/error.js";
import { Router } from "express";
import type { infer as Infer } from "zod";
import { ChatRequestSchema, type ChatEvent } from "@openmotion/shared";
import { validate, validated } from "../middleware/validate.js";
import { createRateLimiter } from "../middleware/rateLimit.js";
import { runAsync } from "../../utils/async.js";
import { config } from "../../config.js";
import { chat, chatStream, interruptChat, previewChatPlan, listProjectMessages, clearProjectMessages } from "../services/chatService.js";
import { initSse } from "../sse.js";

export const chatRouter = Router();

const chatRateLimit = createRateLimiter(config.CHAT_RATE_LIMIT_MAX, config.RATE_LIMIT_WINDOW_MS);

chatRouter.post("/projects/:id/chat/turns/:turnId/interrupt", (req, res) => {
  interruptChat(req.params.id, req.params.turnId);
  res.status(202).json({ accepted: true });
});

chatRouter.post(
  "/projects/:id/chat/preview",
  chatRateLimit,
  validate(ChatRequestSchema),
  runAsync(async (req, res) => {
    const { message, selectedComponentId } = validated<Infer<typeof ChatRequestSchema>>(req);
    res.json(previewChatPlan(req.params.id, message, selectedComponentId));
  }),
);

chatRouter.post(
  "/projects/:id/chat",
  chatRateLimit,
  validate(ChatRequestSchema),
  runAsync(async (req, res) => {
    const { message, model, selectedComponentId, reviewedPlan } = validated<Infer<typeof ChatRequestSchema>>(req);
    const projectId = req.params.id;
    const wantsStream = req.query.stream !== "false";

    const controller = new AbortController();
    const onClose = () => controller.abort();
    res.on("close", onClose);
    let sse: ReturnType<typeof initSse> | undefined;
    try {
      if (!wantsStream) {
        const result = await chat(projectId, message, undefined, model, controller.signal, selectedComponentId, reviewedPlan);
        if (!controller.signal.aborted) res.json(result);
        return;
      }
      const stream = initSse(res);
      sse = stream;
      await chatStream(
        projectId,
        message,
        (providerName, turnId) => stream.send({ type: "meta", provider: providerName, turnId }),
        (event: ChatEvent) => {
          stream.send(event);
          if (event.type === "done" || event.type === "error") stream.done();
        },
        model,
        controller.signal,
        selectedComponentId,
        reviewedPlan,
      );
    } catch (err) {
      if (controller.signal.aborted) return;
      if (!sse) throw err;
      const message = err instanceof HttpError && err.status < 500 ? err.message : "Agent request failed";
      sse.send({ type: "error", message, recoverable: true });
      sse.done();
    } finally {
      res.off("close", onClose);
    }
  }),
);

chatRouter.get(
  "/projects/:id/messages",
  runAsync(async (req, res) => {
    res.json(listProjectMessages(req.params.id));
  }),
);

chatRouter.delete(
  "/projects/:id/messages",
  runAsync(async (req, res) => {
    clearProjectMessages(req.params.id);
    res.status(204).end();
  }),
);
