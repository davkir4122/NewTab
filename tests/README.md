# Tests

Playwright checks that load the unpacked extension in Chromium (headless) and exercise it.
Left out of release zips.

    pip install playwright && python -m playwright install chromium
    ./tests/prep.sh            # makes /tmp/rt-free and /tmp/rt-pro (test-only copies)
    SHOTS=/tmp/rt-shots python tests/t_free.py      # free build: Pro locked, free features work
    python tests/t_unlock.py    # a saved licence unlocks live; removing it locks again
    python tests/t_pro1.py      # Focus + blocker, Daily goals, Study sounds
    python tests/t_pro2.py      # Workspaces, wallpaper packs, own photo, day/night, sync, export/import, separate tabs
    python tests/t_alarm.py     # a 1-minute focus block ends by itself and lifts the blocker (~70 s)
    python tests/t_engine.py download && python tests/t_engine.py run   # 3D wallpaper end to end (downloads the 27 MB model)
    python tests/t_regress.py   # weather, search, notes, Gmail access prompt, widget menus, separate tabs
    python tests/t_hidden.py    # Pro-only rows hidden / lock rows shown correctly in Settings
    python tests/t_zip.py /path/to/unzipped-store-zip   # the shipped build: permissions, warnings, clean load

The Pro copy flips `TEST_BYPASS` in a copy of `js/pro.js`. In the real files it is `false`, and
nothing at runtime can change it. Headless Chrome can't answer permission prompts, so the test
copies grant `tabs` up front and treat any other prompt as declined.
If you're behind an HTTPS proxy, common.py passes HTTPS_PROXY to Chromium.
