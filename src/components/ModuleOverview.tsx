const modules = [
  {
    title: 'Nahrávání a import',
    description: 'Záznam z mikrofonu a načtení zvukových souborů.',
  },
  {
    title: 'Analýza signálu',
    description: 'Časový průběh, spektrum, spektrogram a Fourierova analýza.',
  },
  {
    title: 'Syntéza zvuku',
    description: 'Skládání vlastních zvuků z jednotlivých sinusoid.',
  },
  {
    title: 'Výuka akustiky',
    description: 'Výklad vlnění, elektroakustiky a zpracování signálů.',
  },
  {
    title: 'Výukový pomocník',
    description: 'Průvodce experimenty a vysvětlení pozorovaných jevů.',
  },
];

export default function ModuleOverview() {
  return (
    <section className="overview" aria-labelledby="modules-title">
      <h2 id="modules-title">Výukové moduly</h2>
      <ul className="modules" role="list">
        {modules.map(({ title, description }) => (
          <li className="module" key={title}>
            <p className="status">Plánováno</p>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
