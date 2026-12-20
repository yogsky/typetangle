// TanStack/query#12837: vue-query QueryClient not assignable to core QueryClient under exactOptionalPropertyTypes
import { QueryObserver, type QueryClient as CoreQueryClient } from "@tanstack/query-core";
import { QueryClient as VueQueryClient } from "@tanstack/vue-query";
const vueClient = new VueQueryClient();
export const core: CoreQueryClient = vueClient;
export const obs = new QueryObserver(vueClient, { queryKey: ["x"] });
