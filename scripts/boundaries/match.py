"""Name matching between H-GAC jurisdictions and Census boundary records."""
import re

_PUNCT = re.compile(r"[^a-z0-9 ]+")
_LEAD = re.compile(r"^(city|town|village) of ")
_TRAIL = re.compile(r" (city|town|village|cdp)$")


def norm_place(name):
    s = name.lower().replace('&', ' and ').replace('.', ' ')
    s = _PUNCT.sub('', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = _LEAD.sub('', s)
    s = _TRAIL.sub('', s)
    return s.strip()


_SD_WORDS = {'independent', 'consolidated', 'cons', 'common', 'municipal', 'rural',
             'high', 'school', 'district', 'isd', 'cisd', 'ccsd', 'msd', 'sd'}


def norm_sd(name):
    s = name.lower()
    s = re.sub(r'\(.*?\)', ' ', s)          # "(9-12) in Vysehrad"
    s = s.replace('&', ' and ').replace('-', ' ')
    s = _PUNCT.sub('', s)
    toks = [t for t in s.split() if t not in _SD_WORDS]
    return ' '.join(toks)


def district_no(name):
    m = re.search(r'(\d+)\s*$', name.strip())
    return int(m.group(1)) if m else None
