// react-bootstrap#6941: <Button as="a"> types onClick for a button
import React from "react";
import Button from "react-bootstrap/Button";

export function MyButton(): React.JSX.Element {
  function handleClick(event: React.MouseEvent<HTMLAnchorElement>): void {
    console.log(event);
  }
  return <Button as="a" href="/about" onClick={handleClick}>Button</Button>;
}
