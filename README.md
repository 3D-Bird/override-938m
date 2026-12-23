# Override · 938M

**[Play on GitHub Pages](https://3d-bird.github.io/override-938m/)**

Enter the team password to open the simulator. Use the lock in the main menu or refresh the page to sign out. Ask a teammate for the password privately.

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

Serve the protected site with a static HTTP server. With Python 3 installed, run this command from the repository root.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [localhost:8000](http://localhost:8000/) in a current browser and enter the same team password. Settings and Skills history are saved per browser and site.

## GitHub Pages

Pages publishes only `main/docs`. The sign-in page downloads an encrypted build and opens it in the browser. The password stays in the browser. Earlier public versions of the game remain in Git history.

For updates, upload the encrypted release to `docs/` and keep the publishing source on that folder. Keep unencrypted builds and passwords out of the release. The scripts and geometry in the repository root are from the previous public version.

The simulator uses [cannon-es](https://github.com/pmndrs/cannon-es) 0.20.0. Its MIT license notice is included in `cannon-es.js`. Scores, dimensions, and robot behavior are practice estimates.
