// goober#472: styled(Component) with a required prop
import React from "react";
import { styled } from "goober";
interface IProps { myProp: string }
const Component: React.FC<IProps> = (props) => <div>{props.myProp}</div>;
export const StyledComponent = styled(Component)``;
