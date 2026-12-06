import Phaser from 'phaser';
import { GAME_W, GAME_H } from './config.js';
import { BootScene } from './scenes/BootScene.js';
import { GameScene } from './scenes/GameScene.js';

const config = {
  type: Phaser.CANVAS,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#0b0d1a',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, GameScene],
};

const game = new Phaser.Game(config);

// Development handle for inspecting the running kingdom in the console.
if (import.meta.env.DEV) window.__kingdom = game;
