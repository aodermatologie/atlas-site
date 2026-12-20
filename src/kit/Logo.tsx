/* Logo d'Atlas : le livre ouvert en coloration HES (cornée, épiderme, derme, hypoderme).
   Les couleurs passent par les variables CSS : la version sombre est automatique. */
import * as React from 'react';

const C = {
  cornee: 'var(--aod-logo-cornee)',
  epiderme: 'var(--aod-logo-epiderme)',
  derme: 'var(--aod-logo-derme)',
  hypoderme: 'var(--aod-logo-hypoderme)',
};

/** Version compacte (en-tête, favicon) : quatre couches simples. */
export function LivreCompact({ largeur = 42, ...props }: React.SVGProps<SVGSVGElement> & { largeur?: number }) {
  return (
    <svg width={largeur} height={(largeur * 64) / 96} viewBox="2 24 96 64" aria-hidden="true" focusable="false" {...props}>
      <path d="M6 28 Q32 27 49 36 L49 82 Q32 73 6 74 Z" fill={C.hypoderme} />
      <path d="M6 28 Q32 27 49 36 L49 62 Q32 53 6 54 Z" fill={C.derme} />
      <path d="M6 28 Q32 27 49 36 L49 46 Q32 37 6 38 Z" fill={C.epiderme} />
      <path d="M6 28 Q32 27 49 36 L49 39.5 Q32 30.5 6 31.5 Z" fill={C.cornee} />
      <path d="M94 28 Q68 27 51 36 L51 82 Q68 73 94 74 Z" fill={C.hypoderme} />
      <path d="M94 28 Q68 27 51 36 L51 62 Q68 53 94 54 Z" fill={C.derme} />
      <path d="M94 28 Q68 27 51 36 L51 46 Q68 37 94 38 Z" fill={C.epiderme} />
      <path d="M94 28 Q68 27 51 36 L51 39.5 Q68 30.5 94 31.5 Z" fill={C.cornee} />
    </svg>
  );
}

/** Version détaillée (accueil) : jonction dermo-épidermique en vagues (4 par page), animable. */
export function LivreDetaille({ largeur = 200, anime = false }: { largeur?: number; anime?: boolean }) {
  const g = anime ? 'aod-livre-g' : undefined;
  const d = anime ? 'aod-livre-d' : undefined;
  const k = (couche: string) => (anime ? `aod-couche aod-couche--${couche}` : undefined);
  return (
    <svg width={largeur} height={(largeur * 60) / 100} viewBox="0 24 100 60" aria-hidden="true" focusable="false">
      <g className={g}>
        <path className={k('hypoderme')} d="M6 28 Q32 27 49 36 L49 80 Q32 71 6 72 Z" fill={C.hypoderme} />
        <path className={k('derme')} d="M6 28 Q32 27 49 36 L49 62 Q32 53 6 54 Z" fill={C.derme} />
        <path className={k('epiderme')} d="M 6 28 Q 32 27 49 36 L 49 43 C 48.85 42.96 48.43 42.79 48.1 42.76 C 47.78 42.74 47.4 42.78 47.04 42.84 C 46.67 42.9 46.28 43.03 45.9 43.13 C 45.52 43.23 45.12 43.36 44.76 43.43 C 44.41 43.51 44.07 43.59 43.75 43.58 C 43.43 43.58 43.13 43.54 42.86 43.42 C 42.59 43.31 42.34 43.13 42.11 42.9 C 41.88 42.68 41.69 42.38 41.49 42.07 C 41.29 41.76 41.11 41.39 40.91 41.06 C 40.72 40.72 40.54 40.35 40.32 40.05 C 40.11 39.75 39.87 39.45 39.62 39.23 C 39.37 39.02 39.11 38.85 38.81 38.76 C 38.52 38.66 38.2 38.64 37.87 38.67 C 37.55 38.71 37.2 38.82 36.85 38.94 C 36.5 39.07 36.12 39.25 35.76 39.42 C 35.4 39.58 35.04 39.77 34.7 39.91 C 34.36 40.04 34.01 40.17 33.7 40.22 C 33.38 40.27 33.08 40.27 32.8 40.21 C 32.51 40.14 32.24 40 31.98 39.81 C 31.72 39.63 31.47 39.36 31.22 39.09 C 30.97 38.81 30.73 38.47 30.48 38.17 C 30.24 37.86 30 37.53 29.74 37.26 C 29.48 36.99 29.22 36.73 28.94 36.56 C 28.66 36.38 28.36 36.25 28.06 36.2 C 27.76 36.15 27.45 36.18 27.13 36.26 C 26.81 36.33 26.46 36.49 26.12 36.66 C 25.79 36.83 25.47 37.08 25.14 37.28 C 24.81 37.49 24.46 37.73 24.14 37.91 C 23.81 38.09 23.5 38.26 23.19 38.35 C 22.88 38.44 22.56 38.48 22.26 38.45 C 21.96 38.42 21.69 38.32 21.41 38.17 C 21.12 38.01 20.83 37.78 20.55 37.54 C 20.27 37.3 20 36.99 19.72 36.72 C 19.43 36.45 19.15 36.14 18.86 35.9 C 18.57 35.67 18.27 35.44 17.97 35.3 C 17.68 35.16 17.38 35.06 17.08 35.05 C 16.77 35.03 16.44 35.09 16.13 35.2 C 15.82 35.32 15.52 35.51 15.21 35.72 C 14.9 35.93 14.58 36.2 14.27 36.44 C 13.96 36.68 13.64 36.96 13.33 37.17 C 13.03 37.38 12.73 37.58 12.43 37.71 C 12.13 37.83 11.82 37.9 11.53 37.9 C 11.23 37.9 10.94 37.82 10.64 37.7 C 10.34 37.58 10.03 37.37 9.72 37.16 C 9.42 36.94 9.12 36.67 8.81 36.42 C 8.5 36.18 8.19 35.9 7.88 35.69 C 7.57 35.48 7.25 35.28 6.94 35.17 C 6.63 35.05 6.16 35.03 6 35 Z" fill={C.epiderme} />
        <path className={k('cornee')} d="M6 28 Q32 27 49 36 L49 38.4 Q32 29.4 6 30.4 Z" fill={C.cornee} />
      </g>
      <g className={d}>
        <path className={k('hypoderme')} d="M94 28 Q68 27 51 36 L51 80 Q68 71 94 72 Z" fill={C.hypoderme} />
        <path className={k('derme')} d="M94 28 Q68 27 51 36 L51 62 Q68 53 94 54 Z" fill={C.derme} />
        <path className={k('epiderme')} d="M 94 28 Q 68 27 51 36 L 51 43 C 51.15 42.96 51.57 42.79 51.9 42.76 C 52.22 42.74 52.6 42.78 52.96 42.84 C 53.33 42.9 53.72 43.03 54.1 43.13 C 54.48 43.23 54.88 43.36 55.24 43.43 C 55.59 43.51 55.93 43.59 56.25 43.58 C 56.57 43.58 56.87 43.54 57.14 43.42 C 57.41 43.31 57.66 43.13 57.89 42.9 C 58.12 42.68 58.31 42.38 58.51 42.07 C 58.71 41.76 58.89 41.39 59.09 41.06 C 59.28 40.72 59.46 40.35 59.68 40.05 C 59.89 39.75 60.13 39.45 60.38 39.23 C 60.63 39.02 60.89 38.85 61.19 38.76 C 61.48 38.66 61.8 38.64 62.13 38.67 C 62.45 38.71 62.8 38.82 63.15 38.94 C 63.5 39.07 63.88 39.25 64.24 39.42 C 64.6 39.58 64.96 39.77 65.3 39.91 C 65.64 40.04 65.99 40.17 66.3 40.22 C 66.62 40.27 66.92 40.27 67.2 40.21 C 67.49 40.14 67.76 40 68.02 39.81 C 68.28 39.63 68.53 39.36 68.78 39.09 C 69.03 38.81 69.27 38.47 69.52 38.17 C 69.76 37.86 70 37.53 70.26 37.26 C 70.52 36.99 70.78 36.73 71.06 36.56 C 71.34 36.38 71.64 36.25 71.94 36.2 C 72.24 36.15 72.55 36.18 72.87 36.26 C 73.19 36.33 73.54 36.49 73.88 36.66 C 74.21 36.83 74.53 37.08 74.86 37.28 C 75.19 37.49 75.54 37.73 75.86 37.91 C 76.19 38.09 76.5 38.26 76.81 38.35 C 77.12 38.44 77.44 38.48 77.74 38.45 C 78.04 38.42 78.31 38.32 78.59 38.17 C 78.88 38.01 79.17 37.78 79.45 37.54 C 79.73 37.3 80 36.99 80.28 36.72 C 80.57 36.45 80.85 36.14 81.14 35.9 C 81.43 35.67 81.73 35.44 82.03 35.3 C 82.32 35.16 82.62 35.06 82.92 35.05 C 83.23 35.03 83.56 35.09 83.87 35.2 C 84.18 35.32 84.48 35.51 84.79 35.72 C 85.1 35.93 85.42 36.2 85.73 36.44 C 86.04 36.68 86.36 36.96 86.67 37.17 C 86.97 37.38 87.27 37.58 87.57 37.71 C 87.87 37.83 88.18 37.9 88.47 37.9 C 88.77 37.9 89.06 37.82 89.36 37.7 C 89.66 37.58 89.97 37.37 90.28 37.16 C 90.58 36.94 90.88 36.67 91.19 36.42 C 91.5 36.18 91.81 35.9 92.12 35.69 C 92.43 35.48 92.75 35.28 93.06 35.17 C 93.37 35.05 93.84 35.03 94 35 Z" fill={C.epiderme} />
        <path className={k('cornee')} d="M94 28 Q68 27 51 36 L51 38.4 Q68 29.4 94 30.4 Z" fill={C.cornee} />
      </g>
    </svg>
  );
}

const CLE_SESSION = 'aod-arrivee-jouee';

/** L'animation d'arrivée ne se joue qu'une fois par visite (session du navigateur). */
export function useArriveeUneFois(mode: 'session' | 'toujours' | 'jamais' = 'session'): boolean {
  const [jouer] = React.useState(() => {
    if (mode !== 'session') return mode === 'toujours';
    try {
      if (window.sessionStorage.getItem(CLE_SESSION)) return false;
      window.sessionStorage.setItem(CLE_SESSION, '1');
      return true;
    } catch {
      return true;
    }
  });
  return jouer;
}

/** Bloc d'accueil : livre, « Atlas ouvert », « de dermatologie ». Les éléments suivants peuvent prendre
    la classe aod-apres-logo avec un animation-delay (2,0 s ; 2,1 s ; 2,25 s…) pour apparaître ensuite. */
export function HeroAtlas({ animation = 'session', largeurLivre = 200 }: { animation?: 'session' | 'toujours' | 'jamais'; largeurLivre?: number }) {
  const jouer = useArriveeUneFois(animation);
  return (
    <h1 className={`aod-hero${jouer ? '' : ' aod-sans-animation'}`} style={{ margin: 0, fontWeight: 400 }}>
      <LivreDetaille largeur={largeurLivre} anime />
      <span className="aod-hero__nom aod-nom-anime">Atlas <em>ouvert</em></span>
      <span className="aod-hero__sous-titre aod-sous-titre-anime">de dermatologie</span>
    </h1>
  );
}
