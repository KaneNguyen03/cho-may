import pathlib
import sys

answer = pathlib.Path(sys.argv[1])
folder = sys.argv[2]
ci = sys.argv[3]
breaks = sys.argv[4]

tree = f'https://github.com/KaneNguyen03/cho-may/tree/qa-logs/{folder}'
raw = f'https://raw.githubusercontent.com/KaneNguyen03/cho-may/qa-logs/{folder}'

values = {
    '@SCREENS@': (answer / 'body-screens.md').read_text().rstrip(),
    '@CI@': ci,
    '@BREAKS@': breaks,
    '@MEASURED@': '84 controls, the smallest 48 px wide and 44 px tall, none under 44 × 44 (for a checkbox or a radio the label is measured, since that is what a finger taps). Tab reaches all 75 that the browser has not disabled, and each shows a 3 px solid ring. Each ring is compared with the ground it falls on: 8 fall on pine and all 8 are ochre, the other 67 are pine. No sideways scrolling.',
    '@TESTS@': '463 pass, 16 skipped (the database tests, no `DATABASE_URL`)',
    '@UI_TESTS@': '29',
    '@LINES@': '1,718',
    '@LINES_UI@': '639',
    '@LINES_GUIDE@': '475',
    '@LINES_TESTS@': '466',
    '@LINES_OTHER@': '138',
    'The review\'s fixes added about @LINES_REVIEW@.': 'The answer to the review added 418 lines and removed 140.',
    '@TABS@': 'fba0687',
    '@FOLDER@': folder,
    '@TREE@': tree,
    '@RAW@': raw,
    '@HEAD@': '9ea0e2c',
}

body = (answer / 'body-1.md').read_text() + (answer / 'body-2.md').read_text()
for _ in range(2):
    for placeholder, value in values.items():
        body = body.replace(placeholder, value)
left = [word for word in body.split() if word.startswith('@') and word.endswith('@') and len(word) > 2]
if left:
    sys.exit(f'placeholders left: {left}')
print(body, end='')
