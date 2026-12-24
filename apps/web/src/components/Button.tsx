import type { ComponentProps } from "react";
import { Link } from "react-router";

const look =
  "inline-flex min-h-13 items-center justify-center rounded-pill bg-action px-6 font-semibold text-ink transition hover:bg-action-hover active:scale-97";

type ButtonProps = Omit<ComponentProps<"button">, "className">;
type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className">;

export function Button({ type = "button", ...props }: ButtonProps) {
  return <button type={type} className={look} {...props} />;
}

/** Looks like a button, but goes to another page. */
export function ButtonLink(props: ButtonLinkProps) {
  return <Link className={look} {...props} />;
}
