"""Replace the fused (Alt-code style) रकार under ठ, ड and ढ with the diagonal z रकार.

Same treatment the ट-rakar got (commit 739853c): with Alt codes off, a रकार
typed with the z key under these three consonants was drawn as a small fused
curl under the letter instead of the diagonal stroke क्र uses.

- Every font: semanticRakar32/33/34 (ठ/ड/ढ) become a translated copy of
  semanticRakar31, the already-approved diagonal ट-rakar.
- The four baked fonts (Kalam, Eczar, Biryani, Khand) also bake the fused curl
  into semanticBase_cv33/34/35, so those become plain copies of the letter
  (Ttha.dv, Dda.dv, Ddha.dv), exactly as semanticBase_cv32 is a copy of Tta.dv.

Placement keeps the ट result: horizontally the रकार shifts by however much the
letter's bottom ink starts further left/right than ट's; vertically its top sits
50 units above the letter's lowest ink, as it does under ट.

Run:  python3 fontbuild/fix_rakar_hooks.py   (edits fonts/*.ttf in place)
"""
import copy
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen

FONTS = [
    ('fonts/Tankan-Remington-Regular.ttf', False),
    ('fonts/Tankan-Clean-Regular.ttf', False),
    ('fonts/Tankan-Kalam-Regular.ttf', True),
    ('fonts/Tankan-Eczar-Regular.ttf', True),
    ('fonts/Tankan-Biryani-Regular.ttf', True),
    ('fonts/Tankan-Khand-Regular.ttf', True),
]
TARGETS = [('semanticRakar32', 'Ttha.dv', 'semanticBase_cv33'),
           ('semanticRakar33', 'Dda.dv', 'semanticBase_cv34'),
           ('semanticRakar34', 'Ddha.dv', 'semanticBase_cv35')]
REF_LETTER = 'Tta.dv'
TOP_ABOVE_INK = 50  # rakar yMax sits this far above the letter's yMin (as under ट)


def points(glyph_set, name):
    pen = RecordingPen()
    glyph_set[name].draw(pen)
    return [p for _, args in pen.value for p in args if isinstance(p, tuple)]


def low_ink_xmin(pts):
    ymin = min(y for _, y in pts)
    low = [x for x, y in pts if y < ymin + 150]
    return min(low)


for path, baked in FONTS:
    font = TTFont(path)
    glyf = font['glyf']
    hmtx = font['hmtx'].metrics
    glyph_set = font.getGlyphSet()

    ref = points(glyph_set, 'semanticRakar31')
    ref_low = low_ink_xmin(points(glyph_set, REF_LETTER))
    ref_top = max(y for _, y in ref)

    for rakar_name, letter, baked_name in TARGETS:
        letter_pts = points(glyph_set, letter)
        dx = low_ink_xmin(letter_pts) - ref_low
        dy = (min(y for _, y in letter_pts) + TOP_ABOVE_INK) - ref_top

        if baked:
            # The fused curl lives in the base glyph of the baked fonts.
            plain = copy.deepcopy(glyf[letter])
            glyf[baked_name] = plain
            hmtx[baked_name] = (hmtx[letter][0], plain.xMin)

        g = copy.deepcopy(glyf['semanticRakar31'])
        g.coordinates.translate((dx, dy))
        g.recalcBounds(glyf)
        glyf[rakar_name] = g
        hmtx[rakar_name] = (0, g.xMin)
        print(f'{path}: {rakar_name} <- diagonal (dx={dx}, dy={dy}) xMin={g.xMin}'
              + (f', {baked_name} <- {letter}' if baked else ''))

    font.save(path)
