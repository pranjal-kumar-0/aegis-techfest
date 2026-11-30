/**
 * White rounded card. Props: title?, eyebrow? (mono blue label above the title), actions?
 * (right side of the header), dashed? (empty/drop state), pad? (padding in px, default 24),
 * className?, children. Forwards other div attributes.
 */
import type { HTMLAttributes, ReactNode } from "react";
import { Eyebrow } from "./Eyebrow";
import s from "./ui.module.css";

export type CardProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  title?: ReactNode;
  eyebrow?: ReactNode;
  actions?: ReactNode;
  dashed?: boolean;
  pad?: number;
};

export function Card({ title, eyebrow, actions, dashed, pad, className, style, children, ...rest }: CardProps) {
  const cls = [s.card, dashed ? s.cardDashed : "", className ?? ""].filter(Boolean).join(" ");
  const hasHead = title || eyebrow || actions;
  return (
    <div {...rest} className={cls} style={pad === undefined ? style : { padding: pad, ...style }}>
      {hasHead ? (
        <div className={s.cardHead}>
          <div className={s.cardTitles}>
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            {title ? <h3 className={s.cardTitle}>{title}</h3> : null}
          </div>
          {actions ? <div className={s.cardActions}>{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}
