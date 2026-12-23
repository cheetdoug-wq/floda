# FLODA

A speedboat game set in a flooded mountain valley. It runs in the browser on phones and laptops.

**[Play FLODA](https://cheetdoug-wq.github.io/floda/)**

![The speedboat heading into the sunset](docs/sunset.jpg)

## What you can do

- Drive a speedboat across real waves, hit ramps, flip and barrel roll for points
- Find 24 supply crates, light 8 campfires and discover 12 places
- Race the 10-buoy course against your best time
- Get off the boat to walk, climb the watchtower, swim and dive
- Change the time of day (morning, noon, evening, sunset) and the weather (clear, fog, rain, storm)

Progress saves in your browser.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Drive, walk, swim | W A S D or arrow keys | Left stick |
| Boost, run | Shift | Boost |
| Jump, swim up | Space | Jump |
| Dive | Q | |
| Get off, board, light fires | E | Button above Jump |
| Look around | Drag | Drag |
| Change camera | C | Camera button |
| Reset the boat | R | Pause menu |
| Pause | Esc or P | Pause button |

In the air, the drive controls flip and roll the boat. Gamepads work too.

The game picks a graphics level for your device. If it stutters, choose Low under Graphics in the pause menu.

## Run it yourself

There is no build step. Serve the folder and open it:

```bash
python3 -m http.server 8000
```

Then go to `http://localhost:8000`. [three.js](https://threejs.org) is included in `lib/` (MIT license). Only the font comes from the web.

## What's in here

| Path | Contents |
|---|---|
| `index.html` | Page, menus and on-screen controls |
| `js/water.js` | Waves, wake simulation and water shading |
| `js/boat.js` | Boat physics, spray, and walking and swimming |
| `js/world.js` | Terrain, forest, buildings and waterfall |
| `js/sky.js` | Sky, clouds, time of day and weather |
| `js/post.js` | Rendering passes, bloom and colour |
| `js/audio.js` | Engine, water, weather and other sound, all generated live |
| `js/game.js` | Input, cameras, goals and main loop |
| `js/core.js` | Loading, materials and quality settings |
| `lib/` | three.js 0.187.0 |
| `assets/` | Packed models, textures and map |
| `models/` | Blender files for the boat, nature and props |
| `tools/` | Python scripts that generate every model, texture and the map |

### Rebuilding the assets

You only need this to change the models or textures. It needs Python with `bpy` (Blender 5), `numpy`, `scipy` and `pillow`.

```bash
mkdir -p build && cd tools
```

```bash
for s in textures rock cards boat nature props world pack; do python3 $s.py; done
```
