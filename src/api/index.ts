import Elysia from "elysia";
import { telemetry } from "./telemetry.routes";
import { junctionRoutes } from "./junction.routes";
import { controllerRoutes } from "./controller.routes";
import { streamRoutes } from "./stream.routes";

export const api = new Elysia({ prefix: '/api' })
  .use(telemetry)
  .use(junctionRoutes)
  .use(controllerRoutes)
  .use(streamRoutes)
