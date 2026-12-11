"""Gera agencia-pixel.woff2, a fonte em pixel art dos títulos e números do jogo. Desenho próprio.

    pip install fonttools brotli
    python fontes/gerar-pixel.py

Cada letra tem 7 linhas, do alto da maiúscula até a base; g, j, p, q, y e ç têm mais duas, abaixo da base.
Um ponto vale um décimo do tamanho: use 10, 20 ou 30 px para o ponto cair certo na tela.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

U = "#...#"
LETRAS = {
    "A": ".###./#...#/#...#/#####/#...#/#...#/#...#", "B": "####./#...#/#...#/####./#...#/#...#/####.", "C": ".###./#...#/#..../#..../#..../#...#/.###.",
    "D": "####./#...#/#...#/#...#/#...#/#...#/####.", "E": "####/#.../#.../###./#.../#.../####", "F": "####/#.../#.../###./#.../#.../#...",
    "G": ".###./#...#/#..../#.###/#...#/#...#/.###.", "H": "#...#/#...#/#...#/#####/#...#/#...#/#...#", "I": "###/.#./.#./.#./.#./.#./###",
    "J": "...#/...#/...#/...#/...#/#..#/.##.", "K": "#...#/#..#./#.#../##.../#.#../#..#./#...#", "L": "#.../#.../#.../#.../#.../#.../####",
    "M": "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#", "N": "#...#/##..#/#.#.#/#..##/#...#/#...#/#...#", "O": ".###./#...#/#...#/#...#/#...#/#...#/.###.",
    "P": "####./#...#/#...#/####./#..../#..../#....", "Q": ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#", "R": "####./#...#/#...#/####./#.#../#..#./#...#",
    "S": ".####/#..../#..../.###./....#/....#/####.", "T": "#####/..#../..#../..#../..#../..#../..#..", "U": "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
    "V": "#...#/#...#/#...#/#...#/#...#/.#.#./..#..", "W": "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#", "X": "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
    "Y": "#...#/#...#/.#.#./..#../..#../..#../..#..", "Z": "#####/....#/...#./..#../.#.../#..../#####",
    "a": "//.###./....#/.####/#...#/.####", "b": "#..../#..../####./#...#/#...#/#...#/####.", "c": "//.###/#.../#.../#.../.###", "d": "....#/....#/.####/#...#/#...#/#...#/.####",
    "e": "//.###./#...#/#####/#..../.###.", "f": "..##/.#../####/.#../.#../.#../.#..", "g": "//.####/#...#/#...#/#...#/.####/....#/.###.", "h": "#..../#..../####./#...#/#...#/#...#/#...#",
    "i": "#//#/#/#/#/#", "ı": "//#/#/#/#/#", "j": "..#//..#/..#/..#/..#/..#/..#/##.", "k": "#.../#.../#..#/#.#./##../#.#./#..#", "l": "#./#./#./#./#./#./.#",
    "m": "//####./#.#.#/#.#.#/#.#.#/#.#.#", "n": "//####./#...#/#...#/#...#/#...#", "o": "//.###./#...#/#...#/#...#/.###.", "p": "//####./#...#/#...#/#...#/####./#..../#....",
    "q": "//.####/#...#/#...#/#...#/.####/....#/....#", "r": "//#.##/##../#.../#.../#...", "s": "//.###/#.../.##./...#/###.", "t": ".#../.#../####/.#../.#../.#../..##",
    "u": "//#...#/#...#/#...#/#...#/.####", "v": "//#...#/#...#/#...#/.#.#./..#..", "w": "//#...#/#...#/#.#.#/#.#.#/.#.#.", "x": "//#...#/.#.#./..#../.#.#./#...#",
    "y": "//#...#/#...#/#...#/#...#/.####/....#/.###.", "z": "//#####/...#./..#../.#.../#####",
    "0": ".###./#...#/#...#/#...#/#...#/#...#/.###.", "1": "..#../.##../..#../..#../..#../..#../.###.", "2": ".###./#...#/....#/..##./.#.../#..../#####", "3": ".###./#...#/....#/..##./....#/#...#/.###.",
    "4": "...#./..##./.#.#./#..#./#####/...#./...#.", "5": "#####/#..../####./....#/....#/#...#/.###.", "6": "..##./.#.../#..../####./#...#/#...#/.###.", "7": "#####/....#/...#./..#../.#.../.#.../.#...",
    "8": ".###./#...#/#...#/.###./#...#/#...#/.###.", "9": ".###./#...#/#...#/.####/....#/...#./.##..",
    " ": "...", ".": "//////#", ",": "/////.#/.#/#.", ":": "//#////#", ";": "//.#///.#/.#/#.", "!": "#/#/#/#/#//#", "?": ".###./#...#/....#/..##./..#..//..#..", "(": ".#/#./#./#./#./#./.#", ")": "#./.#/.#/.#/.#/.#/#.",
    "-": "///###", "–": "///####", "+": "//..#../..#../#####/..#../..#..", "/": "....#/....#/...#./..#../.#.../#..../#....", "%": "##..#/##..#/...#./..#../.#.../#..##/#..##", "'": "#/#", '"': "#.#/#.#", "=": "///####//####",
    "×": "//#...#/.#.#./..#../.#.#./#...#", "·": "///#", "…": "//////#.#.#", "º": ".#./#.#/.#.//###", "ª": ".##/#.#/.##//###",
}
# acento: linhas a partir do alto, com uma linha de folga até a letra
ACENTOS = {"agudo": ["..#", ".#."], "grave": ["#..", ".#."], "circ": [".#.", "#.#"], "til": [".#.#", "#.#."], "trema": ["#.#"]}
COMPOSTAS = {**{c: (b, "agudo") for c, b in zip("ÁÉÍÓÚáéíóú", "AEIOUaeıou")}, **{c: (b, "circ") for c, b in zip("ÂÊÔâêô", "AEOaeo")}, **{c: (b, "til") for c, b in zip("ÃÕÑãõñ", "AONaon")}, "À": ("A", "grave"), "à": ("a", "grave"), "Ü": ("U", "trema"), "ü": ("u", "trema")}

P = 100  # um ponto, em unidades da fonte


def pontos(c):
    """(coluna, altura acima da base) de cada ponto aceso, e a largura."""
    if c in "çÇ":
        base, l = pontos("c" if c == "ç" else "C")
        return base | {(2, -1), (1, -2)}, l
    if c in COMPOSTAS:
        letra, acento = COMPOSTAS[c]
        base, l = pontos(letra)
        desenho = ACENTOS[acento]
        largo = len(desenho[0])
        l2 = max(l, largo)
        meio = (l2 - l) // 2
        alto = 8 if letra.isupper() else 6  # a linha logo acima da folga
        aceso = {(x + meio, y) for x, y in base}
        for i, linha in enumerate(reversed(desenho)):
            aceso |= {(x + (l2 - largo + 1) // 2, alto + i) for x, v in enumerate(linha) if v == "#"}
        return aceso, l2
    linhas = LETRAS[c].split("/")
    return {(x, 6 - i) for i, linha in enumerate(linhas) for x, v in enumerate(linha) if v == "#"}, max(map(len, linhas))


def contorno(aceso):
    pena = TTGlyphPen(None)
    for x, y in sorted(aceso):
        if (x - 1, y) in aceso:
            continue
        fim = x
        while (fim + 1, y) in aceso:
            fim += 1
        a, b, c, d = x * P, y * P, (fim + 1) * P, (y + 1) * P
        pena.moveTo((a, b)); pena.lineTo((a, d)); pena.lineTo((c, d)); pena.lineTo((c, b)); pena.closePath()
    return pena.glyph()


todas = list(LETRAS) + list(COMPOSTAS) + ["ç", "Ç"]
nome = lambda c: "uni%04X" % ord(c)
feitas = {c: pontos(c) for c in todas}
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder([".notdef", *map(nome, todas)])
fb.setupCharacterMap({**{ord(c): nome(c) for c in todas}, 0xA0: nome(" ")})
fb.setupGlyf({".notdef": TTGlyphPen(None).glyph(), **{nome(c): contorno(a) for c, (a, _) in feitas.items()}})
fb.setupHorizontalMetrics({".notdef": (400, 0), **{nome(c): ((l + 1) * P, min((x for x, _ in a), default=0) * P) for c, (a, l) in feitas.items()}})
fb.setupHorizontalHeader(ascent=1000, descent=-200)
fb.setupNameTable({"familyName": "Agencia Pixel", "styleName": "Regular"})
fb.setupOS2(sTypoAscender=1000, sTypoDescender=-200, usWinAscent=1000, usWinDescent=200, sxHeight=500, sCapHeight=700)
fb.setupPost()
fb.font.flavor = "woff2"
destino = Path(__file__).with_name("agencia-pixel.woff2")
fb.save(destino)
print(destino.name, destino.stat().st_size, "bytes,", len(todas), "letras")
