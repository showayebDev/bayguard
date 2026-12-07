import openapi from "@elysia/openapi";
import { cors } from '@elysia/cors'

import {
  Elysia,
  NotFound,
  ParseError,
  ValidationError,
} from "elysia";
import { api } from "./api";
import { ensureDefaultJunctionSeeded } from "./db/seed";
import { junctionRunner } from "./engine/runner";

// Ensure default Junction A exists before accepting traffic
ensureDefaultJunctionSeeded();
junctionRunner.start();

const app = new Elysia()
  .use(cors())
  .use(
    openapi({
      enabled: process.env.NODE_ENV === "development",
      scalar: {
        url: "/openapi/json",
      },
      documentation: {
        info: {
          title: "BayInterlock — Factory Traffic & Bay Interlock API",
          version: "1.0.0",
        },
      },
    })
  )
  .onError(({ error, status }) => {
    if (error instanceof ValidationError) {
      return status(422, {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        issues: error.all.map((issue) => ({
          path: issue.path,
          message: issue.message,
        })),
      });
    }

    if (error instanceof ParseError) {
      return status(400, {
        ok: false,
        code: "PARSE_ERROR",
        message: "Malformed JSON or unparseable request body",
      });
    }

    if (error instanceof NotFound) {
      return status(404, {
        ok: false,
        code: "NOT_FOUND",
        message: "Requested endpoint does not exist",
      });
    }

    console.error("Unhandled server error:", error);
    return status(500, {
      ok: false,
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred",
    });
  })
  .get("/health", () => ({
    status: "ok",
    timestamp: new Date().toISOString(),
  }))
  .get("/", () => Bun.file("public/index.html"))
  .use(api)
  .listen(Number(process.env.PORT ?? 3000));

console.log(
  `🦊 Elysia is running at http://${app.server?.hostname}:${app.server?.port}`
);
