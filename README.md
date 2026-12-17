# Glimmerdeep

An original ring shooter that runs in the browser.

Glim, a little lantern fish, guards the rim of the Rift, a pit at the bottom of the sea. Creatures spiral up out of the dark in schools, settle into slowly turning rings, then break off to dive at you. Swim round the rim and fire pulses of light inward to clear each stage.

Everything here is made for this game: the name, the creatures, the drawings (all painted with canvas code, no image files), the sound effects and the music loop (made live with the Web Audio API).

## Play

Open `index.html` in a browser. There is no build step and nothing to install.

To serve it locally instead (handy on a phone on the same network):

```
npx http-server .
```

## Controls

| Action | Keyboard | Mouse | Touch |
| --- | --- | --- | --- |
| Swim round the rim | Arrow keys or WASD: Glim swims to the side you point at | Move the pointer: Glim follows it | Drag a finger |
| Fire | Space, Z or X (hold to keep firing) | Hold the left button | Fires while your finger is down |
| Pause | P or Esc | Pause button | Pause button |
| Mute | M | Sound button | Sound button |
| Start | Enter or Space | Dive in button | Dive in button |

The game pauses itself when you switch tabs.

## How it plays

- **Creatures**
  - Jelly: one hit. 50 in the ring, 100 on the move.
  - Angler: one hit, fires more ink. 80 or 160.
  - Shellback: two hits. 150 or 300.
  - Puffer: one hit, then splits into two pufflings that dive straight at you. 100 or 200, pufflings 60.
- **Ink**: creatures spit ink that drifts out to the rim. One touch, or a ram from a diving creature, costs a ship.
- **Pearl**: once a stage a glowing clam drifts near the centre for nine seconds. Hit it twice for twin beams (and 500 points) until you lose a ship.
- **Glow Tide**: every fourth stage is a bonus round. 32 glowing shrimp sweep past; they can't hurt you. 120 each, and 6,000 more if you catch every one.
- **Ships**: you start with 3. Extra ships at 20,000, 60,000, then every 60,000 (up to 6).
- **Stages** go deeper: Sunlit Shelf, Kelp Hollow, Twilight Drop, Lantern Reef, Midnight Trench, Brine Falls, Abyssal Gate, Pressure Deep and Hadal Throne, then round again, faster each time.
- **Top five** scores are saved in your browser.

## Code

| File | What it does |
| --- | --- |
| `src/geometry.js` | Angles, polar positions, depth scaling, seeded random numbers |
| `src/rules.js` | Points, extra ships, stage names, difficulty, high score table |
| `src/waves.js` | Who comes out of the Rift and when, ring seats and swim paths |
| `src/game.js` | The game itself, with no drawing or sound, so it can be tested |
| `src/render.js` | All drawing |
| `src/audio.js` | Sound effects and music |
| `src/input.js` | Keyboard, mouse and touch |
| `src/main.js` | Wires it all to the page |

## Tests

```
npm test
```

Uses Node's built-in test runner (Node 18 or newer), with no dependencies. The tests cover the geometry, scoring, extra ships, the high score table, stage plans and swim paths, and the game rules (hits, splitting puffers, the pearl, losing ships, game over, stage changes, the Glow Tide bonus, pausing), plus a long run with a simple autopilot.

## Put it online with GitHub Pages

In the repo on GitHub: Settings, Pages, then under "Build and deployment" choose "Deploy from a branch", pick `main` and `/ (root)`, and save. The game then lives at `https://klongshore.github.io/Gyruss/`.
