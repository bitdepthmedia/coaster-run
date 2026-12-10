# Run and check

Run `python3 -m venv --without-pip .venv` once, then `.venv/bin/python scripts/serve.py`. This game has no runtime packages to install. Run `node --test tests/engine.test.mjs` for the scoring and layout checks. Use `.venv/bin/python scripts/portable.py` to rebuild the standalone game.
