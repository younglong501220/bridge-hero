export type GameState =
  | 'START'
  | 'WAITING'
  | 'GROWING'
  | 'ROTATING'
  | 'WALKING'
  | 'FALLING'
  | 'SCROLLING'
  | 'GAMEOVER';

export interface Platform {
  x: number;
  w: number;
}

export interface Stick {
  x: number;
  y: number;
  length: number;
  rotation: number; // 0 is vertical, Math.PI / 2 is horizontal
}

export interface Hero {
  x: number;
  y: number;
  walkTarget: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
  scale: number;
}
