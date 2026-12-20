// together-typescript#264: documented streaming delta rejected
import type { ChatCompletionChunk } from "together-ai/resources/chat/completions";
type ToolCallDelta = NonNullable<ChatCompletionChunk.Choice.Delta["tool_calls"]>[number];
export const delta2: ToolCallDelta = {
  index: 0,
  function: { arguments: '{"location":"New York City, USA"}' },
};
export const delta2WithName: ToolCallDelta = {
  index: 0,
  function: { name: "get_weather", arguments: '{"location":"New York City, USA"}' },
};
