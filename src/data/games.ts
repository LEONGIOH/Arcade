import volleyballCover from '../assets/images/cover_volleyball_3d_1796902090396.jpg';
import hoopsCover from '../assets/images/cover_hoops_3d_1796902089163.jpg';
import racerCover from '../assets/images/cover_racer_3d_1796902089961.jpg';
import brickCover from '../assets/images/cover_brick_3d_1796902090160.jpg';

export type GameId =
  | 'volleyball-legends'
  | 'street-hoops'
  | 'apex-racer'
  | 'brick-blitz';

export type GameCategory = 'Sport' | 'Action' | 'Arcade';

export interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  category: GameCategory;
  players: string;
  duration: string;
  controlsSummary: string;
  description: string;
  coverImage: string;
  featured?: boolean;
  highlights: string[];
}

export const GAMES: GameMeta[] = [
  {
    id: 'volleyball-legends',
    title: 'Volleyball Legends 3D',
    subtitle: 'Echte 3D-Hallen-Arena mit freier Feld-Tiefe, Power-Spikes, Hechtsprung und Flow-Anzeige',
    category: 'Sport',
    players: '1–2 Spieler',
    duration: '3–5 Min.',
    controlsSummary: 'WASD 3D-Lauf · Leertaste Sprung/Spike · Q/E Zuspiel · Shift Hechtsprung',
    description:
      'Spiele in der interaktiven 3D-Arena mit wählbarer Kameraperspektive, drei Charakter-Klassen (Ace Spiker, Speed Libero, Sky Blocker), 3-Touch-Regel und aufladbaren Meteor-Spikes.',
    coverImage: volleyballCover,
    featured: true,
    highlights: [
      'Volles 3D-Spielfeld mit Echtzeit-Schatten und Kamera-Modi',
      'Drei Charakter-Klassen mit Sprung-Spikes, Blocks & Hechtsprüngen',
      '1v1 KI, 2v2 Team-Match und 2-Spieler-Lokal-Modus',
    ],
  },
  {
    id: 'street-hoops',
    title: 'Street Hoops 3D',
    subtitle: '60-Sekunden-3D-Korbjagd auf dem Dachcourt mit 3D-Flugkurve und Swish-Multiplikator',
    category: 'Sport',
    players: '1 Spieler',
    duration: '1–2 Min.',
    controlsSummary: 'Maus / Touch ziehen zum Zielen und Werfen in 3D',
    description:
      'Ziehe die 3D-Wurfparabel auf dem Rooftop-Court mit Skyline-Kulisse. Saubere Swishes durch den 3D-Ring geben Extra-Punkte und Combo-Multiplikatoren.',
    coverImage: hoopsCover,
    highlights: [
      '3D-Flugbahn-Vorschau und echte Torus-Ring-Physik',
      'Wechselnde Wurfpositionen und beweglicher Korb ab 16 Pkt',
      'Swish-Combos mit 2x Serien-Multiplikator',
    ],
  },
  {
    id: 'apex-racer',
    title: 'Apex Racer 3D',
    subtitle: '3D-Verfolgerkamera-Rennspiel mit GT-Boliden, Nitro-Boost und Überhol-Boni',
    category: 'Action',
    players: '1 Spieler',
    duration: '2–4 Min.',
    controlsSummary: 'A/D oder Pfeiltasten Lenken · W / Leertaste Nitro-Boost',
    description:
      'Steuere deinen 3D-GT-Sportwagen über die Nacht-Autobahn, weiche Rivalen aus, sammle Nitro-Kanister ein und spüre den dynamischen FOV-Geschwindigkeitsrausch.',
    coverImage: racerCover,
    highlights: [
      '3D-GT-Modelle mit Spoiler, Scheinwerfern & Nitro-Flamme',
      'Dynamische Verfolgerkamera mit FOV-Boost bei Nitro',
      'Extra-Punkte für knappe Überholmanöver',
    ],
  },
  {
    id: 'brick-blitz',
    title: 'Brick Blitz 3D',
    subtitle: '3D-Arcade-Brick-Breaker mit Raycast-Steuerung, Multiball und 5 Block-Arenen',
    category: 'Arcade',
    players: '1 Spieler',
    duration: '3–6 Min.',
    controlsSummary: 'Maus / Touch über 3D-Feld bewegen · Klick / Leertaste Start',
    description:
      'Zerstöre 5 dreidimensionale Block-Formationen, fange Energie-Kapseln für Multiball, breitere Schläger oder Feuerbälle und räume alle Level ab.',
    coverImage: brickCover,
    highlights: [
      '5 handgebaute 3D-Block-Formationen mit Panzerblöcken',
      'Power-Ups: Multiball, Breiter Schläger, Feuerball',
      'Direkte 1:1 Maus- und Touch-Steuerung im 3D-Raum',
    ],
  },
];
