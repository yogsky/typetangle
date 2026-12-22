declare module "virtual:types" {
  const files: Record<string, string>;
  export default files;
}
declare module "*.txt" {
  const text: string;
  export default text;
}
