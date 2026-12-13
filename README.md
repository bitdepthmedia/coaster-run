# Coaster Run

A one- or two-player Bitcoin coaster game set at the Old Park Bar. Download [Coaster Run.html](https://github.com/bitdepthmedia/coaster-run/raw/refs/heads/main/Coaster%20Run.html) and open it in a browser to play. All art, fonts, rules and gameplay are embedded. The optional live feed contacts mempool.space.

To play a friend online, open [Ol Park on Oora](https://oora.app/play/ol-park), select **Play online**, and create a match. Copy the invite link and send it to your friend. Once they join, start the match and take five shots each. Keep your tab open to keep your seat. You can refresh the tab to reconnect to the same match.

To serve it to a laptop and phones on the same Wi-Fi, run:

```sh
python3 -m venv --without-pip .venv
.venv/bin/python scripts/serve.py
```

Open http://localhost:4185 on the laptop. On a phone connected to the same Wi-Fi, open `http://<laptop-LAN-IP>:4185` using the laptop’s local IP address. LAN play requires the devices to be able to reach one another. The standalone HTML can also be transferred to another device and opened in a browser that executes local HTML.

Slide uses one timing meter. Advanced flip lets you lock distance, then height. A higher shot lands deeper and can clear the running cat. A dotted coaster previews the clear landing. Follow the continuous meter needle and press to lock on contact. A short meow and an edge marker announce each cat crossing. A flip that misses both markers by more than 20 percentage points occasionally bounces into one of the pints for zero sats.

In Slide, a bystander spills a beer in one randomly chosen round per five-round match. Crossing the amber patch slows the chip. Waiting for it to dry avoids the slowdown. When the game sees a higher Bitcoin block while in Slide, it queues a block toast for the next round that has yet to start. Both players get the same spill timing relative to the start of their turn.

Choose one of the five regulars directly from the scene or the portraits. Two players can choose a regular each. Start a game, charge the meter, then slide when it reaches the mint marker. Tap the bar, use the orange button, or press Space. Press Enter or Return after a result to advance. The cast watches the coaster and reacts to the outcome. Sound starts on the first game interaction. The Sound control remembers your mute preference. The latest block selects five target distances. Priority fees set the bonus for a bullseye. Matches keep the same conditions for both players. The receiving player taps ready after each handoff to start their hazard clock. The two seats alternate after every shot, with mint rings for P1 and violet for P2. Each player’s consecutive bullseyes multiply the whole shot award, including the fee bonus. Five shots each decide the winner. Arcade points only.

Regenerate the standalone file after editing the game with `.venv/bin/python scripts/portable.py`. See [project notes](docs/README.md).
