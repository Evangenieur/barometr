"""Fonts of the shared images, cut down to the letters of the site. Run again after a translation changes:

    npx tsx scripts/list-share-letters.mts > /tmp/letters.json
    pip install fonttools && python3 scripts/build-share-fonts.py /tmp/letters.json <folder of the .ttf files>

The .ttf files come from github.com/google/fonts (ofl/notosanssc, notosansjp, notosansdevanagari, notosansbengali,
notosansarabic, inter), all under the SIL Open Font License.
"""
import json, sys, unicodedata
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

letters = json.loads(Path(sys.argv[1]).read_text())
source = Path(sys.argv[2])
target = Path(__file__).parent.parent / 'assets/fonts'
FILES = {
    'noto-sc': ('NotoSansSC*', 'zh'),
    'noto-jp': ('NotoSansJP*', 'ja'),
    'noto-devanagari': ('NotoSansDevanagari*', 'hi'),
    'noto-bengali': ('NotoSansBengali*', 'bn'),
    'noto-arabic': ('NotoSansArabic*', 'ar ur'),
    'inter': ('Inter*', ''),
}
LATIN = ''.join(map(chr, range(0x20, 0x17f))) + '–—−·…“”‘’«»≥≤₂³µ\u200e\u200f\u202b\u202c\u200c\u200d'

for name, (pattern, locales) in FILES.items():
    for weight in (400, 700):
        font = TTFont(next(source.glob(pattern)))
        axes = {axis.axisTag: axis.defaultValue for axis in font['fvar'].axes}
        font = instancer.instantiateVariableFont(font, {**axes, 'wght': weight})
        options = subset.Options(layout_features=['*'], notdef_outline=True, hinting=False)
        cut = subset.Subsetter(options)
        text = LATIN + ''.join(letters[l] for l in locales.split())
        # Some vowel signs are drawn in two parts, one on each side of the letter
        cut.populate(text=text + unicodedata.normalize('NFD', text))
        cut.subset(font)
        font['OS/2'].usWeightClass = weight
        font.save(target / f'{name}-{weight}.ttf')
        print(name, weight, (target / f'{name}-{weight}.ttf').stat().st_size // 1024, 'KB')
