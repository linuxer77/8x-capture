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
export const getUser = cache(async (): Promise<User | null> => {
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
});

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

/** Null when signed out. */
export async function getWorkspaces() {
  await connection();
  const headers = { cookie: (await cookies()).toString() };
  const { data, response } = await api.GET("/v1/workspaces", { headers, cache: "no-store" });
  if (data) return data;
  if (response.status === 401) return null;
  throw new Error(`The API answered ${response.status}`);
}

/** "signed-out", or null for someone who isn't in it. */
export async function getWorkspace(id: string) {
  await connection();
  const headers = { cookie: (await cookies()).toString() };
  const { data, response } = await api.GET("/v1/workspaces/{id}", { params: { path: { id } }, headers, cache: "no-store" });
  if (data) return data;
  if (response.status === 401) return "signed-out";
  // An address that was cut off isn't a valid id.
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`The API answered ${response.status}`);
}

/** What an invite link is for. "signed-out", or null when it doesn't work any more. */
export async function getInvitation(token: string) {
  await connection();
  const headers = { cookie: (await cookies()).toString() };
  const { data, response } = await api.GET("/v1/invites/{token}", { params: { path: { token } }, headers, cache: "no-store" });
  if (data) return data;
  if (response.status === 401) return "signed-out";
  if (response.status === 404) return null;
  throw new Error(`The API answered ${response.status}`);
}

/** The signed-in person's keys for coding agents. */
export async function getAgentKeys() {
  await connection();
  const headers = { cookie: (await cookies()).toString() };
  const { data } = await api.GET("/v1/agent-keys", { headers, cache: "no-store" });
  return data ?? [];
}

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

type Answer<T> = { data?: T; response: Response };

/** What the API says to the signed-in person. "signed-out", or null when it doesn't exist for them. */
async function asked<T>(ask: (options: { headers: { cookie: string }; cache: "no-store" }) => Promise<Answer<T>>) {
  await connection();
  const { data, response } = await ask({ headers: { cookie: (await cookies()).toString() }, cache: "no-store" });
  if (data) return data;
  if (response.status === 401) return "signed-out";
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`The API answered ${response.status}`);
}

export const getProjects = cache(() => asked((options) => api.GET("/v1/projects", options)));

/** Open issues assigned to them, in every project. */
export const getMyIssues = () => asked((options) => api.GET("/v1/issues", options));

export const getProject = cache((slug: string) =>
  asked((options) => api.GET("/v1/projects/{slug}", { params: { path: { slug } }, ...options })),
);

export const getIssues = cache((slug: string) =>
  asked((options) => api.GET("/v1/projects/{slug}/issues", { params: { path: { slug } }, ...options })),
);

export const getIssue = cache((slug: string, number: number) =>
  asked((options) => api.GET("/v1/projects/{slug}/issues/{number}", { params: { path: { slug, number } }, ...options })),
);
