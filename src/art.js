// Procedural pixel art. Every sprite in the game is drawn once at boot
// with Phaser Graphics and baked into a texture, so there are no image files.

const P = {
  ink: 0x14121f,
  deep: 0x1d2340,
  skin: 0xe3b58a,
  skinDark: 0xc79a72,
  hair: 0x3a2b1f,
  gold: 0xf4c542,
  goldDark: 0xc99a25,
  cloak: 0x2f6f8f,
  cloakDark: 0x24566f,
  red: 0xa8443f,
  wood: 0x8a5b32,
  woodDark: 0x5f3d21,
  stone: 0x8f96a8,
  stoneLight: 0xc2c8d6,
  stoneDark: 0x5f6577,
  grass: 0x5a8f4e,
  grassDark: 0x436e3c,
  grassLight: 0x74a95f,
  dirt: 0x6b5334,
  purple: 0x4b2f63,
  purpleDark: 0x2c1b3d,
  evil: 0xd94f4f,
};

function make(scene, key, w, h, draw) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function groundTile(g) {
  g.fillStyle(P.dirt, 1);
  g.fillRect(0, 0, 32, 32);
  g.fillStyle(0x5d482c, 1);
  g.fillRect(0, 6, 32, 2);
  g.fillRect(0, 20, 32, 2);
  g.fillStyle(0x7a5f3d, 1);
  g.fillRect(6, 12, 5, 2);
  g.fillRect(20, 25, 6, 2);
  g.fillRect(24, 4, 4, 2);
}

function grassTile(g) {
  g.fillStyle(P.grassDark, 1);
  g.fillRect(0, 0, 32, 32);
  g.fillStyle(P.grass, 1);
  g.fillRect(0, 0, 32, 24);
  g.fillRect(4, 24, 12, 8);
  g.fillRect(22, 26, 10, 6);
  g.fillStyle(P.grassLight, 1);
  g.fillRect(3, 6, 3, 2);
  g.fillRect(14, 13, 3, 2);
  g.fillRect(25, 4, 2, 2);
  g.fillRect(9, 19, 2, 2);
}

function hillsTile(g) {
  g.fillStyle(0x1b2b3f, 1);
  g.fillRect(0, 60, 160, 60);
  g.fillStyle(0x223a52, 1);
  g.fillTriangle(0, 120, 0, 70, 46, 30);
  g.fillTriangle(0, 120, 46, 30, 96, 120);
  g.fillStyle(0x1e3349, 1);
  g.fillTriangle(64, 120, 116, 40, 160, 120);
  g.fillStyle(0x2a4763, 1);
  g.fillTriangle(46, 30, 58, 48, 34, 48);
}

function forestTile(g) {
  g.fillStyle(0x14202a, 1);
  for (let i = 0; i < 5; i += 1) {
    const x = 8 + i * 32;
    const h = 46 + ((i * 13) % 26);
    g.fillTriangle(x, 100, x + 15, 100 - h, x + 30, 100);
    g.fillRect(x + 13, 100 - h * 0.2, 4, h * 0.2);
  }
}

function monarch(g) {
  g.fillStyle(P.cloakDark, 1);
  g.fillRect(4, 26, 4, 5);
  g.fillRect(9, 26, 4, 5);
  g.fillStyle(0x3a2b1f, 1);
  g.fillRect(3, 30, 5, 2);
  g.fillRect(9, 30, 5, 2);
  g.fillStyle(P.cloak, 1);
  g.fillTriangle(8, 9, 1, 28, 15, 28);
  g.fillStyle(0xd9b25b, 1);
  g.fillRect(7, 12, 2, 15);
  g.fillStyle(0x2b4a60, 1);
  g.fillRect(2, 19, 3, 7);
  g.fillStyle(P.skin, 1);
  g.fillRect(5, 4, 7, 7);
  g.fillStyle(P.hair, 1);
  g.fillRect(4, 3, 9, 2);
  g.fillRect(4, 3, 2, 5);
  g.fillStyle(P.gold, 1);
  g.fillRect(4, 0, 9, 2);
  g.fillRect(4, 0, 2, 2);
  g.fillRect(8, 0, 1, 2);
  g.fillRect(11, 0, 2, 2);
  g.fillStyle(P.red, 1);
  g.fillRect(11, 2, 1, 1);
}

function peasant(g, tunic, extra) {
  g.fillStyle(0x3a2b1f, 1);
  g.fillRect(4, 21, 3, 3);
  g.fillRect(8, 21, 3, 3);
  g.fillStyle(tunic, 1);
  g.fillRect(3, 11, 9, 11);
  g.fillStyle(0x00000f, 0.18);
  g.fillRect(3, 18, 9, 1);
  g.fillStyle(P.skin, 1);
  g.fillRect(4, 4, 7, 7);
  g.fillStyle(P.hair, 1);
  g.fillRect(3, 3, 9, 2);
  g.fillStyle(tunic, 1);
  g.fillRect(2, 12, 2, 6);
  g.fillRect(11, 12, 2, 6);
  if (extra) extra(g);
}

function builderExtra(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(11, 14, 2, 7);
  g.fillStyle(P.stoneLight, 1);
  g.fillRect(10, 13, 4, 2);
}

function archerExtra(g) {
  g.lineStyle(1, P.woodDark, 1);
  g.beginPath();
  g.arc(11, 15, 5, -1.1, 1.1, false);
  g.strokePath();
  g.fillStyle(0x9fd3ff, 1);
  g.fillRect(5, 7, 2, 2);
}

function farmerExtra(g) {
  g.fillStyle(0xe0c56a, 1);
  g.fillRect(2, 3, 11, 2);
  g.fillRect(4, 1, 7, 2);
}

function vagrant(g) {
  g.fillStyle(0x3a2b1f, 1);
  g.fillRect(4, 20, 3, 3);
  g.fillRect(8, 20, 3, 3);
  g.fillStyle(0x6f6a5c, 1);
  g.fillRect(3, 11, 9, 10);
  g.fillStyle(0x5c5749, 1);
  g.fillRect(3, 16, 9, 2);
  g.fillStyle(P.skinDark, 1);
  g.fillRect(4, 4, 7, 7);
  g.fillStyle(0x2e2419, 1);
  g.fillRect(3, 3, 9, 2);
  g.fillRect(10, 5, 2, 4);
}

function shade(g) {
  g.fillStyle(0x241436, 1);
  g.fillRect(4, 21, 3, 4);
  g.fillRect(9, 21, 3, 4);
  g.fillStyle(P.purple, 1);
  g.fillTriangle(8, 8, 1, 24, 15, 24);
  g.fillRect(4, 9, 8, 12);
  g.fillStyle(P.purpleDark, 1);
  g.fillTriangle(2, 24, 8, 12, 6, 24);
  g.fillStyle(0x1a1024, 1);
  g.fillRect(4, 3, 8, 8);
  g.fillStyle(P.evil, 1);
  g.fillRect(5, 5, 2, 2);
  g.fillRect(9, 5, 2, 2);
}

function brute(g) {
  g.fillStyle(0x241436, 1);
  g.fillRect(6, 28, 5, 6);
  g.fillRect(17, 28, 5, 6);
  g.fillStyle(0x5a3672, 1);
  g.fillRect(4, 10, 20, 19);
  g.fillRect(1, 13, 4, 12);
  g.fillRect(23, 13, 4, 12);
  g.fillStyle(P.purple, 1);
  g.fillRect(6, 14, 16, 8);
  g.fillStyle(0x1a1024, 1);
  g.fillRect(7, 3, 14, 9);
  g.fillStyle(0xd9c6a0, 1);
  g.fillTriangle(7, 3, 4, -2, 10, 1);
  g.fillTriangle(21, 3, 24, -2, 18, 1);
  g.fillStyle(P.evil, 1);
  g.fillRect(9, 6, 3, 2);
  g.fillRect(16, 6, 3, 2);
  g.fillStyle(0x2a1836, 1);
  g.fillRect(8, 11, 12, 2);
}

function stalker(g) {
  g.fillStyle(0x1a1024, 1);
  g.fillRect(4, 26, 2, 5);
  g.fillRect(9, 26, 2, 5);
  g.fillStyle(0x3a2352, 1);
  g.fillTriangle(7, 6, 2, 28, 13, 28);
  g.fillStyle(P.purpleDark, 1);
  g.fillRect(5, 8, 5, 16);
  g.fillStyle(0x140c1c, 1);
  g.fillRect(4, 2, 7, 7);
  g.fillStyle(0xff7a6b, 1);
  g.fillRect(5, 4, 2, 2);
  g.fillRect(9, 4, 2, 2);
  g.fillStyle(0x3a2352, 1);
  g.fillTriangle(5, 2, 2, -3, 7, 1);
  g.fillTriangle(10, 2, 13, -3, 8, 1);
}

function wallWood(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(0, 18, 38, 28);
  for (let i = 0; i < 5; i += 1) {
    g.fillStyle(i % 2 === 0 ? P.wood : 0x7a4f2a, 1);
    g.fillRect(i * 8, 10 - (i % 2) * 4, 7, 36);
    g.fillStyle(0xa87a45, 1);
    g.fillRect(i * 8 + 1, 12 - (i % 2) * 4, 2, 30);
  }
  g.fillStyle(0x4a2f19, 1);
  g.fillRect(0, 30, 38, 3);
}

function wallStone(g) {
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(0, 14, 40, 32);
  g.fillStyle(P.stone, 1);
  g.fillRect(1, 15, 38, 30);
  g.fillStyle(P.stoneLight, 1);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      g.fillRect(2 + c * 8 + (r % 2) * 3, 18 + r * 10, 6, 6);
    }
  }
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(0, 12, 6, 6);
  g.fillRect(14, 12, 6, 6);
  g.fillRect(28, 12, 6, 6);
  g.fillStyle(0x3f4453, 1);
  g.fillRect(0, 42, 40, 4);
}

function wallFort(g) {
  g.fillStyle(0x4a5060, 1);
  g.fillRect(0, 6, 42, 40);
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(0, 8, 42, 38);
  g.fillStyle(0x7d8496, 1);
  g.fillRect(1, 9, 40, 36);
  g.fillStyle(0x9aa2b5, 1);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      g.fillRect(3 + c * 10 + (r % 2) * 4, 12 + r * 11, 8, 8);
    }
  }
  g.fillStyle(0x3a3f4c, 1);
  g.fillRect(2, 4, 8, 6);
  g.fillRect(17, 4, 8, 6);
  g.fillRect(32, 4, 8, 6);
  g.fillStyle(P.red, 1);
  g.fillRect(30, 12, 8, 3);
  g.fillRect(36, 15, 2, 12);
}

function tower(g) {
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(4, 20, 34, 62);
  g.fillStyle(P.stone, 1);
  g.fillRect(5, 21, 32, 60);
  g.fillStyle(P.stoneLight, 1);
  g.fillRect(8, 24, 4, 54);
  g.fillRect(16, 24, 4, 54);
  g.fillRect(24, 24, 4, 54);
  g.fillStyle(0x3f4453, 1);
  g.fillRect(2, 16, 38, 6);
  g.fillStyle(0x6a7183, 1);
  g.fillRect(3, 10, 36, 7);
  g.fillStyle(P.stoneLight, 1);
  g.fillRect(3, 8, 5, 4);
  g.fillRect(16, 8, 6, 4);
  g.fillRect(31, 8, 5, 4);
  g.fillStyle(0x252a36, 1);
  g.fillRect(16, 36, 9, 12);
  g.fillStyle(0xffd98a, 0.8);
  g.fillRect(18, 39, 5, 6);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(30, 0, 2, 14);
  g.fillStyle(P.gold, 1);
  g.fillTriangle(32, 0, 42, 4, 32, 8);
}

function farm(g) {
  g.fillStyle(0x593f26, 1);
  g.fillRect(0, 20, 52, 24);
  g.fillStyle(0x7b5a34, 1);
  for (let i = 0; i < 5; i += 1) g.fillRect(2 + i * 10, 22, 6, 20);
  g.fillStyle(P.grassLight, 1);
  for (let i = 0; i < 5; i += 1) {
    g.fillRect(4 + i * 10, 18, 2, 6);
    g.fillRect(8 + i * 10, 20, 2, 4);
  }
  g.fillStyle(0xd9b25b, 1);
  for (let i = 0; i < 5; i += 1) g.fillRect(4 + i * 10, 16, 3, 3);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(0, 14, 2, 30);
  g.fillRect(50, 14, 2, 30);
  g.fillRect(0, 16, 52, 2);
}

function keep(g) {
  // 150 x 132
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(20, 40, 110, 92);
  g.fillStyle(P.stone, 1);
  g.fillRect(22, 42, 106, 88);
  g.fillStyle(P.stoneLight, 1);
  for (let r = 0; r < 6; r += 1) {
    g.fillRect(28 + ((r % 2) * 10), 50 + r * 13, 22, 4);
    g.fillRect(60 + ((r % 2) * 14), 58 + r * 13, 16, 4);
  }
  // side towers
  g.fillStyle(P.stoneDark, 1);
  g.fillRect(4, 26, 34, 106);
  g.fillRect(112, 26, 34, 106);
  g.fillStyle(0x6a7183, 1);
  g.fillRect(6, 28, 30, 102);
  g.fillRect(114, 28, 30, 102);
  g.fillStyle(P.stoneLight, 1);
  for (let i = 0; i < 3; i += 1) {
    g.fillRect(8 + i * 9, 30, 6, 4);
    g.fillRect(116 + i * 9, 30, 6, 4);
  }
  // crenellations on main keep
  g.fillStyle(P.stoneDark, 1);
  for (let i = 0; i < 6; i += 1) g.fillRect(24 + i * 18, 34, 10, 8);
  // roofs
  g.fillStyle(P.red, 1);
  g.fillTriangle(2, 28, 21, 2, 40, 28);
  g.fillTriangle(110, 28, 129, 2, 148, 28);
  g.fillStyle(0x8a3530, 1);
  g.fillRect(9, 24, 24, 4);
  g.fillRect(117, 24, 24, 4);
  // keep roof
  g.fillStyle(0x2f6f8f, 1);
  g.fillTriangle(34, 40, 75, 6, 116, 40);
  g.fillStyle(0x24566f, 1);
  g.fillTriangle(34, 40, 75, 6, 75, 40);
  // banners
  g.fillStyle(P.gold, 1);
  g.fillRect(73, 0, 2, 16);
  g.fillTriangle(75, 0, 88, 5, 75, 10);
  // gate
  g.fillStyle(0x2a2418, 1);
  g.fillRect(58, 78, 34, 54);
  g.fillStyle(0x4a2f19, 1);
  g.fillRect(60, 82, 30, 50);
  g.fillStyle(0x6b4526, 1);
  for (let i = 0; i < 4; i += 1) g.fillRect(62 + i * 7, 84, 3, 48);
  g.fillStyle(P.gold, 1);
  g.fillRect(72, 100, 4, 4);
  // windows
  g.fillStyle(0xffd98a, 0.85);
  g.fillRect(30, 60, 6, 8);
  g.fillRect(114, 60, 6, 8);
  g.fillRect(40, 52, 5, 7);
  g.fillRect(105, 52, 5, 7);
}

function camp(g) {
  g.fillStyle(0x2c3b2a, 1);
  g.fillEllipse(30, 26, 54, 12);
  g.fillStyle(0x8a6a3f, 1);
  g.fillTriangle(8, 24, 22, 4, 34, 24);
  g.fillStyle(0xa07c4b, 1);
  g.fillTriangle(14, 24, 22, 8, 26, 24);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(35, 10, 2, 15);
  g.fillRect(43, 14, 2, 11);
  g.fillStyle(P.red, 1);
  g.fillTriangle(38, 8, 48, 12, 38, 16);
  g.fillStyle(0xff9a4a, 1);
  g.fillRect(38, 22, 4, 3);
  g.fillStyle(P.gold, 1);
  g.fillRect(38, 21, 3, 2);
}

function portal(g) {
  g.fillStyle(0x1a1024, 1);
  g.fillRect(0, 8, 48, 60);
  g.fillStyle(0x3a2352, 1);
  g.fillRect(2, 10, 44, 56);
  g.fillStyle(0x0d0714, 1);
  g.fillEllipse(24, 34, 36, 54);
  g.fillStyle(0x7a2f5a, 0.9);
  g.fillEllipse(24, 36, 26, 44);
  g.fillStyle(0xd94f4f, 0.85);
  g.fillEllipse(24, 38, 14, 26);
  g.fillStyle(0xffb3a0, 0.9);
  g.fillEllipse(24, 40, 5, 12);
  g.fillStyle(0x2c1b3d, 1);
  g.fillRect(0, 64, 48, 4);
}

function coin(g) {
  g.fillStyle(P.goldDark, 1);
  g.fillCircle(5, 5, 5);
  g.fillStyle(P.gold, 1);
  g.fillCircle(5, 5, 4);
  g.fillStyle(0xffe9a3, 1);
  g.fillRect(3, 2, 2, 2);
}

function gem(g) {
  g.fillStyle(0x3f8ab8, 1);
  g.fillTriangle(6, 0, 0, 5, 12, 5);
  g.fillTriangle(0, 5, 12, 5, 6, 12);
  g.fillStyle(0x9fd3ff, 1);
  g.fillTriangle(6, 2, 3, 5, 7, 5);
}

function arrow(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(1, 1, 10, 1);
  g.fillStyle(P.stoneLight, 1);
  g.fillTriangle(10, 0, 14, 1.5, 10, 3);
  g.fillStyle(0xe8e0c8, 1);
  g.fillRect(0, 0, 3, 1);
  g.fillRect(0, 2, 3, 1);
}

function cloud(g) {
  g.fillStyle(0xffffff, 0.22);
  g.fillEllipse(24, 16, 46, 18);
  g.fillEllipse(40, 13, 32, 14);
  g.fillStyle(0xffffff, 0.16);
  g.fillEllipse(12, 19, 22, 10);
}

function pine(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(11, 42, 4, 12);
  g.fillStyle(0x24463a, 1);
  g.fillTriangle(13, 4, 0, 30, 26, 30);
  g.fillTriangle(13, 18, 2, 44, 24, 44);
  g.fillStyle(0x2f5b4a, 1);
  g.fillTriangle(13, 8, 4, 26, 22, 26);
  g.fillTriangle(13, 22, 5, 40, 21, 40);
}

function roundTree(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(15, 30, 4, 16);
  g.fillStyle(0x2b5b3f, 1);
  g.fillCircle(17, 20, 15);
  g.fillCircle(8, 24, 10);
  g.fillCircle(26, 24, 10);
  g.fillStyle(0x3c7a52, 1);
  g.fillCircle(14, 16, 9);
  g.fillCircle(23, 19, 6);
}

function bush(g) {
  g.fillStyle(0x2b5b3f, 1);
  g.fillEllipse(11, 9, 22, 14);
  g.fillStyle(0x3c7a52, 1);
  g.fillEllipse(8, 7, 10, 6);
  g.fillEllipse(15, 9, 8, 5);
}

function rock(g) {
  g.fillStyle(P.stoneDark, 1);
  g.fillEllipse(12, 9, 24, 14);
  g.fillStyle(P.stone, 1);
  g.fillTriangle(5, 12, 12, 1, 20, 12);
  g.fillStyle(P.stoneLight, 1);
  g.fillTriangle(9, 8, 12, 3, 14, 8);
}

function tuft(g) {
  g.fillStyle(P.grassLight, 1);
  g.fillRect(1, 3, 1, 4);
  g.fillRect(4, 1, 1, 6);
  g.fillRect(7, 2, 1, 5);
}

function torch(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(3, 10, 3, 14);
  g.fillStyle(0xffb347, 0.95);
  g.fillCircle(4, 8, 4);
  g.fillStyle(0xffe08a, 1);
  g.fillCircle(4, 7, 2);
}

function thief(g) {
  // Small, hunched, and carrying something that is not his.
  g.fillStyle(0x201a24, 1);
  g.fillRect(4, 21, 3, 3);
  g.fillRect(8, 21, 3, 3);
  g.fillStyle(0x2f3a2c, 1);
  g.fillRect(3, 11, 9, 11);
  g.fillStyle(0x242c22, 1);
  g.fillTriangle(2, 13, 13, 13, 12, 7);
  g.fillStyle(0x141a14, 1);
  g.fillRect(4, 3, 7, 8);
  g.fillTriangle(3, 4, 12, 4, 12, 1);
  g.fillStyle(0x8fd3a1, 1);
  g.fillRect(5, 6, 2, 2);
  g.fillRect(9, 6, 2, 2);
  g.fillStyle(P.gold, 1);
  g.fillRect(11, 14, 5, 6);
  g.fillStyle(P.goldDark, 1);
  g.fillRect(11, 18, 5, 2);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(12, 13, 3, 2);
}

function climber(g) {
  // Thin, with the long arms that make the wall a staircase.
  g.fillStyle(0x1a1024, 1);
  g.fillRect(5, 27, 2, 5);
  g.fillRect(9, 27, 2, 5);
  g.fillStyle(0x3a2352, 1);
  g.fillRect(4, 9, 8, 19);
  g.fillStyle(0x4b2f63, 1);
  g.fillTriangle(8, 4, 3, 12, 13, 12);
  g.fillStyle(0x140c1c, 1);
  g.fillRect(5, 1, 6, 6);
  g.fillStyle(0xff7a6b, 1);
  g.fillRect(6, 3, 2, 1);
  g.fillRect(9, 3, 2, 1);
  // clawed hands
  g.fillStyle(0xb9a7cf, 1);
  g.fillRect(1, 13, 3, 2);
  g.fillRect(12, 13, 3, 2);
  g.fillRect(0, 15, 2, 1);
  g.fillRect(14, 15, 2, 1);
  g.fillStyle(0x2c1b3d, 1);
  g.fillRect(4, 20, 8, 1);
}

function sapper(g) {
  // Wide silhouette, bomb pack, burning fuse.
  g.fillStyle(0x241436, 1);
  g.fillRect(5, 28, 5, 6);
  g.fillRect(17, 28, 5, 6);
  g.fillStyle(0x4b2f63, 1);
  g.fillRect(4, 11, 20, 18);
  g.fillStyle(0x5f3d7d, 1);
  g.fillRect(6, 14, 16, 7);
  g.fillStyle(0x1a1024, 1);
  g.fillRect(8, 3, 12, 9);
  g.fillStyle(0xffb347, 1);
  g.fillRect(10, 6, 2, 2);
  g.fillRect(16, 6, 2, 2);
  // pack
  g.fillStyle(0x2a2a2a, 1);
  g.fillRect(20, 12, 8, 10);
  g.fillStyle(0x111111, 1);
  g.fillCircle(24, 17, 4);
  g.fillStyle(0xff8a4a, 1);
  g.fillRect(23, 10, 2, 3);
  g.fillStyle(0xffe08a, 1);
  g.fillRect(24, 9, 1, 2);
}

function bomb(g) {
  g.fillStyle(0x0f0f14, 1);
  g.fillCircle(9, 11, 7);
  g.fillStyle(0x2a2a34, 1);
  g.fillCircle(7, 9, 4);
  g.fillStyle(0x6b6f7d, 1);
  g.fillRect(8, 2, 2, 4);
  g.fillStyle(0xffb347, 1);
  g.fillRect(9, 0, 2, 2);
  g.fillStyle(0xffe08a, 1);
  g.fillRect(10, 0, 1, 1);
}

function cage(g) {
  g.fillStyle(P.woodDark, 1);
  g.fillRect(0, 4, 26, 4);
  g.fillRect(0, 26, 26, 4);
  g.fillRect(0, 4, 3, 26);
  g.fillRect(23, 4, 3, 26);
  g.fillStyle(P.wood, 1);
  g.fillRect(5, 6, 2, 22);
  g.fillRect(10, 6, 2, 22);
  g.fillRect(14, 6, 2, 22);
  g.fillRect(19, 6, 2, 22);
  g.fillStyle(0x3d2a16, 1);
  g.fillRect(0, 0, 26, 3);
  g.fillStyle(0x8f96a8, 1);
  g.fillRect(11, 1, 4, 2);
}

function prisoner(g) {
  g.fillStyle(0x2f2c26, 1);
  g.fillRect(4, 17, 3, 3);
  g.fillRect(8, 17, 3, 3);
  g.fillStyle(0x6f6a5c, 1);
  g.fillRect(3, 9, 9, 9);
  g.fillStyle(0x554f45, 1);
  g.fillRect(3, 13, 9, 2);
  g.fillStyle(P.skinDark, 1);
  g.fillRect(4, 3, 7, 6);
  g.fillStyle(0x2e2419, 1);
  g.fillRect(3, 2, 9, 2);
  g.fillStyle(0xb9a06b, 1);
  g.fillRect(5, 10, 6, 1);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(11, 4, 4, 2);
}

function ruin(g) {
  g.fillStyle(0x3f4453, 1);
  g.fillRect(2, 12, 40, 8);
  g.fillStyle(0x5f6577, 1);
  g.fillTriangle(4, 14, 12, 4, 20, 14);
  g.fillTriangle(24, 15, 33, 7, 40, 15);
  g.fillStyle(0x8f96a8, 1);
  g.fillRect(8, 9, 4, 4);
  g.fillRect(29, 10, 3, 3);
  g.fillStyle(P.woodDark, 1);
  g.fillRect(14, 6, 10, 2);
  g.fillStyle(0x242a36, 1);
  g.fillRect(18, 12, 5, 3);
  g.fillStyle(0xd9b25b, 0.6);
  g.fillRect(22, 15, 3, 2);
}

export function createTextures(scene) {
  make(scene, 'ground', 32, 32, groundTile);
  make(scene, 'grass', 32, 32, grassTile);
  make(scene, 'hills', 160, 120, hillsTile);
  make(scene, 'forest', 160, 100, forestTile);
  make(scene, 'monarch', 16, 32, monarch);
  make(scene, 'builder', 14, 24, (g) => peasant(g, 0xa2632f, builderExtra));
  make(scene, 'archer', 14, 24, (g) => peasant(g, 0x3f7a4a, archerExtra));
  make(scene, 'farmer', 14, 24, (g) => peasant(g, 0x3a6fa0, farmerExtra));
  make(scene, 'vagrant', 14, 24, vagrant);
  make(scene, 'shade', 16, 26, shade);
  make(scene, 'brute', 28, 34, brute);
  make(scene, 'stalker', 16, 32, stalker);
  make(scene, 'thief', 16, 26, thief);
  make(scene, 'climber', 16, 32, climber);
  make(scene, 'sapper', 28, 34, sapper);
  make(scene, 'bomb', 18, 18, bomb);
  make(scene, 'cage', 26, 30, cage);
  make(scene, 'prisoner', 14, 20, prisoner);
  make(scene, 'ruin', 44, 20, ruin);
  make(scene, 'wall1', 38, 46, wallWood);
  make(scene, 'wall2', 40, 46, wallStone);
  make(scene, 'wall3', 42, 46, wallFort);
  make(scene, 'tower', 44, 84, tower);
  make(scene, 'farm', 52, 46, farm);
  make(scene, 'keep', 150, 132, keep);
  make(scene, 'camp', 50, 28, camp);
  make(scene, 'portal', 48, 68, portal);
  make(scene, 'coin', 10, 10, coin);
  make(scene, 'gem', 12, 13, gem);
  make(scene, 'arrow', 14, 3, arrow);
  make(scene, 'cloud', 56, 26, cloud);
  make(scene, 'pine', 26, 54, pine);
  make(scene, 'tree', 34, 46, roundTree);
  make(scene, 'bush', 22, 16, bush);
  make(scene, 'rock', 24, 16, rock);
  make(scene, 'tuft', 9, 7, tuft);
  make(scene, 'torch', 8, 24, torch);
}
