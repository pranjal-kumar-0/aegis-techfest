import type { AuditLabel, AuditListItem } from "@/lib/api";
import s from "./audit.module.css";

type Props = {
  units: AuditListItem[];
  mine: Map<string, AuditLabel>;
  selected: string | null;
  onSelect: (id: string) => void;
  onlyOpen: boolean;
  onToggleOpen: (v: boolean) => void;
  loading: boolean;
};

export function UnitList({ units, mine, selected, onSelect, onlyOpen, onToggleOpen, loading }: Props) {
  return (
    <aside className={s.list} aria-label="Audit units">
      <label className={s.toggle}>
        <input type="checkbox" checked={onlyOpen} onChange={(e) => onToggleOpen(e.target.checked)} />
        Only units I have not labelled
      </label>
      <p className={s.listCount}>{loading ? "Loading" : `${units.length} units`}</p>
      <ul className={s.units}>
        {units.map((u) => {
          const l = mine.get(u.id);
          return (
            <li key={u.id}>
              <button type="button" className={s.unit} aria-current={u.id === selected ? "true" : undefined} onClick={() => onSelect(u.id)}>
                <span className={s.unitTool}>{u.tool}</span>
                <span className={s.unitMeta}>
                  task {u.taskId} · {u.split} · {u.sims.length} sim{u.sims.length === 1 ? "" : "s"} · {u.labelCount} label{u.labelCount === 1 ? "" : "s"}
                </span>
                {l ? <span className={s.mine}>{l.label.toLowerCase()}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
