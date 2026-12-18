import pathlib, sys
live = pathlib.Path(sys.argv[1])
folder = sys.argv[2] if len(sys.argv) > 2 else None
body = (live / 'body-1.md').read_text() + (live / 'body-2.md').read_text()
if folder:
    tree = f'https://github.com/KaneNguyen03/cho-may/tree/qa-logs/{folder}'
    raw = f'https://raw.githubusercontent.com/KaneNguyen03/cho-may/qa-logs/{folder}'
    note = f'The live run on the built app, from `npm run db:reset`, is kept at [`qa-logs`, `{folder}`]({tree}): `live.log` says what was run and seen, `measure.log` holds the measurements, `failing-first.log` the breaks, and `tools/` the scripts that took the captures, so the reviewer can run the same.'
    screens = (live / 'body-screens.md').read_text().replace('@TREE@', tree).replace('@RAW@', raw).rstrip()
else:
    note = 'The live-run log is saved under this pull request\'s number, which exists only now; its address replaces this line within minutes.'
    screens = 'The captures are saved with the live-run log; they are embedded here, phone first, as soon as that folder exists.'
print(body.replace('@LIVE@', note).replace('@SCREENS@', screens), end='')
