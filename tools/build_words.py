"""Builds data/soup-words.txt for the word game from the SCOWL lists (wordlist-english package).
Line 1: seed words for the letter bowl. Line 2: common words. Line 3: extra words that are also accepted.
Profanity lists are used only to filter; they are not shipped.

Usage: python3 build_words.py <wordlist-english folder> <badwords-list folder> <naughty-words folder> <output file>
(the three folders are the unpacked npm packages of those names)"""
import json, re, sys, itertools, random
from collections import Counter
WL, BW, NW, OUT = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
def tier(name):
    try: return json.load(open(f'{WL}/{name}.json', encoding='utf8'))
    except FileNotFoundError: return []
ok = re.compile(r'^[a-z]{3,8}$')
def words(dialects, levels):
    out = set()
    for d in dialects:
        for l in levels:
            for w in tier(f'{d}-words-{l}'):
                if ok.match(w): out.add(w)
    return out
common = words(['english', 'american'], [10, 20, 35])
extra = words(['english', 'american', 'british', 'canadian'], [10, 20, 35, 40, 50, 55, 60, 70]) - common
# profanity filter (exact words only)
bad = set()
try:
    for w in json.load(open(f'{NW}/en.json', encoding='utf8')):
        w = w.lower().strip()
        if re.match(r'^[a-z]+$', w): bad.add(w)
except Exception as e: print('naughty-words not read', e)
import os
for root, _, files in os.walk(BW):
    for f in files:
        if f.endswith('.json') and 'package' not in f:
            try:
                data = json.load(open(os.path.join(root, f), encoding='utf8'))
                items = data if isinstance(data, list) else data.get('words', []) if isinstance(data, dict) else []
                for w in items:
                    if isinstance(w, str) and re.match(r'^[a-z]+$', w.lower().strip()): bad.add(w.lower().strip())
            except Exception: pass
        if f.endswith('.js') and f in ('array.js', 'index.js'):
            src = open(os.path.join(root, f), encoding='utf8').read()
            for w in re.findall(r'"([a-zA-Z]+)"', src): bad.add(w.lower())
# on a family TV, anything in this list should never be accepted or shown, whatever the lists above say
never = set('''cock cocks dick dicks dike dyke tit tits boob boobs prick pricks sex sexy sexed sexes nude nudes naked hooker hookers hump humps humped spunk snatch tosser tossers coon coons queer queers erotic erotica lust lusts lusted lusty bondage sadism sadist escort escorts strip pee peed pees poop poops pooped fart farts farted crap craps crappy butt butts bum bums willy willies fanny fannies nob nobs knob knobs ho hos hoe hoes booty booby boobies jerk jerks screw screws screwed suck sucks sucked damn damns damned dammit hell hells kill kills killed killer murder murders gun guns bloody god gods organ organs stroke strokes beaver beavers pawn pawns ball balls nut nuts babe babes crow crows'''.split())
# words the lists flag that are ordinary at a family table: these stay playable
harmless = set('''god gods hell damn darn kill kills killed killer murder murders gun guns bloody organ organs stroke strokes beaver beavers pawn pawns ball balls nut nuts babe babes crow crows strip escort escorts screw screws screwed suck sucks sucked jerk jerks bum bums bummer butt butts hoe hoes booty knob knobs hump humps humped lust lusts lusted lusty domination'''.split())
crude = (never - harmless) | (bad - harmless)
common -= crude; extra -= crude
# roman numerals and vowel-less noise in the big tier
roman = re.compile(r'^m{0,3}(cm|cd|d?c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$')
extra = {w for w in extra if not roman.match(w) and re.search(r'[aeiouy]', w)}
common = {w for w in common if re.search(r'[aeiouy]', w)}
def sig(w): return ''.join(sorted(w))
bysig = {}
for w in common: bysig.setdefault(sig(w), []).append(w)
def subs(seed):
    s = sig(seed); found = set()
    for n in range(3, len(s) + 1):
        for combo in set(itertools.combinations(s, n)):
            for w in bysig.get(''.join(combo), ()): found.add(w)
    return found
easy = words(['english', 'american'], [10, 20]) - crude
seeds = []
for w in sorted(easy):
    if len(w) != 7 or len(set(w)) < 6: continue
    if sum(c in 'aeiou' for c in w) < 2 or any(c in 'qxzj' for c in w): continue
    n = len(subs(w))
    if 28 <= n <= 110: seeds.append((w, n))
random.seed(7); random.shuffle(seeds)
with open(OUT, 'w', encoding='utf8') as f:
    f.write(' '.join(w for w, _ in seeds) + '\n' + ' '.join(sorted(common)) + '\n' + ' '.join(sorted(extra)) + '\n')
print('common', len(common), 'extra', len(extra), 'seeds', len(seeds), 'removed as crude', len(crude))
print('by length common', sorted(Counter(len(w) for w in common).items()))
print('by length extra', sorted(Counter(len(w) for w in extra).items()))
print('seed sample', seeds[:12])
print('avg subwords', sum(n for _, n in seeds) / len(seeds))
print('3-letter extras sample', sorted(w for w in extra if len(w) == 3)[:80])
