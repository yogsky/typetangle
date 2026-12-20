// vercel/satori#765: plain object tree passed where ReactNode is expected
import satori from "satori";
export const svg = satori(
  {
    type: "div",
    props: {
      style: { background: "white", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "Inter" },
      children: [{ type: "div", props: { style: { fontSize: 48 }, children: "Hello" } }, { type: "span", props: { children: "world" } }],
    },
  },
  { width: 1200, height: 630, fonts: [] },
);
