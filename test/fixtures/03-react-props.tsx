// A component call with several wrong props at once.
import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & { variant: "primary" | "ghost"; size?: "sm" | "md" };
declare function Button(props: ButtonProps): null;

export const view = (
  <Button variant="danger" size="xl" onClick={(e: string) => {}} style={{ colour: "red" }} disabled="yes">
    Save
  </Button>
);
