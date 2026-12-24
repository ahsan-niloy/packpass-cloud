import type { ReactNode } from "react";

type Props = {
  title: string;
  text: string;
  action: ReactNode;
  /** Use h1 when the message is the whole page. */
  as?: "h1" | "h2";
  /** Read out at once by screen readers. */
  alert?: boolean;
};

/** Says what happened and what to do next, for example after an error. */
export function Message({ title, text, action, as: Heading = "h2", alert = false }: Props) {
  return (
    <div className="grid justify-items-start gap-3" role={alert ? "alert" : undefined}>
      <Heading className={`font-bold ${Heading === "h1" ? "text-h1" : "text-h2"}`}>{title}</Heading>
      <p className="text-muted">{text}</p>
      <div className="mt-3">{action}</div>
    </div>
  );
}
