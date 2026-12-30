import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type OwnVideo = components["schemas"]["OwnVideo"];
export type SharedVideo = components["schemas"]["SharedVideo"];
export type Bookmark = components["schemas"]["Bookmark"];
export type Visibility = components["schemas"]["Visibility"];
export type Status = components["schemas"]["Status"];

export const api = createClient<paths>({ baseUrl: "/api" });
