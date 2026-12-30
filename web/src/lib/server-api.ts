import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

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
