import { useEffect, useMemo, useState } from 'react';
import { Check, Globe2, Languages, Sparkles } from './Icons';
import { useApp } from '../state/AppState';
import { GENRES, REGIONS, TASTE_LANGUAGES } from '../lib/tmdb';

const REGION_CHOICES = ['IN', 'BD', 'PK', 'US', 'GB', 'AE', 'SA', 'CA'];

const GENRE_CHOICES = GENRES.movie.filter(
  (genre) => ![99, 10752, 37].includes(genre.id),
);

function guessRegion(): string {
  try {
    const country = (navigator.language || 'en-US').split('-')[1]?.toUpperCase();
    if (country && REGION_CHOICES.includes(country)) return country;
  } catch {
    // Ignore: fall back to a sensible default.
  }
  return 'IN';
}

function guessLanguages(): string[] {
  try {
    const base = (navigator.language || 'en').split('-')[0].toLowerCase();
    const known = TASTE_LANGUAGES.some((language) => language.code === base);
    return known && base !== 'en' ? [base, 'en'] : ['en'];
  } catch {
    return ['en'];
  }
}

/**
 * First-run taste sheet: ask for a region, the languages the viewer actually
 * watches, and a couple of genres. The answers drive the spotlight, the
 * "Picked for you" shelf, and the popularity cut-off for other languages.
 * The same panel is reused from Settings to edit the choices later.
 */
export function Onboarding({
  open,
  editing = false,
  onClose,
}: {
  open: boolean;
  editing?: boolean;
  onClose: () => void;
}) {
  const { settings, updateSettings } = useApp();
  const [region, setRegion] = useState(() =>
    editing ? settings.region || guessRegion() : guessRegion(),
  );
  const [languages, setLanguages] = useState<string[]>(
    settings.preferredLanguages.length ? settings.preferredLanguages : guessLanguages(),
  );
  const [genres, setGenres] = useState<number[]>(settings.preferredGenres);
  const [saving, setSaving] = useState(false);

  // Re-seed the form whenever the sheet is reopened (settings may have changed).
  useEffect(() => {
    if (!open) return;
    setRegion(editing ? settings.region || guessRegion() : guessRegion());
    setLanguages(
      settings.preferredLanguages.length ? settings.preferredLanguages : guessLanguages(),
    );
    setGenres(settings.preferredGenres);
    setSaving(false);
  }, [open, editing, settings.region, settings.preferredLanguages, settings.preferredGenres]);

  const canContinue = languages.length > 0 && !saving;
  const languageSummary = useMemo(
    () =>
      languages
        .map((code) => TASTE_LANGUAGES.find((language) => language.code === code)?.label || code)
        .join(' · '),
    [languages],
  );

  if (!open) return null;

  const toggleLanguage = (code: string) => {
    setLanguages((current) =>
      current.includes(code) ? current.filter((entry) => entry !== code) : [...current, code],
    );
  };

  const toggleGenre = (id: number) => {
    setGenres((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  };

  const save = async (options: { skip?: boolean } = {}) => {
    if (saving) return;
    setSaving(true);
    await updateSettings({
      onboarded: true,
      region,
      preferredLanguages: options.skip ? [] : languages,
      preferredGenres: options.skip ? [] : genres,
    });
    setSaving(false);
    onClose();
  };

  return (
    <div className={`onboarding${editing ? ' editing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="onboarding-panel">
        <div className="onboarding-scroll">
          <header className="onboarding-head">
            <span className="onboarding-mark" aria-hidden="true">
              <Sparkles size={20} />
            </span>
            <h1 id="onboarding-title">{editing ? 'Your taste' : 'Welcome to Flickora'}</h1>
            <p>
              {editing
                ? 'Update the languages and genres behind your picks. Everything refreshes on the home screen.'
                : 'Pick your region and the languages you actually watch. The spotlight and your suggestions follow this from day one.'}
            </p>
          </header>

          <section className="onboarding-section" aria-labelledby="onboarding-region">
            <h2 id="onboarding-region">
              <Globe2 size={15} /> Where are you watching from?
            </h2>
            <p className="onboarding-hint">Used for release dates and regional popularity.</p>
            <div className="onboarding-chips">
              {REGIONS.filter((entry) => REGION_CHOICES.includes(entry.value)).map((entry) => (
                <button
                  key={entry.value}
                  type="button"
                  className={`taste-chip${region === entry.value ? ' selected' : ''}`}
                  aria-pressed={region === entry.value}
                  onClick={() => setRegion(entry.value)}
                >
                  {region === entry.value && <Check size={13} />}
                  {entry.label}
                </button>
              ))}
            </div>
          </section>

          <section className="onboarding-section" aria-labelledby="onboarding-languages">
            <h2 id="onboarding-languages">
              <Languages size={15} /> Which languages do you watch?
            </h2>
            <p className="onboarding-hint">
              Pick one or more. Titles in other languages only appear when they are hugely popular.
            </p>
            <div className="onboarding-chips">
              {TASTE_LANGUAGES.map((entry) => (
                <button
                  key={entry.code}
                  type="button"
                  className={`taste-chip${languages.includes(entry.code) ? ' selected' : ''}`}
                  aria-pressed={languages.includes(entry.code)}
                  onClick={() => toggleLanguage(entry.code)}
                >
                  {languages.includes(entry.code) && <Check size={13} />}
                  {entry.native}
                  {entry.native !== entry.label && <span>{entry.label}</span>}
                </button>
              ))}
            </div>
            {languageSummary && <p className="onboarding-selected">{languageSummary}</p>}
          </section>

          <section className="onboarding-section" aria-labelledby="onboarding-genres">
            <h2 id="onboarding-genres">
              <Sparkles size={15} /> What do you enjoy?
            </h2>
            <p className="onboarding-hint">Optional — helps the first "Picked for you" shelf.</p>
            <div className="onboarding-chips">
              {GENRE_CHOICES.map((genre) => (
                <button
                  key={genre.id}
                  type="button"
                  className={`taste-chip${genres.includes(genre.id) ? ' selected' : ''}`}
                  aria-pressed={genres.includes(genre.id)}
                  onClick={() => toggleGenre(genre.id)}
                >
                  {genres.includes(genre.id) && <Check size={13} />}
                  {genre.name}
                </button>
              ))}
            </div>
          </section>
        </div>

        <footer className="onboarding-actions">
          <button
            type="button"
            className="button primary"
            disabled={!canContinue}
            onClick={() => void save()}
          >
            {editing ? 'Save taste' : "Start watching"}
          </button>
          {!editing && (
            <button type="button" className="button glass" onClick={() => void save({ skip: true })}>
              Skip for now
            </button>
          )}
          {editing && (
            <button type="button" className="button glass" onClick={onClose}>
              Cancel
            </button>
          )}
          <p className="onboarding-footnote">
            You can change this any time in Settings → Your taste.
          </p>
        </footer>
      </div>
    </div>
  );
}
