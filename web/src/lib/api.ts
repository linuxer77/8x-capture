import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type Status = components["schemas"]["Status"];

export const api = createClient<paths>({ baseUrl: "/api" });
