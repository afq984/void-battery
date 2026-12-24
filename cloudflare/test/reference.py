"""Answer a corpus with the original Python implementation in ../../web.

Reads {"mods", "names", "gems", "magic", "characters"} on stdin and writes the
same shape on stdout: null for a failed translation, {"crash": ...} where the
Python code raised something else.
"""

import base64
import json
import logging
import pathlib
import sys
import warnings
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'web'))
warnings.simplefilter('ignore')
logging.disable(logging.CRITICAL)

import nebuloch  # noqa: E402
import nebuloch.names  # noqa: E402
import pobgen  # noqa: E402


def attempt(function, value):
    try:
        return function(value)
    except nebuloch.TranslateError:
        return None
    except Exception as e:
        return {'crash': repr(e)}


def magic(type_line):
    item = {'typeLine': type_line, 'id': '0000000'}
    # 'MAGIC <base> 0000000'
    return pobgen.POBGenerator().parse_magic(item)[6:-8]


def character(c):
    generator = pobgen.POBGenerator()
    code = generator.export(c['items'], c['passive-skills'])
    xml = zlib.decompress(base64.urlsafe_b64decode(code)).decode('ascii')
    return {'xml': xml, 'errors': [str(e.input).strip() for e in generator.errors]}


corpus = json.load(sys.stdin)
functions = {
    'mods': pobgen._tr,
    'names': nebuloch.names.translate,
    'gems': nebuloch.names.translate_gem,
    'magic': magic,
    'characters': character,
}
json.dump(
    {k: [attempt(functions[k], v) for v in corpus.get(k, [])] for k in functions},
    sys.stdout,
)
