const modules = [
  {
    title: 'Nahrávání mikrofonem',
    href: '#recorder',
    description: 'Záznam z mikrofonu a přehrávání zvuku. Import je plánován.',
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
        {modules.map(({ title, description, href }) => (
          <li className="module" key={title}>
            {!href && <p className="status">Plánováno</p>}
            <h3>{href ? <a href={href}>{title}</a> : title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
