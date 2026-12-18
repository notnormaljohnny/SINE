import { version } from '../../package.json';

const sections = [
  [
    'overview',
    'Přehled',
    'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  ],
  [
    'learning',
    'Výuka',
    'M12 5v15 M12 6C9 3 6 3 3 4v14c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 2z',
  ],
  ['lab', 'Laboratoř', 'M3 4v16h18 M5 13h3l3-6 4 9 2-3h4'],
  [
    'settings',
    'Nastavení',
    'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',
  ],
] as const;

export type Section = (typeof sections)[number][0];

export default function Navigation({
  selected,
  onSelect,
}: {
  selected: Section;
  onSelect: (section: Section) => void;
}) {
  return (
    <aside className="rail">
      <div className="brand">
        <svg viewBox="0 0 36 28" aria-hidden="true">
          <path d="M1 14h34" className="brand-axis" />
          <path d="M1 14C7 14 7 3 13 3s6 22 12 22 6-11 10-11" />
        </svg>
        <span>SINE</span>
      </div>
      <nav className="section-nav" aria-label="Hlavní navigace">
        {sections.map(([id, name, icon]) => (
          <button
            id={`nav-${id}`}
            key={id}
            type="button"
            aria-current={selected === id ? 'page' : undefined}
            onClick={() => onSelect(id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={icon} />
            </svg>
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <p className="version">Vývojová verze {version}</p>
    </aside>
  );
}
