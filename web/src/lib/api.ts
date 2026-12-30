import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type OwnVideo = components["schemas"]["OwnVideo"];
export type SharedVideo = components["schemas"]["SharedVideo"];
export type Bookmark = components["schemas"]["Bookmark"];
export type Notes = components["schemas"]["Notes"];
export type Line = components["schemas"]["Line"];
export type Comment = components["schemas"]["Comment"];
export type Comments = components["schemas"]["Comments"];
export type Plan = components["schemas"]["Plan"];
export type Visibility = components["schemas"]["Visibility"];
export type Status = components["schemas"]["Status"];

export const api = createClient<paths>({ baseUrl: "/api" });
