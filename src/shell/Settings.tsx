import type { Theme } from './theme';

export default function Settings({
  theme,
  saved,
  chooseTheme,
}: {
  theme: Theme;
  saved: boolean;
  chooseTheme: (theme: Theme) => void;
}) {
  return (
    <section className="settings" aria-labelledby="settings-title">
      <h1 id="settings-title" tabIndex={-1}>
        Nastavení
      </h1>
      <fieldset className="appearance">
        <legend>Vzhled aplikace</legend>
        {(
          [
            ['dark', 'Tmavý režim'],
            ['light', 'Světlý režim'],
          ] as const
        ).map(([id, label]) => (
          <label key={id}>
            <input
              type="radio"
              name="appearance"
              value={id}
              checked={id === theme}
              onChange={() => chooseTheme(id)}
            />
            <span
              className={`theme-swatch theme-swatch--${id}`}
              aria-hidden="true"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {!saved && (
        <p role="status">
          Vzhled se nepodařilo uložit. Volba platí pro tuto relaci.
        </p>
      )}
    </section>
  );
}
