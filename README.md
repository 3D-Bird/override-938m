# Override · 938M

**[Play on GitHub Pages](https://3d-bird.github.io/override-938m/)** · [Play on Netlify](https://override-938m.netlify.app/)

An unofficial browser simulator for V5 Override. Choose a robot, set the match loads and starting position, then practice a 1v1 or 2v2 match. **Skills** records your last five runs so you can replay them and trace your route. **Test** lets you practice pickups, scoring, and wall toggles without a clock.

Use the autonomous planner to create a route or pick a preset. In 2v2 practice, choose a partner strategy and starting wall, then select the opposing teams.

## Controls

Open **Settings → Customize controls** or pause a match. Choose **Keyboard**, **Xbox**, or **VEX V5**. For a controller, use the dropdown or select **Bind**, release the controls, then press a button or move a stick. Adjust the dead zone and speeds and select **Apply controls**. The keyboard accepts two keys per action. Select a slot and press its new key, then choose **Apply keys**. Layouts are saved separately in this browser.

| Action | Keyboard defaults | Xbox defaults | VEX V5 defaults |
| --- | --- | --- | --- |
| Drive | WASD or arrow keys | Left stick forward/back, right stick to turn | Left stick forward/back, right stick to turn |
| Raise / lower lift | I / K | LB / LT | L1 / L2 |
| Release and lower | I + K | LB + LT | L1 + L2 |
| Intake / eject | E / H | RT / RB | R2 / R1 |
| Open / close claw | O / P | D-pad up / down | D-pad up / down |
| Score / drop | X or Space / B | X / B | X / B |
| Flip pin / cup on Roller Claw Cascade | F / R | Left / right stick clicks | D-pad left / right |
| Match load on Roller Claw Cascade | L | Y | Y |
| Rear intake / flip pin / match load on 938M | G / F / L | A / Y / left stick click | A / Y / D-pad left |
| Camera / pause | C / Esc | View / Menu | On-screen controls |

For a V5 controller, turn it off and connect a micro-USB data cable. Leave it on the charging screen, focus the game, and press a button other than Power. Open the controller panel to test the sticks and adjust mappings. Xbox controllers are supported too. The in-game guide shows controls for the selected robot.

## Play with teammates

1. Open the same build, choose **1v1** or **2v2**, and select **Play**.
2. Choose **Host online** and create an invite for each teammate.
3. Each teammate selects **Join online**, pastes the invite and sends their reply back to the host.
4. The host pastes each reply, selects **Connect**, and starts the match.

Share connection codes privately. They can contain network addresses. Keep the host tab active. Some networks need a TURN relay, which you can configure in Settings.

## Run locally

Serve the repository root with a static HTTP server. With Python 3 installed, run the following command in the project directory.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/). The game loads both geometry files over HTTP. There is no build step. Settings and Skills history are saved per browser and site.

## Project files

- `index.html` and `style.css` define the interface. The scripts load in the order given in the HTML.
- `app.js`, `keyboard.js`, `pad-bindings.js`, and `gamepad.js` handle gameplay and input.
- `physics.js`, `dynamics.js`, and the mechanism scripts handle motion, contact and scoring.
- `models.js` describes the field and robots. The two `geometry-*.bin` files contain the compressed meshes used by `render.js`.
- `network.js` handles peer-to-peer matches. The replay scripts implement Skills playback and path visualization.

The simulator uses [cannon-es](https://github.com/pmndrs/cannon-es) 0.20.0. Its MIT license notice is included in `cannon-es.js`. Scores, dimensions, and robot behavior are practice estimates.

This GitHub release corresponds to simulator build `2b5b3bce`. The Netlify version is updated separately.
