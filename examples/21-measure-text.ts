// `measureText` used to return `{ width, height }`. It now returns `{ size: { width, height }, lines }`, so that callers can wrap text.
// Nothing names that type, so every caller breaks in its own way.

export const measureText = (text: string, lineHeight: number) => {
  const lines = text.split("\n");
  const width = Math.max(...lines.map((line) => line.length)) * 8;
  return { size: { width, height: lines.length * lineHeight }, lines };
};

export function centerLabel(text: string, canvas: { width: number; height: number }) {
  const metrics = measureText(text, 20);
  return { x: (canvas.width - metrics.width) / 2, y: (canvas.height - metrics.height) / 2 };
}

export const tooltipWidth = (text: string) => measureText(text, 20).width + 16;

export function labelArea(text: string) {
  const { width, height } = measureText(text, 20);
  return width * height;
}

function badgeOffset(align: "left" | "right", label: { width: number; height: number }) {
  return { x: align === "right" ? label.width : 0, y: label.height / 2 };
}
export const unreadBadge = (title: string) => badgeOffset("right", measureText(title, 20));

interface TextBox {
  text: string;
  fontSize: number;
  width: number;
  height: number;
}
export function createTextBox(text: string, fontSize: number): TextBox {
  return { text, fontSize, ...measureText(text, fontSize * 1.2) };
}
