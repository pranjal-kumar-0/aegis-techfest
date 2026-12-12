/** Big slide card: the ui Card with a 32px radius and 40px padding. Takes the same props as Card. */
import { Card, type CardProps } from "@/components/ui";
import s from "./slides.module.css";

export function SlideCard({ pad = 40, className, ...rest }: CardProps) {
  return <Card {...rest} pad={pad} className={[s.card32, className ?? ""].filter(Boolean).join(" ")} />;
}
