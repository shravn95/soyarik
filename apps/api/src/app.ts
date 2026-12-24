import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { dbPlugin } from "./plugins/db";
import { authPlugin } from "./plugins/auth";
import { storagePlugin } from "./plugins/storage";
import type { AppEnv } from "./plugins/env";
import { healthRoutes } from "./modules/health/routes";
import { authRoutes } from "./modules/auth/routes";
import { meRoutes } from "./modules/me/routes";
import { claimRoutes } from "./modules/claims/routes";
import { profileRoutes } from "./modules/profiles/routes";
import { chatRoutes } from "./modules/chat/routes";
import { candidateRoutes } from "./modules/candidates/routes";

export async function buildApp(env: AppEnv) {
  const fastify = Fastify({
    logger: env.NODE_ENV !== "test",
    bodyLimit: 8 * 1024 * 1024, // Allows up to 5MB base64 photo uploads
  });

  await fastify.register(cors, {
    origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  });

  await fastify.register(websocket);
  await fastify.register(dbPlugin, { connectionString: env.DATABASE_URL });
  await fastify.register(authPlugin, { clerkSecretKey: env.CLERK_SECRET_KEY });
  await fastify.register(storagePlugin);
  await fastify.register(healthRoutes);
  await fastify.register(authRoutes);
  await fastify.register(meRoutes);
  await fastify.register(claimRoutes);
  await fastify.register(profileRoutes);
  await fastify.register(chatRoutes);
  await fastify.register(candidateRoutes);

  return fastify;
}
