import { THEATRES, ALL_VIEW, isTheatreChoice, type TheatreChoice } from '../theatres';

interface Props { theatre: TheatreChoice; onChange: (t: TheatreChoice) => void }

export default function TheatrePicker({ theatre, onChange }: Props) {
  return (
    <label className="theatre-picker">
      <span className="theatre-label">Theatre</span>
      <select value={theatre} onChange={(e) => isTheatreChoice(e.target.value) && onChange(e.target.value)}>
        {THEATRES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        <option value="all">{ALL_VIEW.label}</option>
      </select>
    </label>
  );
}
