type EventName = "click" | "dblclick" | "hover" | "focus" | "blur" | "keydown" | "keyup" | "submit" | "reset" | "change" | "scroll" | "resize";
type Handler = (e: { target: string }) => void;
export const handlers: Record<EventName, Handler> = {
  click: () => {}, dblclick: () => {}, hover: () => {}, focus: () => {}, blur: () => {},
  keydown: (e: { target: number }) => {}, keyup: () => {}, submit: () => {},
};
