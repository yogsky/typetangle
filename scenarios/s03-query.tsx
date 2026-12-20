import { useQuery, type UseQueryOptions } from "@tanstack/react-query";
interface Todo { id: number; title: string; done: boolean; assignee: { id: number; name: string } }
export const opts: UseQueryOptions<Todo[], Error> = {
  queryKey: ["todos"],
  queryFn: async () => [{ id: "1", title: "x", done: false }],
  staleTime: "5m",
};
export function Comp() {
  const { data } = useQuery<Todo[]>({ queryKey: ["t"], queryFn: async () => [{ id: 1, title: 2 }] });
  return null;
}
