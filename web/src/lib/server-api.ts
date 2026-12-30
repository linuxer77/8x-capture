import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { connection } from "next/server";
import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type SharedVideo = components["schemas"]["SharedVideo"];
export type VideoPage = components["schemas"]["VideoPage"];
export type User = components["schemas"]["User"];

const api = createClient<paths>({ baseUrl: process.env.API_URL });

/** The signed-in person, or null. Throws when the API can't be reached. */
export async function getUser(): Promise<User | null> {
  await connection();
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const { data, response } = await api.GET("/v1/auth/me", {
    headers: { cookie },
    cache: "no-store",
  });
  if (data) return data;
  if (response.status === 401) return null;
  throw new Error(`The API answered ${response.status}`);
}

/** GitHub sign-in is offered only when the server has it set up. */
export async function hasGithub(): Promise<boolean> {
  await connection();
  const { data } = await api.GET("/v1/auth/options", { cache: "no-store" });
  return data?.github ?? false;
}

/** A shared video, "locked" when it needs a password, or null when this visitor can't watch it. */
export const getShared = cache(async (shareId: string): Promise<SharedVideo | "locked" | null> => {
  await connection();
  const { data, error, response } = await api.GET("/v1/share/{share_id}", {
    params: { path: { share_id: shareId } },
    headers: { cookie: (await cookies()).toString() },
    cache: "no-store",
  });
  if (data) return data;
  if (response.status === 404) return null;
  if (error?.code === "password_needed") return "locked";
  throw new Error(`The API answered ${response.status}`);
});

/** One page of the signed-in person's videos, or null when signed out. */
export async function getVideos(cursor?: string): Promise<VideoPage | null> {
  await connection();
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const { data, response } = await api.GET("/v1/videos", {
    params: { query: { cursor } },
    headers: { cookie },
    cache: "no-store",
  });
  if (data) return data;
  if (response.status === 401) return null;
  throw new Error(`The API answered ${response.status}`);
}
